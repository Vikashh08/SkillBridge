import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { config } from '../config.js';
import { query } from '../db/pool.js';
import { requireActiveAccount, requireAuth, requireRole } from '../middleware/auth.js';
import { extractDocumentTextWithAI, extractSkillsWithAI } from '../services/aiClient.js';
import { recordAuditLog } from '../services/audit.js';
import { createNotification } from '../services/notifications.js';

export const portfoliosRouter = Router();

const upload = multer({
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

function isValidMagicBytes(ext: string, buffer: Buffer): boolean {
  if (ext === '.pdf') {
    return buffer.subarray(0, 5).toString('ascii') === '%PDF-';
  }
  if (ext === '.docx') {
    // ZIP container header PK\x03\x04
    return buffer.length >= 4 && buffer[0] === 0x50 && buffer[1] === 0x4b && buffer[2] === 0x03 && buffer[3] === 0x04;
  }
  // For .txt / .md ensure no null bytes (binary payload rejection)
  return !buffer.includes(0);
}

function extractReadableText(ext: string, buffer: Buffer): string {
  if (ext === '.txt' || ext === '.md') {
    return buffer.toString('utf8').slice(0, 20000);
  }
  // Lightweight printable ASCII fallback for PDF streams when pypdf is unavailable
  const raw = buffer.toString('latin1');
  const matches = raw.match(/[A-Za-z0-9 ,.;:+\-/#()]{4,}/g) ?? [];
  return matches.join(' ').slice(0, 20000);
}

portfoliosRouter.get(
  '/me',
  requireAuth,
  requireActiveAccount,
  requireRole('student'),
  async (req, res) => {
    const userId = req.authUser!.id;
    const [portfolioRes, docsRes] = await Promise.all([
      query('SELECT * FROM portfolios WHERE student_id = $1', [userId]),
      query(
        `SELECT id, document_type, original_filename, mime_type, file_size_bytes,
                verification_status, verification_method, verified_at, visibility, sha256_digest, created_at
         FROM documents WHERE owner_id = $1 ORDER BY created_at DESC`,
        [userId],
      ),
    ]);

    res.json({
      portfolio: portfolioRes.rows[0] ?? {
        student_id: userId,
        title: `${req.authUser!.fullName} — Portfolio`,
        summary: '',
        projects_json: [],
        visibility: 'applied_recruiters',
      },
      documents: docsRes.rows,
    });
  },
);

const updatePortfolioSchema = z.object({
  title: z.string().min(2).max(160),
  summary: z.string().max(1000).optional(),
  visibility: z.enum(['private', 'applied_recruiters', 'recruiters']),
  projects: z.array(
    z.object({
      id: z.string(),
      title: z.string().min(2).max(140),
      description: z.string().max(800),
      technologies: z.array(z.string().max(50)).max(15),
      repositoryUrl: z.string().url().optional().or(z.literal('')),
      outcome: z.string().max(400).optional(),
    }),
  ),
});

portfoliosRouter.put(
  '/me',
  requireAuth,
  requireActiveAccount,
  requireRole('student'),
  async (req, res) => {
    const parsed = updatePortfolioSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.flatten() });
      return;
    }
    const userId = req.authUser!.id;
    const d = parsed.data;

    const upserted = await query(
      `INSERT INTO portfolios (student_id, title, summary, projects_json, visibility)
       VALUES ($1, $2, $3, $4::jsonb, $5)
       ON CONFLICT (student_id) DO UPDATE SET
         title = EXCLUDED.title,
         summary = EXCLUDED.summary,
         projects_json = EXCLUDED.projects_json,
         visibility = EXCLUDED.visibility,
         updated_at = NOW()
       RETURNING *`,
      [userId, d.title, d.summary ?? '', JSON.stringify(d.projects), d.visibility],
    );

    await query(
      'UPDATE student_profiles SET portfolio_visibility = $1, updated_at = NOW() WHERE user_id = $2',
      [d.visibility, userId],
    );

    res.json({ portfolio: upserted.rows[0] });
  },
);

portfoliosRouter.post(
  '/me/documents',
  requireAuth,
  requireActiveAccount,
  requireRole('student'),
  upload.single('file'),
  async (req, res) => {
    try {
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'Document file is required' });
        return;
      }

      const docTypeSchema = z.enum([
        'resume',
        'certificate',
        'project_report',
        'internship_report',
      ]);
      const docTypeParsed = docTypeSchema.safeParse(req.body.documentType ?? 'resume');
      if (!docTypeParsed.success) {
        res.status(400).json({ error: 'Invalid documentType' });
        return;
      }

      const ext = path.extname(file.originalname).toLowerCase();
      if (!ALLOWED_EXT.has(ext) || !ALLOWED_MIME.has(file.mimetype)) {
        res.status(400).json({ error: 'Only PDF, DOCX, TXT, and Markdown files are allowed' });
        return;
      }

      if (!isValidMagicBytes(ext, file.buffer)) {
        res.status(400).json({ error: 'File content failed security signature validation' });
        return;
      }

      await fs.mkdir(config.uploadDir, { recursive: true });
      const safeStorageKey = `${crypto.randomUUID()}${ext}`;
      const destination = path.join(config.uploadDir, safeStorageKey);
      await fs.writeFile(destination, file.buffer);

      let extractedText =
        typeof req.body.resumeText === 'string' && req.body.resumeText.trim().length > 0
          ? req.body.resumeText.trim()
          : '';
      if (!extractedText) {
        extractedText =
          (await extractDocumentTextWithAI(file.originalname, file.buffer)) ??
          extractReadableText(ext, file.buffer);
      }

      const sha256Digest = crypto.createHash('sha256').update(file.buffer).digest('hex');
      const userId = req.authUser!.id;
      const inserted = await query<{ id: string }>(
        `INSERT INTO documents (owner_id, document_type, original_filename, storage_key, mime_type, file_size_bytes, extracted_text, sha256_digest)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING id, document_type, original_filename, mime_type, file_size_bytes, verification_status, visibility, sha256_digest, created_at`,
        [
          userId,
          docTypeParsed.data,
          path.basename(file.originalname),
          safeStorageKey,
          file.mimetype,
          file.size,
          extractedText,
          sha256Digest,
        ],
      );

      let proposedSkills: unknown[] = [];
      if (docTypeParsed.data === 'resume' && extractedText.trim().length > 0) {
        const taxonomyRes = await query<{
          id: string;
          external_id: string;
          name: string;
          description: string;
          aliases: string[];
        }>('SELECT id, external_id, name, description, aliases FROM skills');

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
        proposedSkills = aiResult.extractions;
      }

      await recordAuditLog({
        actorId: userId,
        actorRole: 'student',
        action: 'DOCUMENT_UPLOADED',
        resourceType: 'document',
        resourceId: inserted.rows[0].id,
        metadata: { documentType: docTypeParsed.data, sizeBytes: file.size },
        ipAddress: req.ip,
      });

      res.status(201).json({
        document: inserted.rows[0],
        proposedSkills,
        note: 'Extracted skills require student confirmation before being added to your confirmed profile.',
      });
    } catch (err) {
      console.error('Upload error:', err);
      res.status(500).json({ error: 'Document upload failed' });
    }
  },
);

