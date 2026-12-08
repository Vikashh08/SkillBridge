import { Router } from 'express';
import { query } from '../db/pool.js';

export const onetRouter = Router();

onetRouter.get('/occupations', async (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const rows = await query(
    `SELECT o.id, o.soc_code, o.title, o.description, o.job_zone, o.taxonomy_source, o.taxonomy_version,
            COALESCE(
              json_agg(
                json_build_object(
                  'skillId', s.id,
                  'externalId', s.external_id,
                  'name', s.name,
                  'category', s.category,
                  'skillGroup', s.skill_group,
                  'importance', os.importance,
                  'level', os.level
                )
              ) FILTER (WHERE s.id IS NOT NULL),
              '[]'::json
            ) AS skills
     FROM onet_occupations o
     LEFT JOIN onet_occupation_skills os ON os.occupation_id = o.id
     LEFT JOIN skills s ON s.id = os.skill_id
     WHERE ($1 = '' OR o.title ILIKE '%' || $1 || '%' OR o.soc_code ILIKE '%' || $1 || '%' OR o.description ILIKE '%' || $1 || '%')
     GROUP BY o.id
     ORDER BY o.title ASC`,
    [q],
  );
  res.json({ occupations: rows.rows });
});

onetRouter.get('/skills', async (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
  const skillGroup = typeof req.query.skillGroup === 'string' ? req.query.skillGroup.trim() : '';

  const [rows, groupRows] = await Promise.all([
    query(
      `SELECT id, name, description, category, skill_group, taxonomy_source, external_id, taxonomy_version, aliases
       FROM skills
       WHERE ($1 = '' OR name ILIKE '%' || $1 || '%' OR description ILIKE '%' || $1 || '%' OR external_id ILIKE '%' || $1 || '%' OR skill_group ILIKE '%' || $1 || '%' OR EXISTS (
         SELECT 1 FROM unnest(aliases) a WHERE a ILIKE '%' || $1 || '%'
       ))
       AND ($2 = '' OR category = $2)
       AND ($3 = '' OR skill_group = $3)
       ORDER BY skill_group ASC, name ASC`,
      [q, category, skillGroup],
    ),
    query<{ skill_group: string; skill_count: number }>(
      `SELECT skill_group, COUNT(*)::int AS skill_count
       FROM skills
       GROUP BY skill_group
       ORDER BY skill_group ASC`,
    ),
  ]);
  res.json({
    skills: rows.rows,
    skillGroups: groupRows.rows,
  });
});
