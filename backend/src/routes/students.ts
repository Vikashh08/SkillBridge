import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db/pool.js';
import { requireActiveAccount, requireAuth, requireRole } from '../middleware/auth.js';
import { recordAuditLog } from '../services/audit.js';

export const studentsRouter = Router();

studentsRouter.use(requireAuth, requireActiveAccount, requireRole('student'));

studentsRouter.get('/me', async (req, res) => {
  const userId = req.authUser!.id;
  const profile = await query(
    `SELECT u.id, u.email, u.full_name, u.status,
            sp.education, sp.department, sp.program, sp.graduation_year,
            sp.interests, sp.career_goals, sp.headline, sp.portfolio_visibility, sp.updated_at
     FROM users u
     LEFT JOIN student_profiles sp ON sp.user_id = u.id
     WHERE u.id = $1`,
    [userId],
  );
  res.json({ profile: profile.rows[0] });
});

const patchProfileSchema = z.object({
  fullName: z.string().min(2).max(120).optional(),
  education: z.string().max(160).optional(),
  department: z.string().max(120).optional(),
  program: z.string().max(120).optional(),
  graduationYear: z.number().int().min(2000).max(2040).optional(),
  interests: z.array(z.string().max(60)).max(20).optional(),
  careerGoals: z.string().max(800).optional(),
  headline: z.string().max(180).optional(),
  portfolioVisibility: z.enum(['private', 'applied_recruiters', 'recruiters']).optional(),
});

studentsRouter.patch('/me', async (req, res) => {
  const parsed = patchProfileSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const userId = req.authUser!.id;
  const d = parsed.data;

  if (d.fullName) {
    await query('UPDATE users SET full_name = $1, updated_at = NOW() WHERE id = $2', [
      d.fullName,
      userId,
    ]);
  }

  await query(
    `INSERT INTO student_profiles (user_id, education, department, program, graduation_year, interests, career_goals, headline, portfolio_visibility)
     VALUES ($1, $2, $3, $4, $5, COALESCE($6, '{}'), $7, $8, COALESCE($9, 'applied_recruiters'))
     ON CONFLICT (user_id) DO UPDATE SET
       education = COALESCE(EXCLUDED.education, student_profiles.education),
       department = COALESCE(EXCLUDED.department, student_profiles.department),
       program = COALESCE(EXCLUDED.program, student_profiles.program),
       graduation_year = COALESCE(EXCLUDED.graduation_year, student_profiles.graduation_year),
       interests = COALESCE($6, student_profiles.interests),
       career_goals = COALESCE(EXCLUDED.career_goals, student_profiles.career_goals),
       headline = COALESCE(EXCLUDED.headline, student_profiles.headline),
       portfolio_visibility = COALESCE($9, student_profiles.portfolio_visibility),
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

  const updated = await query(
    `SELECT u.id, u.email, u.full_name, sp.*
     FROM users u LEFT JOIN student_profiles sp ON sp.user_id = u.id WHERE u.id = $1`,
    [userId],
  );
  res.json({ profile: updated.rows[0] });
});

studentsRouter.get('/me/skills', async (req, res) => {
  const userId = req.authUser!.id;
  const rows = await query(
    `SELECT ss.id, ss.skill_id, s.name AS skill_name, s.external_id, s.category,
            s.taxonomy_source, s.taxonomy_version, ss.proficiency, ss.evidence_status,
            ss.source_phrase, ss.confidence, ss.evidence_text, ss.confirmed_by_user, ss.updated_at
     FROM student_skills ss
     JOIN skills s ON s.id = ss.skill_id
     WHERE ss.student_id = $1
     ORDER BY s.name ASC`,
    [userId],
  );
  res.json({ skills: rows.rows });
});

const addSkillSchema = z.object({
  skillId: z.string().uuid(),
  proficiency: z.enum(['beginner', 'intermediate', 'advanced', 'expert']).default('intermediate'),
  evidenceStatus: z
    .enum(['self_reported', 'project_evidenced', 'verified'])
    .default('self_reported'),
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
    `INSERT INTO student_skills (student_id, skill_id, proficiency, evidence_status, source_phrase, evidence_text, confirmed_by_user, confidence)
     VALUES ($1, $2, $3, $4, $5, $6, TRUE, 1.0)
     ON CONFLICT (student_id, skill_id) DO UPDATE SET
       proficiency = EXCLUDED.proficiency,
       evidence_status = EXCLUDED.evidence_status,
       source_phrase = COALESCE(EXCLUDED.source_phrase, student_skills.source_phrase),
       evidence_text = COALESCE(EXCLUDED.evidence_text, student_skills.evidence_text),
       confirmed_by_user = TRUE,
       updated_at = NOW()
     RETURNING *`,
    [userId, d.skillId, d.proficiency, d.evidenceStatus, d.sourcePhrase ?? null, d.evidenceText ?? null],
  );

  res.status(201).json({ skill: inserted.rows[0] });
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
  proficiency: z.enum(['beginner', 'intermediate', 'advanced', 'expert']).default('intermediate'),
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

studentsRouter.get('/me/dashboard', async (req, res) => {
  const userId = req.authUser!.id;

  const [profileRes, skillsRes, pendingRes, jobsRes, docsRes, portfolioRes, appsRes] =
    await Promise.all([
      query('SELECT * FROM student_profiles WHERE user_id = $1', [userId]),
      query(
        `SELECT ss.skill_id, s.name FROM student_skills ss JOIN skills s ON s.id = ss.skill_id
         WHERE ss.student_id = $1 AND ss.confirmed_by_user = TRUE`,
        [userId],
      ),
      query(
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
      query('SELECT count(*)::int AS cnt FROM documents WHERE owner_id = $1', [userId]),
      query('SELECT projects_json FROM portfolios WHERE student_id = $1', [userId]),
      query('SELECT count(*)::int AS cnt FROM applications WHERE student_id = $1', [userId]),
    ]);

  const confirmedSkillIds = new Set(skillsRes.rows.map((r) => r.skill_id));
  const pendingReviewCount = pendingRes.rows[0]?.cnt ?? 0;

  // Real coverage calculation across all required skills in published jobs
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
  const projectsCount = Array.isArray(portfolioRes.rows[0]?.projects_json)
    ? portfolioRes.rows[0].projects_json.length
    : 0;
  const portfolioItems = (docsRes.rows[0]?.cnt ?? 0) + projectsCount;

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
      profileSkillCoverage,
      potentialJobMatches: matchingJobsCount,
      skillsToDevelop,
      portfolioItems,
      applicationsCount: appsRes.rows[0]?.cnt ?? 0,
      pendingReviewCount,
    },
    nextAction,
    topOpportunities: jobsRes.rows.slice(0, 4),
  });
});
