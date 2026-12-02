import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { query } from '../db/pool.js';
import { requireActiveAccount, requireAuth, requireRole } from '../middleware/auth.js';
import { suggestRelatedSkillsWithAI } from '../services/aiClient.js';
import { recordAuditLog } from '../services/audit.js';
import {
  deleteOwnedDocument,
  documentUploadMiddleware,
  storeValidatedDocument,
} from '../services/documentPipeline.js';

export const studentsRouter = Router();

studentsRouter.use(requireAuth, requireActiveAccount, requireRole('student'));

async function computeProfileCompletion(userId: string): Promise<number> {
  const [userRes, profRes, eduRes, skillRes, projRes, docRes, prefRes] = await Promise.all([
    query<{ full_name: string; phone: string | null }>('SELECT full_name, phone FROM users WHERE id = $1', [userId]),
    query<{
      education: string | null;
      headline: string | null;
      career_goals: string | null;
      location: string | null;
      github_url: string | null;
    }>('SELECT education, headline, career_goals, location, github_url FROM student_profiles WHERE user_id = $1', [userId]),
    query<{ cnt: number }>('SELECT count(*)::int AS cnt FROM education_records WHERE student_id = $1', [userId]),
    query<{ cnt: number }>('SELECT count(*)::int AS cnt FROM student_skills WHERE student_id = $1 AND confirmed_by_user = TRUE', [userId]),
    query<{ cnt: number }>('SELECT count(*)::int AS cnt FROM student_projects WHERE student_id = $1', [userId]),
    query<{ cnt: number }>('SELECT count(*)::int AS cnt FROM documents WHERE owner_id = $1', [userId]),
    query<{ cnt: number }>('SELECT count(*)::int AS cnt FROM career_preferences WHERE student_id = $1', [userId]),
  ]);

  const u = userRes.rows[0];
  const p = profRes.rows[0];
  const checks = [
    Boolean(u?.full_name),
    Boolean(p?.headline),
    Boolean(p?.location || u?.phone),
    Boolean(p?.github_url),
    Boolean(p?.education || (eduRes.rows[0]?.cnt ?? 0) > 0),
    (skillRes.rows[0]?.cnt ?? 0) >= 3,
    (projRes.rows[0]?.cnt ?? 0) >= 1,
    (docRes.rows[0]?.cnt ?? 0) >= 1,
    Boolean(p?.career_goals || (prefRes.rows[0]?.cnt ?? 0) > 0),
  ];
  const score = checks.filter(Boolean).length;
  return Math.round((score / checks.length) * 100);
}

studentsRouter.get('/me', async (req, res) => {
  const userId = req.authUser!.id;
  const [profile, completionPct] = await Promise.all([
    query(
      `SELECT u.id, u.email, u.full_name, u.phone, u.status,
              sp.education, sp.department, sp.program, sp.graduation_year,
              sp.interests, sp.career_goals, sp.headline, sp.portfolio_visibility,
              sp.location, sp.linkedin_url, sp.github_url, sp.portfolio_url, sp.updated_at
       FROM users u
       LEFT JOIN student_profiles sp ON sp.user_id = u.id
       WHERE u.id = $1`,
      [userId],
    ),
    computeProfileCompletion(userId),
  ]);
  res.json({ profile: profile.rows[0], profileCompletionPct: completionPct });
});

const patchProfileSchema = z.object({
  fullName: z.string().min(2).max(120).optional(),
  phone: z.string().max(30).optional(),
  location: z.string().max(120).optional(),
  linkedinUrl: z.string().url().optional().or(z.literal('')),
  githubUrl: z.string().url().optional().or(z.literal('')),
  portfolioUrl: z.string().url().optional().or(z.literal('')),
  education: z.string().max(160).optional(),
  department: z.string().max(120).optional(),
  program: z.string().max(120).optional(),
  graduationYear: z.number().int().min(2000).max(2040).optional(),
  interests: z.array(z.string().max(60)).max(20).optional(),
  careerGoals: z.string().max(800).optional(),
  headline: z.string().max(180).optional(),
  portfolioVisibility: z.enum(['private', 'applied_recruiters', 'recruiters']).optional(),
});

