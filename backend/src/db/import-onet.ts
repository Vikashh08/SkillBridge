/**
 * Official O*NET Tab-Delimited Importer
 *
 * Allows importing full O*NET Database releases downloaded from https://www.onetcenter.org/database.html
 * Usage:
 *   npm run onet:import -- --occupations /path/to/Occupation_Data.txt --skills /path/to/Skills.txt --version 29.1
 */
import fs from 'node:fs/promises';
import { pool } from './pool.js';

function parseTsv(content: string): Array<Record<string, string>> {
  const lines = content.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];
  const headers = lines[0].split('\t').map((h) => h.trim());
  return lines.slice(1).map((line) => {
    const cols = line.split('\t');
    const row: Record<string, string> = {};
    headers.forEach((h, idx) => {
      row[h] = (cols[idx] ?? '').trim();
    });
    return row;
  });
}

async function importOnetFiles() {
  const args = process.argv.slice(2);
  const getArg = (flag: string) => {
    const idx = args.indexOf(flag);
    return idx >= 0 ? args[idx + 1] : undefined;
  };

  const occupationsPath = getArg('--occupations');
  const skillsPath = getArg('--skills');
  const version = getArg('--version') ?? '29.1';

  if (!occupationsPath || !skillsPath) {
    console.error('Usage: npm run onet:import -- --occupations <Occupation Data.txt> --skills <Skills.txt> [--version 29.1]');
    process.exit(1);
  }

  const occRows = parseTsv(await fs.readFile(occupationsPath, 'utf8'));
  const skillRows = parseTsv(await fs.readFile(skillsPath, 'utf8'));

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const occMap = new Map<string, string>();
    for (const row of occRows) {
      const socCode = row['O*NET-SOC Code'];
      const title = row['Title'];
      const description = row['Description'] ?? '';
      if (!socCode || !title) continue;
      const res = await client.query<{ id: string }>(
        `INSERT INTO onet_occupations (soc_code, title, description, taxonomy_source, taxonomy_version)
         VALUES ($1, $2, $3, 'O*NET', $4)
         ON CONFLICT (soc_code) DO UPDATE
           SET title = EXCLUDED.title, description = EXCLUDED.description, taxonomy_version = EXCLUDED.taxonomy_version
         RETURNING id`,
        [socCode, title, description, version],
      );
      occMap.set(socCode, res.rows[0].id);
    }

    const skillMap = new Map<string, string>();
    for (const row of skillRows) {
      const elementId = row['Element ID'];
      const elementName = row['Element Name'];
      if (!elementId || !elementName) continue;
      if (!skillMap.has(elementId)) {
        const res = await client.query<{ id: string }>(
          `INSERT INTO skills (name, description, category, taxonomy_source, external_id, taxonomy_version)
           VALUES ($1, $2, 'technical', 'O*NET', $3, $4)
           ON CONFLICT (taxonomy_source, external_id) DO UPDATE
             SET name = EXCLUDED.name, taxonomy_version = EXCLUDED.taxonomy_version
           RETURNING id`,
          [elementName, `O*NET skill element ${elementId}: ${elementName}`, elementId, version],
        );
        skillMap.set(elementId, res.rows[0].id);
      }

      const occId = occMap.get(row['O*NET-SOC Code']);
      const skillId = skillMap.get(elementId);
      const scaleId = row['Scale ID'];
      const dataValue = Number(row['Data Value'] ?? '0');
      if (occId && skillId && (scaleId === 'IM' || scaleId === 'LV')) {
        const col = scaleId === 'IM' ? 'importance' : 'level';
        await client.query(
          `INSERT INTO onet_occupation_skills (occupation_id, skill_id, ${col})
           VALUES ($1, $2, $3)
           ON CONFLICT (occupation_id, skill_id) DO UPDATE SET ${col} = EXCLUDED.${col}`,
          [occId, skillId, dataValue],
        );
      }
    }

    await client.query('COMMIT');
    console.log(`Imported ${occMap.size} O*NET occupations and ${skillMap.size} skill elements (version ${version}).`);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

importOnetFiles().catch((err) => {
  console.error('O*NET import failed:', err);
  process.exit(1);
});