portfoliosRouter.delete(
  '/me/documents/:id',
  requireAuth,
  requireActiveAccount,
  requireRole('student'),
  async (req, res) => {
    const deleted = await query<{ id: string; storage_key: string; original_filename: string }>(
      'DELETE FROM documents WHERE id = $1 AND owner_id = $2 RETURNING id, storage_key, original_filename',
      [req.params.id, req.authUser!.id],
    );
    if (!deleted.rowCount) {
      res.status(404).json({ error: 'Document not found' });
      return;
    }

    const filePath = path.join(config.uploadDir, path.basename(deleted.rows[0].storage_key));
    await fs.unlink(filePath).catch(() => {});

    await recordAuditLog({
      actorId: req.authUser!.id,
      actorRole: 'student',
      action: 'DOCUMENT_DELETED',
      resourceType: 'document',
      resourceId: String(req.params.id),
      metadata: { filename: deleted.rows[0].original_filename },
      ipAddress: req.ip,
    });
    res.json({ ok: true });
  },
);

portfoliosRouter.get('/documents/:id/download', requireAuth, requireActiveAccount, async (req, res) => {
  const docRes = await query<{
    id: string;
    owner_id: string;
    original_filename: string;
    storage_key: string;
    mime_type: string;
    visibility: string;
  }>('SELECT * FROM documents WHERE id = $1', [req.params.id]);

  if (!docRes.rowCount) {
    res.status(404).json({ error: 'Document not found' });
    return;
  }

  const doc = docRes.rows[0];
  const requester = req.authUser!;
  let authorized = doc.owner_id === requester.id || requester.activeRole === 'institution';

  if (!authorized && requester.activeRole === 'industry') {
    const profileRes = await query<{ portfolio_visibility: string }>(
      'SELECT portfolio_visibility FROM student_profiles WHERE user_id = $1',
      [doc.owner_id],
    );
    const vis = profileRes.rows[0]?.portfolio_visibility ?? 'private';
    if (vis === 'recruiters') {
      authorized = true;
    } else if (vis === 'applied_recruiters' && requester.organizationId) {
      const appCheck = await query(
        `SELECT 1 FROM applications a JOIN jobs j ON j.id = a.job_id
         WHERE a.student_id = $1 AND j.organization_id = $2 LIMIT 1`,
        [doc.owner_id, requester.organizationId],
      );
      authorized = Boolean(appCheck.rowCount && appCheck.rowCount > 0);
    }
  }

  if (!authorized) {
    res.status(403).json({ error: 'Forbidden: document access not permitted by owner privacy settings' });
    return;
  }

  const filePath = path.join(config.uploadDir, path.basename(doc.storage_key));
  try {
    const data = await fs.readFile(filePath);
    res.setHeader('Content-Type', doc.mime_type);
    res.setHeader('Content-Disposition', `attachment; filename="${doc.original_filename.replace(/"/g, '')}"`);
    res.send(data);
  } catch {
    res.status(404).json({ error: 'File payload missing from storage' });
  }
});