async function handleProfileUpdate(req: Request, res: Response): Promise<void> {
  const parsed = patchProfileSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const userId = req.authUser!.id;
  const d = parsed.data;

  if (d.fullName || d.phone !== undefined) {
    await query(
      'UPDATE users SET full_name = COALESCE($1, full_name), phone = COALESCE($2, phone), updated_at = NOW() WHERE id = $3',
      [d.fullName ?? null, d.phone ?? null, userId],
    );
  }

  await query(
    `INSERT INTO student_profiles (
       user_id, education, department, program, graduation_year, interests,
       career_goals, headline, portfolio_visibility, location, linkedin_url, github_url, portfolio_url
     )
     VALUES ($1, $2, $3, $4, $5, COALESCE($6::text[], '{}'::text[]), $7, $8, COALESCE($9, 'applied_recruiters'), $10, $11, $12, $13)
     ON CONFLICT (user_id) DO UPDATE SET
       education = COALESCE(EXCLUDED.education, student_profiles.education),
       department = COALESCE(EXCLUDED.department, student_profiles.department),
       program = COALESCE(EXCLUDED.program, student_profiles.program),
       graduation_year = COALESCE(EXCLUDED.graduation_year, student_profiles.graduation_year),
       interests = COALESCE($6::text[], student_profiles.interests),
       career_goals = COALESCE(EXCLUDED.career_goals, student_profiles.career_goals),
       headline = COALESCE(EXCLUDED.headline, student_profiles.headline),
       portfolio_visibility = COALESCE($9, student_profiles.portfolio_visibility),
       location = COALESCE(EXCLUDED.location, student_profiles.location),
       linkedin_url = COALESCE(NULLIF(EXCLUDED.linkedin_url, ''), student_profiles.linkedin_url),
       github_url = COALESCE(NULLIF(EXCLUDED.github_url, ''), student_profiles.github_url),
       portfolio_url = COALESCE(NULLIF(EXCLUDED.portfolio_url, ''), student_profiles.portfolio_url),
       updated_at = NOW()`,
    [
      userId,
      d.education ?? null,
      d.department ?? null,
      d.program ?? null,
      d.graduationYear ?? null,
      d.interests ?? null,
      d.careerGoals ?? null,
      d.headline ?? null,
      d.portfolioVisibility ?? null,
      d.location ?? null,
      d.linkedinUrl ?? null,
      d.githubUrl ?? null,
      d.portfolioUrl ?? null,
    ],
  );

  if (d.portfolioVisibility) {
    await query('UPDATE portfolios SET visibility = $1, updated_at = NOW() WHERE student_id = $2', [
      d.portfolioVisibility,
      userId,
    ]);
    await recordAuditLog({
      actorId: userId,
      actorRole: 'student',
      action: 'PORTFOLIO_VISIBILITY_UPDATED',
      resourceType: 'portfolio',
      resourceId: userId,
      metadata: { visibility: d.portfolioVisibility },
      ipAddress: req.ip,
    });
  }

  const [updated, completionPct] = await Promise.all([
    query(
      `SELECT u.id, u.email, u.full_name, u.phone, sp.*
       FROM users u LEFT JOIN student_profiles sp ON sp.user_id = u.id WHERE u.id = $1`,
      [userId],
    ),
    computeProfileCompletion(userId),
  ]);
  res.json({ profile: updated.rows[0], profileCompletionPct: completionPct });
}

studentsRouter.patch('/me', handleProfileUpdate);
studentsRouter.put('/me/profile', handleProfileUpdate);

// Academic Education Records
studentsRouter.get('/me/education', async (req, res) => {
  const rows = await query(
    'SELECT * FROM education_records WHERE student_id = $1 ORDER BY graduation_year DESC NULLS LAST, created_at DESC',
    [req.authUser!.id],
  );
  res.json({ educationRecords: rows.rows });
});

