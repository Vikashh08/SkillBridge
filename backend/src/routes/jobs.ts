import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db/pool.js';
import { requireActiveAccount, requireAuth, requireRole } from '../middleware/auth.js';
import {
  analyzeMatchWithAI,
  extractSkillsWithAI,
  type JobSkillForMatch,
  type StudentSkillForMatch,
} from '../services/aiClient.js';
import { recordAuditLog } from '../services/audit.js';
import { createNotification } from '../services/notifications.js';

export const jobsRouter = Router();

jobsRouter.get('/', async (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const type = typeof req.query.type === 'string' ? req.query.type.trim() : '';
  const workMode = typeof req.query.workMode === 'string' ? req.query.workMode.trim() : '';

  const rows = await query(
    `SELECT j.id, j.title, j.description, j.opportunity_type, j.location, j.work_mode,
            j.duration, j.eligibility, j.status, j.deadline, j.created_at,
            o.id AS organization_id, o.name AS organization_name, o.industry,
            occ.soc_code, occ.title AS occupation_title,
            COALESCE(
              json_agg(
                json_build_object(
                  'skillId', s.id,
                  'skillName', s.name,
                  'externalId', s.external_id,
                  'requirementType', js.requirement_type,
                  'importance', js.importance,
                  'expectedProficiency', js.expected_proficiency,
                  'sourcePhrase', js.source_phrase
                )
              ) FILTER (WHERE s.id IS NOT NULL),
              '[]'::json
            ) AS skills
     FROM jobs j
     JOIN organizations o ON o.id = j.organization_id
     LEFT JOIN onet_occupations occ ON occ.id = j.target_occupation_id
     LEFT JOIN job_skills js ON js.job_id = j.id
     LEFT JOIN skills s ON s.id = js.skill_id
     WHERE j.status = 'published'
       AND ($1 = '' OR j.title ILIKE '%' || $1 || '%' OR j.description ILIKE '%' || $1 || '%' OR o.name ILIKE '%' || $1 || '%')
       AND ($2 = '' OR j.opportunity_type = $2)
       AND ($3 = '' OR j.work_mode = $3)
     GROUP BY j.id, o.id, occ.id
     ORDER BY j.created_at DESC`,
    [q, type, workMode],
  );
  res.json({ jobs: rows.rows });
});

jobsRouter.get(
  '/mine',
  requireAuth,
  requireActiveAccount,
  requireRole('industry'),
  async (req, res) => {
    const orgId = req.authUser!.organizationId;
    const rows = await query(
      `SELECT j.*, o.name AS organization_name,
              (SELECT count(*)::int FROM applications a WHERE a.job_id = j.id) AS applicant_count,
              COALESCE(
                json_agg(
                  json_build_object(
                    'skillId', s.id,
                    'skillName', s.name,
                    'externalId', s.external_id,
                    'requirementType', js.requirement_type,
                    'importance', js.importance,
                    'expectedProficiency', js.expected_proficiency
                  )
                ) FILTER (WHERE s.id IS NOT NULL),
                '[]'::json
              ) AS skills
       FROM jobs j
       JOIN organizations o ON o.id = j.organization_id
       LEFT JOIN job_skills js ON js.job_id = j.id
       LEFT JOIN skills s ON s.id = js.skill_id
       WHERE j.organization_id = $1
       GROUP BY j.id, o.name
       ORDER BY j.created_at DESC`,
      [orgId],
    );
    res.json({ jobs: rows.rows });
  },
);

jobsRouter.get('/applications/me', requireAuth, requireActiveAccount, requireRole('student'), async (req, res) => {
  const rows = await query(
    `SELECT a.id, a.job_id, a.status, a.cover_note, a.feedback_note, a.match_score, a.created_at, a.updated_at,
            j.title AS job_title, j.opportunity_type, j.location, j.work_mode, o.name AS company_name
     FROM applications a
     JOIN jobs j ON j.id = a.job_id
     JOIN organizations o ON o.id = j.organization_id
     WHERE a.student_id = $1
     ORDER BY a.created_at DESC`,
    [req.authUser!.id],
  );
  res.json({ applications: rows.rows });
});