portfoliosRouter.get('/students/:studentId', requireAuth, requireActiveAccount, async (req, res) => {
  const targetStudentId = req.params.studentId;
  const requester = req.authUser!;

  const profileRes = await query(
    `SELECT u.id, u.full_name, u.email, sp.education, sp.department, sp.program,
            sp.graduation_year, sp.headline, sp.portfolio_visibility
     FROM users u LEFT JOIN student_profiles sp ON sp.user_id = u.id
     WHERE u.id = $1`,
    [targetStudentId],
  );
  if (!profileRes.rowCount) {
    res.status(404).json({ error: 'Student not found' });
    return;
  }

  const visibility = profileRes.rows[0].portfolio_visibility ?? 'private';
  let permitted =
    requester.id === targetStudentId || requester.activeRole === 'institution';

  if (!permitted && requester.activeRole === 'industry') {
    if (visibility === 'recruiters') {
      permitted = true;
    } else if (visibility === 'applied_recruiters' && requester.organizationId) {
      const appCheck = await query(
        `SELECT 1 FROM applications a JOIN jobs j ON j.id = a.job_id
         WHERE a.student_id = $1 AND j.organization_id = $2 LIMIT 1`,
        [targetStudentId, requester.organizationId],
      );
      permitted = Boolean(appCheck.rowCount && appCheck.rowCount > 0);
    }
  }

  if (!permitted) {
    res.status(403).json({
      error: 'Portfolio access denied: student privacy settings restrict this view.',
    });
    return;
  }

  const [portfolioRes, docsRes, skillsRes] = await Promise.all([
    query('SELECT title, summary, projects_json, visibility FROM portfolios WHERE student_id = $1', [
      targetStudentId,
    ]),
    query(
      `SELECT id, document_type, original_filename, verification_status, verification_method, created_at
       FROM documents WHERE owner_id = $1 ORDER BY created_at DESC`,
      [targetStudentId],
    ),
    query(
      `SELECT s.name, s.external_id, ss.proficiency, ss.evidence_status, ss.evidence_text
       FROM student_skills ss JOIN skills s ON s.id = ss.skill_id
       WHERE ss.student_id = $1 AND ss.confirmed_by_user = TRUE`,
      [targetStudentId],
    ),
  ]);

  res.json({
    student: profileRes.rows[0],
    portfolio: portfolioRes.rows[0] ?? null,
    documents: docsRes.rows,
    skills: skillsRes.rows,
  });
});

portfoliosRouter.get(
  '/pending-verifications',
  requireAuth,
  requireActiveAccount,
  requireRole('institution', 'academician'),
  async (_req, res) => {
    const rows = await query(
      `SELECT d.id, d.owner_id, u.full_name AS student_name, u.email AS student_email,
              d.document_type, d.original_filename, d.file_size_bytes,
              d.verification_status, d.verification_method, d.sha256_digest, d.created_at
       FROM documents d
       JOIN users u ON u.id = d.owner_id
       WHERE d.document_type IN ('certificate', 'project_report', 'internship_report')
       ORDER BY CASE d.verification_status WHEN 'pending' THEN 0 ELSE 1 END, d.created_at DESC`,
    );
    res.json({ documents: rows.rows });
  },
);

const verifyDocSchema = z.object({
  status: z.enum(['verified', 'rejected']),
  verificationMethod: z.string().min(2).max(160),
});

portfoliosRouter.patch(
  '/documents/:id/verify',
  requireAuth,
  requireActiveAccount,
  requireRole('institution', 'academician'),
  async (req, res) => {
    const parsed = verifyDocSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.flatten() });
      return;
    }
    const updated = await query<{
      id: string;
      owner_id: string;
      original_filename: string;
      verification_status: string;
      verification_method: string;
      sha256_digest: string | null;
      verified_at: string;
    }>(
      `UPDATE documents
       SET verification_status = $1, verified_by = $2, verification_method = $3, verified_at = NOW()
       WHERE id = $4
       RETURNING id, owner_id, original_filename, verification_status, verification_method, sha256_digest, verified_at`,
      [parsed.data.status, req.authUser!.id, parsed.data.verificationMethod, req.params.id],
    );
    if (!updated.rowCount) {
      res.status(404).json({ error: 'Document not found' });
      return;
    }

    await createNotification({
      userId: updated.rows[0].owner_id,
      category: 'governance',
      title: `Credential ${parsed.data.status}`,
      message: `${updated.rows[0].original_filename} was marked "${parsed.data.status}" (${parsed.data.verificationMethod}).`,
      link: '/student/portfolio',
    });

    await recordAuditLog({
      actorId: req.authUser!.id,
      actorRole: req.authUser!.activeRole,
      action: 'DOCUMENT_VERIFICATION_UPDATED',
      resourceType: 'document',
      resourceId: String(req.params.id),
      metadata: parsed.data,
      ipAddress: req.ip,
    });

    res.json({ document: updated.rows[0] });
  },
);