const educationSchema = z.object({
  institutionName: z.string().min(2).max(200),
  degree: z.string().min(2).max(120),
  branch: z.string().max(120).optional(),
  startYear: z.number().int().min(1990).max(2035).optional(),
  graduationYear: z.number().int().min(1990).max(2040).optional(),
  currentSemester: z.number().int().min(1).max(12).optional(),
  cgpa: z.number().min(0).max(100).optional(),
});

studentsRouter.post('/me/education', async (req, res) => {
  const parsed = educationSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const d = parsed.data;
  const inserted = await query(
    `INSERT INTO education_records (student_id, institution_name, degree, branch, start_year, graduation_year, current_semester, cgpa)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING *`,
    [
      req.authUser!.id,
      d.institutionName,
      d.degree,
      d.branch ?? null,
      d.startYear ?? null,
      d.graduationYear ?? null,
      d.currentSemester ?? null,
      d.cgpa ?? null,
    ],
  );
  res.status(201).json({ educationRecord: inserted.rows[0] });
});

studentsRouter.delete('/me/education/:id', async (req, res) => {
  const deleted = await query('DELETE FROM education_records WHERE id = $1 AND student_id = $2 RETURNING id', [
    req.params.id,
    req.authUser!.id,
  ]);
  if (!deleted.rowCount) {
    res.status(404).json({ error: 'Education record not found' });
    return;
  }
  res.json({ ok: true });
});

// Skills Management + Evidence + AI Related Suggestions
studentsRouter.get('/me/skills', async (req, res) => {
  const userId = req.authUser!.id;
  const [rows, evidenceRes] = await Promise.all([
    query(
      `SELECT ss.id, ss.skill_id, s.name AS skill_name, s.external_id, s.category,
              s.taxonomy_source, s.taxonomy_version, ss.proficiency, ss.experience_months,
              ss.evidence_status, ss.source_phrase, ss.confidence, ss.evidence_text,
              ss.confirmed_by_user, ss.updated_at
       FROM student_skills ss
       JOIN skills s ON s.id = ss.skill_id
       WHERE ss.student_id = $1
       ORDER BY s.name ASC`,
      [userId],
    ),
    query(
      `SELECT id, skill_id, evidence_type, reference_title, reference_url, verified_status, created_at
       FROM skill_evidence WHERE student_id = $1 ORDER BY created_at DESC`,
      [userId],
    ),
  ]);

  const evidenceBySkill = new Map<string, unknown[]>();
  for (const ev of evidenceRes.rows) {
    const list = evidenceBySkill.get(ev.skill_id as string) ?? [];
    list.push(ev);
    evidenceBySkill.set(ev.skill_id as string, list);
  }

  res.json({
    skills: rows.rows.map((r) => ({
      ...r,
      evidenceItems: evidenceBySkill.get(r.skill_id as string) ?? [],
    })),
  });
});

const addSkillSchema = z.object({
  skillId: z.string().uuid(),
  proficiency: z.enum(['beginner', 'elementary', 'intermediate', 'advanced', 'expert']).default('intermediate'),
  experienceMonths: z.number().int().min(0).max(600).default(0),
  evidenceStatus: z.enum(['self_reported', 'project_evidenced', 'verified']).default('self_reported'),
  sourcePhrase: z.string().max(160).optional(),
  evidenceText: z.string().max(400).optional(),
});

studentsRouter.post('/me/skills', async (req, res) => {
  const parsed = addSkillSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const userId = req.authUser!.id;
  const d = parsed.data;

  const inserted = await query(
    `INSERT INTO student_skills (student_id, skill_id, proficiency, experience_months, evidence_status, source_phrase, evidence_text, confirmed_by_user, confidence)
     VALUES ($1, $2, $3, $4, $5, $6, $7, TRUE, 1.0)
     ON CONFLICT (student_id, skill_id) DO UPDATE SET
       proficiency = EXCLUDED.proficiency,
       experience_months = EXCLUDED.experience_months,
       evidence_status = EXCLUDED.evidence_status,
       source_phrase = COALESCE(EXCLUDED.source_phrase, student_skills.source_phrase),
       evidence_text = COALESCE(EXCLUDED.evidence_text, student_skills.evidence_text),
       confirmed_by_user = TRUE,
       updated_at = NOW()
     RETURNING *`,
    [
      userId,
      d.skillId,
      d.proficiency,
      d.experienceMonths,
      d.evidenceStatus,
      d.sourcePhrase ?? null,
      d.evidenceText ?? null,
    ],
  );

  const [existingSkillsRes, taxonomyRes] = await Promise.all([
    query<{ skill_id: string }>('SELECT skill_id FROM student_skills WHERE student_id = $1', [userId]),
    query<{ id: string; external_id: string; name: string; description: string; aliases: string[] }>(
      'SELECT id, external_id, name, description, aliases FROM skills',
    ),
  ]);
  const relatedSuggestions = await suggestRelatedSkillsWithAI(
    d.skillId,
    existingSkillsRes.rows.map((r) => r.skill_id),
    taxonomyRes.rows,
  );

  res.status(201).json({ skill: inserted.rows[0], relatedSuggestions });
});