jobsRouter.get('/shortlists/mine', requireAuth, requireActiveAccount, requireRole('industry'), async (req, res) => {
  const rows = await query(
    `SELECT sh.*, u.full_name AS student_name, u.email AS student_email, j.title AS job_title
     FROM shortlists sh
     JOIN users u ON u.id = sh.student_id
     JOIN jobs j ON j.id = sh.job_id
     WHERE sh.organization_id = $1
     ORDER BY sh.created_at DESC`,
    [req.authUser!.organizationId],
  );
  res.json({ shortlists: rows.rows });
});

jobsRouter.get('/:id', async (req, res) => {
  const row = await query(
    `SELECT j.*, o.name AS organization_name, o.industry, occ.soc_code, occ.title AS occupation_title,
            COALESCE(
              json_agg(
                json_build_object(
                  'skillId', s.id,
                  'skillName', s.name,
                  'externalId', s.external_id,
                  'requirementType', js.requirement_type,
                  'importance', js.importance,
                  'expectedProficiency', js.expected_proficiency,
                  'sourcePhrase', js.source_phrase
                )
              ) FILTER (WHERE s.id IS NOT NULL),
              '[]'::json
            ) AS skills
     FROM jobs j
     JOIN organizations o ON o.id = j.organization_id
     LEFT JOIN onet_occupations occ ON occ.id = j.target_occupation_id
     LEFT JOIN job_skills js ON js.job_id = j.id
     LEFT JOIN skills s ON s.id = js.skill_id
     WHERE j.id = $1
     GROUP BY j.id, o.id, occ.id`,
    [req.params.id],
  );
  if (!row.rowCount) {
    res.status(404).json({ error: 'Job not found' });
    return;
  }
  res.json({ job: row.rows[0] });
});

const createJobSchema = z.object({
  title: z.string().min(3).max(160),
  description: z.string().min(10).max(4000),
  opportunityType: z
    .enum(['full_time', 'internship', 'sponsored_project', 'research', 'guest_lecture'])
    .default('full_time'),
  location: z.string().min(2).max(120).default('Remote'),
  workMode: z.enum(['onsite', 'hybrid', 'remote']).default('hybrid'),
  duration: z.string().max(80).optional(),
  eligibility: z.string().max(300).optional(),
  targetOccupationId: z.string().uuid().optional().nullable(),
  status: z.enum(['draft', 'published']).default('published'),
  deadline: z.string().optional().nullable(),
  skills: z
    .array(
      z.object({
        skillId: z.string().uuid(),
        requirementType: z.enum(['required', 'preferred']).default('required'),
        importance: z.number().min(0.1).max(1.0).default(0.9),
        expectedProficiency: z
          .enum(['beginner', 'intermediate', 'advanced', 'expert'])
          .default('intermediate'),
        sourcePhrase: z.string().max(160).optional(),
      }),
    )
    .min(1),
});

jobsRouter.post('/', requireAuth, requireActiveAccount, requireRole('industry'), async (req, res) => {
  const parsed = createJobSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }

  const user = req.authUser!;
  if (!user.organizationId) {
    res.status(400).json({ error: 'Industry user must belong to an organization' });
    return;
  }

  const d = parsed.data;
  const inserted = await query<{ id: string }>(
    `INSERT INTO jobs (organization_id, posted_by, title, description, opportunity_type, location, work_mode, duration, eligibility, target_occupation_id, status, deadline)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
     RETURNING *`,
    [
      user.organizationId,
      user.id,
      d.title,
      d.description,
      d.opportunityType,
      d.location,
      d.workMode,
      d.duration ?? null,
      d.eligibility ?? null,
      d.targetOccupationId ?? null,
      d.status,
      d.deadline ?? null,
    ],
  );

  const jobId = inserted.rows[0].id;
  for (const s of d.skills) {
    await query(
      `INSERT INTO job_skills (job_id, skill_id, requirement_type, importance, expected_proficiency, source_phrase)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (job_id, skill_id) DO UPDATE SET
         requirement_type = EXCLUDED.requirement_type,
         importance = EXCLUDED.importance,
         expected_proficiency = EXCLUDED.expected_proficiency`,
      [jobId, s.skillId, s.requirementType, s.importance, s.expectedProficiency, s.sourcePhrase ?? null],
    );
  }

  await recordAuditLog({
    actorId: user.id,
    actorRole: 'industry',
    action: 'JOB_CREATED',
    resourceType: 'job',
    resourceId: jobId,
    metadata: { title: d.title, status: d.status },
    ipAddress: req.ip,
  });

  res.status(201).json({ job: inserted.rows[0] });
});

