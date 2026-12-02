import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import multer from 'multer';
import { config } from '../config.js';
import { query } from '../db/pool.js';
import { extractDocumentTextWithAI, extractSkillsWithAI } from './aiClient.js';
import { recordAuditLog } from './audit.js';

export const documentUploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: config.maxUploadBytes },
});

const ALLOWED_MIME = new Set([
  'application/pdf',
  'text/plain',
  'text/markdown',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);
const ALLOWED_EXT = new Set(['.pdf', '.txt', '.md', '.docx']);

export function isValidMagicBytes(ext: string, buffer: Buffer): boolean {
  if (ext === '.pdf') {
    return buffer.subarray(0, 5).toString('ascii') === '%PDF-';
  }
  if (ext === '.docx') {
    return (
      buffer.length >= 4 &&
      buffer[0] === 0x50 &&
      buffer[1] === 0x4b &&
      buffer[2] === 0x03 &&
      buffer[3] === 0x04
    );
  }
  return !buffer.includes(0);
}

function extractReadableTextFallback(ext: string, buffer: Buffer): string {
  if (ext === '.txt' || ext === '.md') {
    return buffer.toString('utf8').slice(0, 20000);
  }
  const raw = buffer.toString('latin1');
  const matches = raw.match(/[A-Za-z0-9 ,.;:+\-/#()]{4,}/g) ?? [];
  return matches.join(' ').slice(0, 20000);
}

export interface ParsedResumeSections {
  technicalSkills: string[];
  softSkills: string[];
  education: string[];
  projects: string[];
  workExperience: string[];
  certifications: string[];
}

function extractLinesMatching(lines: string[], keywords: RegExp): string[] {
  const hits: string[] = [];
  for (const line of lines) {
    const clean = line.trim().replace(/^[-•*]\s*/, '');
    if (clean.length >= 4 && clean.length <= 220 && keywords.test(clean)) {
      if (!hits.includes(clean)) hits.push(clean);
    }
    if (hits.length >= 6) break;
  }
  return hits;
}

export function parseResumeSections(
  extractedText: string,
  extractedSkills: Array<{ skill_name?: string; name?: string; category?: string }>,
): ParsedResumeSections {
  const lines = extractedText
    .split(/\r?\n|(?<=[.?!])\s+/)
    .map((l) => l.trim())
    .filter(Boolean);

  const technicalSkills: string[] = [];
  const softSkills: string[] = [];
  for (const sk of extractedSkills) {
    const label = sk.skill_name ?? sk.name ?? '';
    if (!label) continue;
    if (sk.category === 'soft') {
      if (!softSkills.includes(label)) softSkills.push(label);
    } else if (!technicalSkills.includes(label)) {
      technicalSkills.push(label);
    }
  }

  return {
    technicalSkills,
    softSkills,
    education: extractLinesMatching(
      lines,
      /\b(b\.?tech|b\.?e\.?|b\.?s\.?|m\.?tech|m\.?s\.?|bachelor|master|university|college|institute|cgpa|gpa|semester)\b/i,
    ),
    projects: extractLinesMatching(
      lines,
      /\b(project|built|developed|platform|application|system|dashboard|api|capstone|spixo|portal)\b/i,
    ),
    workExperience: extractLinesMatching(
      lines,
      /\b(intern|internship|engineer|developer|worked|experience|collaborated|deployed|maintained)\b/i,
    ),
    certifications: extractLinesMatching(
      lines,
      /\b(certif|aws|azure|google cloud|coursera|udemy|nptel|oracle|microsoft|badge|credential)\b/i,
    ),
  };
}

export async function analyzeAndProposeResumeSkills(
  userId: string,
  extractedText: string,
  resumeId?: string,
) {
  if (!extractedText.trim()) {
    return {
      modelVersion: 'none',
      proposedSkills: [],
      parsedSections: parseResumeSections('', []),
    };
  }
  const taxonomyRes = await query<{
    id: string;
    external_id: string;
    name: string;
    category: string;
    description: string;
    aliases: string[];
  }>('SELECT id, external_id, name, category, description, aliases FROM skills');

  const categoryBySkillId = new Map(taxonomyRes.rows.map((s) => [s.id, s.category]));
  const aiResult = await extractSkillsWithAI(extractedText, taxonomyRes.rows);

  for (const extItem of aiResult.extractions) {
    const existing = await query(
      `SELECT 1 FROM skill_mappings
       WHERE entity_type = 'resume' AND entity_id = $1 AND skill_id = $2 AND review_status = 'pending_review'`,
      [userId, extItem.skill_id],
    );
    if (!existing.rowCount) {
      await query(
        `INSERT INTO skill_mappings (entity_type, entity_id, source_text, evidence_span, skill_id, confidence, review_status, model_version)
         VALUES ('resume', $1, $2, $3, $4, $5, 'pending_review', $6)`,
        [
          userId,
          extItem.source_phrase,
          extItem.evidence_span,
          extItem.skill_id,
          extItem.confidence,
          aiResult.model_version,
        ],
      );
    }
  }

  const enrichedSkills = aiResult.extractions.map((item) => ({
    ...item,
    category: categoryBySkillId.get(item.skill_id) ?? 'technical',
  }));
  const parsedSections = parseResumeSections(extractedText, enrichedSkills);

  if (resumeId) {
    await query('UPDATE documents SET parsed_sections = $1::jsonb WHERE id = $2 AND owner_id = $3', [
      JSON.stringify(parsedSections),
      resumeId,
      userId,
    ]);
  }

  return {
    modelVersion: aiResult.model_version,
    proposedSkills: enrichedSkills,
    parsedSections,
  };
}

export async function storeValidatedDocument(input: {
  userId: string;
  file: Express.Multer.File;
  documentType: 'resume' | 'certificate' | 'project_report' | 'internship_report' | 'transcript';
  resumeTextOverride?: string;
  versionLabel?: string;
  targetRole?: string;
  isPrimary?: boolean;
  ipAddress?: string;
}) {
  const ext = path.extname(input.file.originalname).toLowerCase();
  if (!ALLOWED_EXT.has(ext) || !ALLOWED_MIME.has(input.file.mimetype)) {
    throw Object.assign(new Error('Only PDF, DOCX, TXT, and Markdown files are allowed'), {
      statusCode: 400,
    });
  }
  if (!isValidMagicBytes(ext, input.file.buffer)) {
    throw Object.assign(new Error('File content failed security signature validation'), {
      statusCode: 400,
    });
  }

  await fs.mkdir(config.uploadDir, { recursive: true });
  const safeStorageKey = `${crypto.randomUUID()}${ext}`;
  const destination = path.join(config.uploadDir, safeStorageKey);
  await fs.writeFile(destination, input.file.buffer);

  let extractedText = input.resumeTextOverride?.trim() ?? '';
  if (!extractedText) {
    extractedText =
      (await extractDocumentTextWithAI(input.file.originalname, input.file.buffer)) ??
      extractReadableTextFallback(ext, input.file.buffer);
  }

  if (input.documentType === 'resume' && input.isPrimary) {
    await query(
      `UPDATE documents SET is_primary = FALSE WHERE owner_id = $1 AND document_type = 'resume'`,
      [input.userId],
    );
  }

  const sha256Digest = crypto.createHash('sha256').update(input.file.buffer).digest('hex');
  const inserted = await query<{ id: string }>(
    `INSERT INTO documents (
       owner_id, document_type, original_filename, storage_key, mime_type, file_size_bytes,
       extracted_text, sha256_digest, version_label, target_role, is_primary
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
     RETURNING id, document_type, original_filename, mime_type, file_size_bytes,
               verification_status, visibility, sha256_digest, version_label, target_role, is_primary, created_at`,
    [
      input.userId,
      input.documentType,
      path.basename(input.file.originalname),
      safeStorageKey,
      input.file.mimetype,
      input.file.size,
      extractedText,
      sha256Digest,
      input.versionLabel?.trim() || null,
      input.targetRole?.trim() || null,
      Boolean(input.isPrimary),
    ],
  );

  let proposedSkills: unknown[] = [];
  let parsedSections: ParsedResumeSections | null = null;
  if (input.documentType === 'resume') {
    const analysis = await analyzeAndProposeResumeSkills(
      input.userId,
      extractedText,
      inserted.rows[0].id,
    );
    proposedSkills = analysis.proposedSkills;
    parsedSections = analysis.parsedSections;
  }

  await recordAuditLog({
    actorId: input.userId,
    actorRole: 'student',
    action: 'DOCUMENT_UPLOADED',
    resourceType: 'document',
    resourceId: inserted.rows[0].id,
    metadata: { documentType: input.documentType, sizeBytes: input.file.size },
    ipAddress: input.ipAddress,
  });

  return {
    document: { ...inserted.rows[0], parsed_sections: parsedSections },
    proposedSkills,
    parsedSections,
  };
}

export async function deleteOwnedDocument(input: {
  documentId: string;
  userId: string;
  ipAddress?: string;
}): Promise<boolean> {
  const deleted = await query<{ id: string; storage_key: string; original_filename: string }>(
    'DELETE FROM documents WHERE id = $1 AND owner_id = $2 RETURNING id, storage_key, original_filename',
    [input.documentId, input.userId],
  );
  if (!deleted.rowCount) return false;

  const filePath = path.join(config.uploadDir, path.basename(deleted.rows[0].storage_key));
  await fs.unlink(filePath).catch(() => {});

  await recordAuditLog({
    actorId: input.userId,
    actorRole: 'student',
    action: 'DOCUMENT_DELETED',
    resourceType: 'document',
    resourceId: input.documentId,
    metadata: { filename: deleted.rows[0].original_filename },
    ipAddress: input.ipAddress,
  });
  return true;
}