studentsRouter.delete('/me/skills/:id', async (req, res) => {
  const deleted = await query(
    'DELETE FROM student_skills WHERE id = $1 AND student_id = $2 RETURNING id',
    [req.params.id, req.authUser!.id],
  );
  if (!deleted.rowCount) {
    res.status(404).json({ error: 'Skill entry not found' });
    return;
  }
  res.json({ ok: true });
});

studentsRouter.get('/me/skill-extractions', async (req, res) => {
  const rows = await query(
    `SELECT sm.id, sm.source_text, sm.evidence_span, sm.skill_id,
            s.name AS skill_name, s.external_id, sm.confidence, sm.review_status, sm.model_version, sm.created_at
     FROM skill_mappings sm
     JOIN skills s ON s.id = sm.skill_id
     WHERE sm.entity_type = 'resume' AND sm.entity_id = $1 AND sm.review_status = 'pending_review'
     ORDER BY sm.confidence DESC, sm.created_at DESC`,
    [req.authUser!.id],
  );
  res.json({ extractions: rows.rows });
});

const reviewExtractionSchema = z.object({
  action: z.enum(['confirm', 'correct', 'reject']),
  correctedSkillId: z.string().uuid().optional(),
  proficiency: z.enum(['beginner', 'elementary', 'intermediate', 'advanced', 'expert']).default('intermediate'),
});

studentsRouter.post('/me/skill-extractions/:id/review', async (req, res) => {
  const parsed = reviewExtractionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }

  const userId = req.authUser!.id;
  const mappingRes = await query<{
    id: string;
    skill_id: string;
    source_text: string;
    evidence_span: string | null;
    confidence: number;
  }>(
    `SELECT id, skill_id, source_text, evidence_span, confidence
     FROM skill_mappings
     WHERE id = $1 AND entity_type = 'resume' AND entity_id = $2`,
    [req.params.id, userId],
  );
  if (!mappingRes.rowCount) {
    res.status(404).json({ error: 'Skill extraction not found' });
    return;
  }

  const mapping = mappingRes.rows[0];
  const { action, correctedSkillId, proficiency } = parsed.data;

  if (action === 'reject') {
    await query(
      `UPDATE skill_mappings SET review_status = 'rejected', reviewed_by = $1, updated_at = NOW() WHERE id = $2`,
      [userId, mapping.id],
    );
    res.json({ status: 'rejected' });
    return;
  }

  const targetSkillId = action === 'correct' && correctedSkillId ? correctedSkillId : mapping.skill_id;
  const newStatus = action === 'correct' ? 'corrected' : 'confirmed';

  await query(
    `UPDATE skill_mappings
     SET skill_id = $1, review_status = $2, reviewed_by = $3, updated_at = NOW()
     WHERE id = $4`,
    [targetSkillId, newStatus, userId, mapping.id],
  );

  await query(
    `INSERT INTO student_skills (student_id, skill_id, proficiency, evidence_status, source_phrase, confidence, evidence_text, confirmed_by_user)
     VALUES ($1, $2, $3, 'self_reported', $4, $5, $6, TRUE)
     ON CONFLICT (student_id, skill_id) DO UPDATE SET
       confirmed_by_user = TRUE,
       source_phrase = COALESCE(EXCLUDED.source_phrase, student_skills.source_phrase),
       updated_at = NOW()`,
    [userId, targetSkillId, proficiency, mapping.source_text, mapping.confidence, mapping.evidence_span],
  );

  res.json({ status: newStatus, skillId: targetSkillId });
});