const patchJobSchema = z.object({
  status: z.enum(['draft', 'published', 'closed', 'archived']).optional(),
  title: z.string().min(3).max(160).optional(),
  description: z.string().min(10).max(4000).optional(),
});

jobsRouter.patch('/:id', requireAuth, requireActiveAccount, requireRole('industry'), async (req, res) => {
  const parsed = patchJobSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }

  const updated = await query(
    `UPDATE jobs
     SET status = COALESCE($1, status),
         title = COALESCE($2, title),
         description = COALESCE($3, description),
         updated_at = NOW()
     WHERE id = $4 AND organization_id = $5
     RETURNING *`,
    [
      parsed.data.status ?? null,
      parsed.data.title ?? null,
      parsed.data.description ?? null,
      req.params.id,
      req.authUser!.organizationId,
    ],
  );
  if (!updated.rowCount) {
    res.status(404).json({ error: 'Job not found or not owned by your organization' });
    return;
  }
  res.json({ job: updated.rows[0] });
});

jobsRouter.post('/:id/applications', requireAuth, requireActiveAccount, requireRole('student'), async (req, res) => {
  const jobId = req.params.id;
  const studentId = req.authUser!.id;

  const jobRes = await query<{ id: string; title: string; posted_by: string; description: string; status: string }>(
    'SELECT id, title, posted_by, description, status FROM jobs WHERE id = $1',
    [jobId],
  );
  if (!jobRes.rowCount || jobRes.rows[0].status !== 'published') {
    res.status(404).json({ error: 'Published opportunity not found' });
    return;
  }

  const [studentSkillsRes, jobSkillsRes] = await Promise.all([
    query<StudentSkillForMatch>(
      `SELECT ss.skill_id, s.name AS skill_name, s.external_id, ss.proficiency, ss.evidence_status, ss.confirmed_by_user, ss.evidence_text
       FROM student_skills ss JOIN skills s ON s.id = ss.skill_id WHERE ss.student_id = $1`,
      [studentId],
    ),
    query<JobSkillForMatch>(
      `SELECT js.skill_id, s.name AS skill_name, s.external_id, js.requirement_type, js.importance::float, js.expected_proficiency, js.source_phrase
       FROM job_skills js JOIN skills s ON s.id = js.skill_id WHERE js.job_id = $1`,
      [jobId],
    ),
  ]);

  const analysis = await analyzeMatchWithAI({
    studentText: studentSkillsRes.rows.map((s) => `${s.skill_name} ${s.evidence_text ?? ''}`).join(' '),
    jobText: jobRes.rows[0].description,
    studentSkills: studentSkillsRes.rows,
    jobSkills: jobSkillsRes.rows,
    uncertainMappings: [],
  });

  try {
    const appRes = await query(
      `INSERT INTO applications (student_id, job_id, cover_note, match_score)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [studentId, jobId, typeof req.body.coverNote === 'string' ? req.body.coverNote : null, analysis.score],
    );
    await createNotification({
      userId: jobRes.rows[0].posted_by,
      category: 'application',
      title: 'New Candidate Application',
      message: `${req.authUser!.fullName} applied to ${jobRes.rows[0].title} (${Math.round(analysis.score)}% skill match).`,
      link: '/industry/jobs',
    });
    res.status(201).json({ application: appRes.rows[0] });
  } catch (err: unknown) {
    if (typeof err === 'object' && err !== null && 'code' in err && (err as { code: string }).code === '23505') {
      res.status(409).json({ error: 'You have already applied to this opportunity' });
      return;
    }
    throw err;
  }
});

jobsRouter.get('/:id/applications', requireAuth, requireActiveAccount, requireRole('industry'), async (req, res) => {
  const jobCheck = await query('SELECT 1 FROM jobs WHERE id = $1 AND organization_id = $2', [
    req.params.id,
    req.authUser!.organizationId,
  ]);
  if (!jobCheck.rowCount) {
    res.status(404).json({ error: 'Job not found for your organization' });
    return;
  }

  const rows = await query(
    `SELECT a.id, a.student_id, a.status, a.cover_note, a.feedback_note, a.match_score, a.created_at,
            u.full_name AS student_name, u.email AS student_email,
            sp.education, sp.graduation_year, sp.portfolio_visibility
     FROM applications a
     JOIN users u ON u.id = a.student_id
     LEFT JOIN student_profiles sp ON sp.user_id = u.id
     WHERE a.job_id = $1
     ORDER BY a.match_score DESC NULLS LAST, a.created_at DESC`,
    [req.params.id],
  );
  res.json({ applications: rows.rows });
});

/**
 * Candidate discovery & skill-based ranking (strictly excludes protected personal attributes).
 */
jobsRouter.get('/:id/candidates', requireAuth, requireActiveAccount, requireRole('industry'), async (req, res) => {
  const jobRes = await query<{ id: string; description: string }>(
    'SELECT id, description FROM jobs WHERE id = $1 AND organization_id = $2',
    [req.params.id, req.authUser!.organizationId],
  );
  if (!jobRes.rowCount) {
    res.status(404).json({ error: 'Job not found for your organization' });
    return;
  }

  const jobSkillsRes = await query<JobSkillForMatch>(
    `SELECT js.skill_id, s.name AS skill_name, s.external_id, js.requirement_type, js.importance::float, js.expected_proficiency, js.source_phrase
     FROM job_skills js JOIN skills s ON s.id = js.skill_id WHERE js.job_id = $1`,
    [req.params.id],
  );

  const studentsRes = await query<{
    id: string;
    full_name: string;
    education: string | null;
    graduation_year: number | null;
    portfolio_visibility: string;
    application_status: string | null;
  }>(
    `SELECT u.id, u.full_name, sp.education, sp.graduation_year,
            COALESCE(sp.portfolio_visibility, 'private') AS portfolio_visibility,
            a.status AS application_status
     FROM users u
     JOIN user_roles ur ON ur.user_id = u.id AND ur.role = 'student' AND ur.approval_status = 'approved'
     LEFT JOIN student_profiles sp ON sp.user_id = u.id
     LEFT JOIN applications a ON a.student_id = u.id AND a.job_id = $1
     WHERE u.status = 'active' AND (sp.portfolio_visibility = 'recruiters' OR a.id IS NOT NULL)`,
    [req.params.id],
  );

  const candidates = await Promise.all(
    studentsRes.rows.map(async (st) => {
      const stSkills = await query<StudentSkillForMatch>(
        `SELECT ss.skill_id, s.name AS skill_name, s.external_id, ss.proficiency, ss.evidence_status, ss.confirmed_by_user, ss.evidence_text
         FROM student_skills ss JOIN skills s ON s.id = ss.skill_id WHERE ss.student_id = $1 AND ss.confirmed_by_user = TRUE`,
        [st.id],
      );
      const match = await analyzeMatchWithAI({
        studentText: stSkills.rows.map((s) => `${s.skill_name} ${s.evidence_text ?? ''}`).join(' '),
        jobText: jobRes.rows[0].description,
        studentSkills: stSkills.rows,
        jobSkills: jobSkillsRes.rows,
        uncertainMappings: [],
      });
      return {
        studentId: st.id,
        fullName: st.full_name,
        education: st.education,
        graduationYear: st.graduation_year,
        applicationStatus: st.application_status,
        portfolioAccessible: st.portfolio_visibility !== 'private',
        matchScore: match.score,
        explanation: match.explanation,
        matchedSkills: match.matched_required,
        potentialGaps: match.missing_required,
      };
    }),
  );

  candidates.sort((a, b) => b.matchScore - a.matchScore);
  res.json({ candidates });
});

const patchAppStatusSchema = z.object({
  status: z.enum(['submitted', 'shortlisted', 'rejected', 'selected']),
  feedbackNote: z.string().max(1000).optional(),
});

jobsRouter.patch('/applications/:id/status', requireAuth, requireActiveAccount, requireRole('industry'), async (req, res) => {
  const parsed = patchAppStatusSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }

  const updated = await query<{ id: string; student_id: string; status: string; job_title: string }>(
    `UPDATE applications a
     SET status = $1, feedback_note = COALESCE($2, a.feedback_note), updated_at = NOW()
     FROM jobs j
     WHERE a.id = $3 AND a.job_id = j.id AND j.organization_id = $4
     RETURNING a.*, j.title AS job_title`,
    [parsed.data.status, parsed.data.feedbackNote ?? null, req.params.id, req.authUser!.organizationId],
  );
  if (!updated.rowCount) {
    res.status(404).json({ error: 'Application not found for your organization' });
    return;
  }

  await createNotification({
    userId: updated.rows[0].student_id,
    category: 'application',
    title: `Application Status Updated: ${parsed.data.status}`,
    message: `Your application for ${updated.rows[0].job_title} is now marked "${parsed.data.status}".`,
    link: '/student/jobs',
  });

  await recordAuditLog({
    actorId: req.authUser!.id,
    actorRole: 'industry',
    action: 'APPLICATION_STATUS_UPDATED',
    resourceType: 'application',
    resourceId: String(req.params.id),
    metadata: { status: parsed.data.status },
    ipAddress: req.ip,
  });

  res.json({ application: updated.rows[0] });
});

jobsRouter.post('/extract-skills', requireAuth, requireActiveAccount, requireRole('industry'), async (req, res) => {
  const description = typeof req.body.description === 'string' ? req.body.description.trim() : '';
  if (description.length < 10) {
    res.status(400).json({ error: 'Provide at least 10 characters of job description text' });
    return;
  }
  const taxonomyRes = await query<{
    id: string;
    external_id: string;
    name: string;
    description: string;
    aliases: string[];
  }>('SELECT id, external_id, name, description, aliases FROM skills');
  const ai = await extractSkillsWithAI(description, taxonomyRes.rows);
  res.json(ai);
});

const shortlistSchema = z.object({
  jobId: z.string().uuid(),
  studentId: z.string().uuid(),
  notes: z.string().max(1000).optional(),
  decision: z.enum(['shortlisted', 'interviewing', 'offer', 'archived']).default('shortlisted'),
});

jobsRouter.post('/shortlists', requireAuth, requireActiveAccount, requireRole('industry'), async (req, res) => {
  const parsed = shortlistSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const user = req.authUser!;
  const jobCheck = await query('SELECT 1 FROM jobs WHERE id = $1 AND organization_id = $2', [
    parsed.data.jobId,
    user.organizationId,
  ]);
  if (!jobCheck.rowCount) {
    res.status(404).json({ error: 'Job not found for your organization' });
    return;
  }

  const saved = await query(
    `INSERT INTO shortlists (recruiter_id, organization_id, job_id, student_id, notes, decision)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (organization_id, job_id, student_id) DO UPDATE SET
       notes = COALESCE(EXCLUDED.notes, shortlists.notes),
       decision = EXCLUDED.decision,
       updated_at = NOW()
     RETURNING *`,
    [user.id, user.organizationId, parsed.data.jobId, parsed.data.studentId, parsed.data.notes ?? null, parsed.data.decision],
  );
  res.status(201).json({ shortlist: saved.rows[0] });
});

jobsRouter.delete('/shortlists/:id', requireAuth, requireActiveAccount, requireRole('industry'), async (req, res) => {
  const deleted = await query(
    'DELETE FROM shortlists WHERE id = $1 AND organization_id = $2 RETURNING id',
    [req.params.id, req.authUser!.organizationId],
  );
  if (!deleted.rowCount) {
    res.status(404).json({ error: 'Shortlist entry not found' });
    return;
  }
  res.json({ ok: true });
});