// Normalized Projects & project_skills + Skill Evidence
studentsRouter.get('/me/projects', async (req, res) => {
  const rows = await query(
    `SELECT p.*,
            COALESCE(
              json_agg(
                json_build_object('skillId', s.id, 'skillName', s.name, 'externalId', s.external_id)
              ) FILTER (WHERE s.id IS NOT NULL),
              '[]'::json
            ) AS skills
     FROM student_projects p
     LEFT JOIN project_skills ps ON ps.project_id = p.id
     LEFT JOIN skills s ON s.id = ps.skill_id
     WHERE p.student_id = $1
     GROUP BY p.id
     ORDER BY p.created_at DESC`,
    [req.authUser!.id],
  );
  res.json({ projects: rows.rows });
});

const projectSchema = z.object({
  title: z.string().min(2).max(200),
  category: z.string().max(80).default('Web Application'),
  description: z.string().min(5).max(1500),
  githubUrl: z.string().url().optional().or(z.literal('')),
  liveUrl: z.string().url().optional().or(z.literal('')),
  startDate: z.string().optional().nullable(),
  endDate: z.string().optional().nullable(),
  teamMembers: z.string().max(300).optional(),
  individualContribution: z.string().max(500).optional(),
  outcome: z.string().max(400).optional(),
  skillIds: z.array(z.string().uuid()).default([]),
});

studentsRouter.post('/me/projects', async (req, res) => {
  const parsed = projectSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const userId = req.authUser!.id;
  const d = parsed.data;

  const created = await query<{ id: string }>(
    `INSERT INTO student_projects (student_id, title, category, description, github_url, live_url, start_date, end_date, team_members, individual_contribution, outcome)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
     RETURNING *`,
    [
      userId,
      d.title,
      d.category,
      d.description,
      d.githubUrl || null,
      d.liveUrl || null,
      d.startDate || null,
      d.endDate || null,
      d.teamMembers ?? null,
      d.individualContribution ?? null,
      d.outcome ?? null,
    ],
  );
  const projectId = created.rows[0].id;

  for (const skillId of d.skillIds) {
    await query('INSERT INTO project_skills (project_id, skill_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [
      projectId,
      skillId,
    ]);
    await query(
      `INSERT INTO skill_evidence (student_id, skill_id, evidence_type, reference_id, reference_title, reference_url, verified_status)
       VALUES ($1, $2, 'project', $3, $4, $5, 'evidence_attached')`,
      [userId, skillId, projectId, d.title, d.githubUrl || d.liveUrl || null],
    );
    await query(
      `UPDATE student_skills SET evidence_status = 'project_evidenced', updated_at = NOW()
       WHERE student_id = $1 AND skill_id = $2 AND evidence_status = 'self_reported'`,
      [userId, skillId],
    );
  }

  res.status(201).json({ project: created.rows[0] });
});

studentsRouter.delete('/me/projects/:id', async (req, res) => {
  const deleted = await query('DELETE FROM student_projects WHERE id = $1 AND student_id = $2 RETURNING id', [
    req.params.id,
    req.authUser!.id,
  ]);
  if (!deleted.rowCount) {
    res.status(404).json({ error: 'Project not found' });
    return;
  }
  await query("DELETE FROM skill_evidence WHERE reference_id = $1 AND student_id = $2 AND evidence_type = 'project'", [
    req.params.id,
    req.authUser!.id,
  ]);
  res.json({ ok: true });
});

// Certifications
studentsRouter.get('/me/certifications', async (req, res) => {
  const rows = await query(
    'SELECT * FROM student_certifications WHERE student_id = $1 ORDER BY issue_date DESC NULLS LAST, created_at DESC',
    [req.authUser!.id],
  );
  res.json({ certifications: rows.rows });
});

const certSchema = z.object({
  title: z.string().min(2).max(200),
  issuingOrganization: z.string().min(2).max(160),
  issueDate: z.string().optional().nullable(),
  expiryDate: z.string().optional().nullable(),
  credentialId: z.string().max(120).optional(),
  credentialUrl: z.string().url().optional().or(z.literal('')),
  skillId: z.string().uuid().optional().nullable(),
});

studentsRouter.post('/me/certifications', async (req, res) => {
  const parsed = certSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const userId = req.authUser!.id;
  const d = parsed.data;
  const created = await query<{ id: string }>(
    `INSERT INTO student_certifications (student_id, title, issuing_organization, issue_date, expiry_date, credential_id, credential_url)
     VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
    [
      userId,
      d.title,
      d.issuingOrganization,
      d.issueDate || null,
      d.expiryDate || null,
      d.credentialId ?? null,
      d.credentialUrl || null,
    ],
  );
  if (d.skillId) {
    await query(
      `INSERT INTO skill_evidence (student_id, skill_id, evidence_type, reference_id, reference_title, reference_url, verified_status)
       VALUES ($1, $2, 'certificate', $3, $4, $5, 'evidence_attached')`,
      [userId, d.skillId, created.rows[0].id, d.title, d.credentialUrl || null],
    );
  }
  res.status(201).json({ certification: created.rows[0] });
});

studentsRouter.delete('/me/certifications/:id', async (req, res) => {
  const deleted = await query('DELETE FROM student_certifications WHERE id = $1 AND student_id = $2 RETURNING id', [
    req.params.id,
    req.authUser!.id,
  ]);
  if (!deleted.rowCount) {
    res.status(404).json({ error: 'Certification not found' });
    return;
  }
  res.json({ ok: true });
});

// Achievements
studentsRouter.get('/me/achievements', async (req, res) => {
  const rows = await query(
    'SELECT * FROM student_achievements WHERE student_id = $1 ORDER BY achieved_date DESC NULLS LAST, created_at DESC',
    [req.authUser!.id],
  );
  res.json({ achievements: rows.rows });
});

const achievementSchema = z.object({
  title: z.string().min(2).max(200),
  category: z
    .enum(['competition', 'hackathon', 'publication', 'award', 'leadership', 'workshop', 'volunteering'])
    .default('competition'),
  organizer: z.string().max(160).optional(),
  achievedDate: z.string().optional().nullable(),
  description: z.string().max(600).optional(),
});

studentsRouter.post('/me/achievements', async (req, res) => {
  const parsed = achievementSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const d = parsed.data;
  const created = await query(
    `INSERT INTO student_achievements (student_id, title, category, organizer, achieved_date, description)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
    [req.authUser!.id, d.title, d.category, d.organizer ?? null, d.achievedDate || null, d.description ?? null],
  );
  res.status(201).json({ achievement: created.rows[0] });
});

studentsRouter.delete('/me/achievements/:id', async (req, res) => {
  const deleted = await query('DELETE FROM student_achievements WHERE id = $1 AND student_id = $2 RETURNING id', [
    req.params.id,
    req.authUser!.id,
  ]);
  if (!deleted.rowCount) {
    res.status(404).json({ error: 'Achievement not found' });
    return;
  }
  res.json({ ok: true });
});

// Career Preferences
studentsRouter.get('/me/career-preferences', async (req, res) => {
  const row = await query('SELECT * FROM career_preferences WHERE student_id = $1', [req.authUser!.id]);
  res.json({
    preferences: row.rows[0] ?? {
      student_id: req.authUser!.id,
      target_roles: [],
      preferred_industries: [],
      preferred_locations: [],
      work_preference: 'hybrid',
      employment_types: [],
      expected_graduation: null,
    },
  });
});

const careerPrefSchema = z.object({
  targetRoles: z.array(z.string().max(100)).max(15).default([]),
  preferredIndustries: z.array(z.string().max(100)).max(15).default([]),
  preferredLocations: z.array(z.string().max(100)).max(15).default([]),
  workPreference: z.enum(['onsite', 'hybrid', 'remote', 'flexible']).default('hybrid'),
  employmentTypes: z.array(z.string().max(60)).max(10).default([]),
  expectedGraduation: z.string().optional().nullable(),
});

studentsRouter.put('/me/career-preferences', async (req, res) => {
  const parsed = careerPrefSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const d = parsed.data;
  const saved = await query(
    `INSERT INTO career_preferences (student_id, target_roles, preferred_industries, preferred_locations, work_preference, employment_types, expected_graduation, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())
     ON CONFLICT (student_id) DO UPDATE SET
       target_roles = EXCLUDED.target_roles,
       preferred_industries = EXCLUDED.preferred_industries,
       preferred_locations = EXCLUDED.preferred_locations,
       work_preference = EXCLUDED.work_preference,
       employment_types = EXCLUDED.employment_types,
       expected_graduation = EXCLUDED.expected_graduation,
       updated_at = NOW()
     RETURNING *`,
    [
      req.authUser!.id,
      d.targetRoles,
      d.preferredIndustries,
      d.preferredLocations,
      d.workPreference,
      d.employmentTypes,
      d.expectedGraduation || null,
    ],
  );
  res.json({ preferences: saved.rows[0] });
});

// Section 2.14 Resume Routes
studentsRouter.get('/me/resumes', async (req, res) => {
  const rows = await query(
    `SELECT id, document_type, original_filename, mime_type, file_size_bytes,
            verification_status, sha256_digest, created_at
     FROM documents
     WHERE owner_id = $1 AND document_type = 'resume'
     ORDER BY created_at DESC`,
    [req.authUser!.id],
  );
  res.json({ resumes: rows.rows });
});

studentsRouter.post('/me/resumes', documentUploadMiddleware.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      res.status(400).json({ error: 'Resume file is required' });
      return;
    }
    const result = await storeValidatedDocument({
      userId: req.authUser!.id,
      file: req.file,
      documentType: 'resume',
      resumeTextOverride: typeof req.body.resumeText === 'string' ? req.body.resumeText : undefined,
      ipAddress: req.ip,
    });
    res.status(201).json(result);
  } catch (err: unknown) {
    const status =
      typeof err === 'object' && err !== null && 'statusCode' in err
        ? Number((err as { statusCode: number }).statusCode)
        : 500;
    res.status(status).json({ error: err instanceof Error ? err.message : 'Resume upload failed' });
  }
});

studentsRouter.delete('/me/resumes/:id', async (req, res) => {
  const ok = await deleteOwnedDocument({
    documentId: String(req.params.id),
    userId: req.authUser!.id,
    ipAddress: req.ip,
  });
  if (!ok) {
    res.status(404).json({ error: 'Resume not found' });
    return;
  }
  res.json({ ok: true });
});

studentsRouter.get('/me/dashboard', async (req, res) => {
  const userId = req.authUser!.id;

  const [
    profileRes,
    skillsRes,
    pendingRes,
    jobsRes,
    docsRes,
    projectsRes,
    certsRes,
    achievementsRes,
    appsRes,
    completionPct,
  ] = await Promise.all([
    query('SELECT * FROM student_profiles WHERE user_id = $1', [userId]),
    query<{ skill_id: string; name: string; category: string; evidence_status: string }>(
      `SELECT ss.skill_id, s.name, s.category, ss.evidence_status
       FROM student_skills ss JOIN skills s ON s.id = ss.skill_id
       WHERE ss.student_id = $1 AND ss.confirmed_by_user = TRUE`,
      [userId],
    ),
    query<{ cnt: number }>(
      `SELECT count(*)::int AS cnt FROM skill_mappings
       WHERE entity_type = 'resume' AND entity_id = $1 AND review_status = 'pending_review'`,
      [userId],
    ),
    query(
      `SELECT j.id, j.title, j.opportunity_type, o.name AS company_name,
              COUNT(js.skill_id)::int AS total_req,
              COUNT(ss.skill_id)::int AS matched_req
       FROM jobs j
       JOIN organizations o ON o.id = j.organization_id
       LEFT JOIN job_skills js ON js.job_id = j.id AND js.requirement_type = 'required'
       LEFT JOIN student_skills ss ON ss.skill_id = js.skill_id AND ss.student_id = $1 AND ss.confirmed_by_user = TRUE
       WHERE j.status = 'published'
       GROUP BY j.id, o.name`,
      [userId],
    ),
    query<{ cnt: number }>('SELECT count(*)::int AS cnt FROM documents WHERE owner_id = $1', [userId]),
    query<{ cnt: number }>('SELECT count(*)::int AS cnt FROM student_projects WHERE student_id = $1', [userId]),
    query<{ cnt: number }>('SELECT count(*)::int AS cnt FROM student_certifications WHERE student_id = $1', [userId]),
    query<{ cnt: number }>('SELECT count(*)::int AS cnt FROM student_achievements WHERE student_id = $1', [userId]),
    query<{ cnt: number }>('SELECT count(*)::int AS cnt FROM applications WHERE student_id = $1', [userId]),
    computeProfileCompletion(userId),
  ]);

  const confirmedSkillIds = new Set(skillsRes.rows.map((r) => r.skill_id));
  const pendingReviewCount = pendingRes.rows[0]?.cnt ?? 0;

  const categoryCounts: Record<string, number> = {
    technical: 0,
    soft: 0,
    domain: 0,
    tool: 0,
  };
  let verifiedOrEvidencedSkills = 0;
  for (const sk of skillsRes.rows) {
    categoryCounts[sk.category] = (categoryCounts[sk.category] ?? 0) + 1;
    if (sk.evidence_status === 'verified' || sk.evidence_status === 'project_evidenced') {
      verifiedOrEvidencedSkills += 1;
    }
  }

  const requiredJobSkills = await query<{ skill_id: string }>(
    `SELECT DISTINCT js.skill_id FROM job_skills js JOIN jobs j ON j.id = js.job_id
     WHERE j.status = 'published' AND js.requirement_type = 'required'`,
  );
  const totalInDemand = requiredJobSkills.rows.length;
  const coveredCount = requiredJobSkills.rows.filter((r) => confirmedSkillIds.has(r.skill_id)).length;
  const profileSkillCoverage =
    totalInDemand > 0 ? Math.round((coveredCount / totalInDemand) * 100) : 0;
  const skillsToDevelop = Math.max(0, totalInDemand - coveredCount);

  const matchingJobsCount = jobsRes.rows.filter((j) => Number(j.matched_req) > 0).length;
  const projectsCount = projectsRes.rows[0]?.cnt ?? 0;
  const certificationsCount = certsRes.rows[0]?.cnt ?? 0;
  const achievementsCount = achievementsRes.rows[0]?.cnt ?? 0;
  const portfolioItems = (docsRes.rows[0]?.cnt ?? 0) + projectsCount + certificationsCount;

  let nextAction = {
    title: 'Explore target job skill gaps',
    description: 'Compare your confirmed O*NET skills against published industry opportunities.',
    href: '/student/skill-gap',
  };
  if (pendingReviewCount > 0) {
    nextAction = {
      title: `Review ${pendingReviewCount} extracted skill proposal(s)`,
      description: 'Confirm or correct AI-extracted skills from your resume before they are added to your profile.',
      href: '/student/skills',
    };
  } else if (!profileRes.rows[0]?.education || confirmedSkillIds.size === 0) {
    nextAction = {
      title: 'Complete your student profile & skills',
      description: 'Add your education details and confirm your O*NET skills to unlock accurate matching.',
      href: '/student/profile',
    };
  }

  res.json({
    metrics: {
      profileCompletionPct: completionPct,
      profileSkillCoverage,
      totalSkills: confirmedSkillIds.size,
      verifiedOrEvidencedSkills,
      potentialJobMatches: matchingJobsCount,
      skillsToDevelop,
      portfolioItems,
      projectsCount,
      certificationsCount,
      achievementsCount,
      applicationsCount: appsRes.rows[0]?.cnt ?? 0,
      pendingReviewCount,
    },
    skillCategories: Object.entries(categoryCounts).map(([category, count]) => ({
      category,
      count,
    })),
    nextAction,
    topOpportunities: jobsRes.rows.slice(0, 4),
  });
});
