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
import { createNotification } from '../services/notifications.js';
import {
  computeProfileCompletion,
  detectMissingProfileInfo,
  fetchGithubRepoMetadata,
} from '../services/studentIntelligence.js';
import {
  buildProctoredQuizAttempt,
  QUIZ_COOLDOWN_MINUTES,
  QUIZ_DURATION_SECONDS,
  QUIZ_MAX_VIOLATIONS,
  QUIZ_PASS_THRESHOLD,
  type QuizBankQuestion,
} from '../services/skillQuizBank.js';

export const studentsRouter = Router();

studentsRouter.use(requireAuth, requireActiveAccount, requireRole('student'));

const DEFAULT_VISIBILITY_SETTINGS = {
  showEmail: false,
  showPhone: false,
  showCgpa: true,
  showBacklogs: false,
  showLinkedin: true,
  showGithub: true,
  showPortfolio: true,
  showDocuments: true,
};

async function getStudentProfileBundle(userId: string) {
  const [profileRes, completion, historyRes] = await Promise.all([
    query(
      `SELECT u.id, u.email, u.full_name, u.phone, u.status,
              sp.education, sp.department, sp.program, sp.graduation_year,
              sp.current_semester, sp.cgpa, sp.institution_name, sp.avatar_url,
              sp.interests, sp.career_goals, sp.headline, sp.portfolio_visibility,
              sp.visibility_settings, sp.location, sp.linkedin_url, sp.github_url, sp.portfolio_url,
              sp.updated_at
       FROM users u
       LEFT JOIN student_profiles sp ON sp.user_id = u.id
       WHERE u.id = $1`,
      [userId],
    ),
    computeProfileCompletion(userId),
    query(
      `SELECT id, changed_fields, summary, created_at
       FROM student_profile_history
       WHERE student_id = $1
       ORDER BY created_at DESC
       LIMIT 12`,
      [userId],
    ),
  ]);
  return {
    profile: profileRes.rows[0],
    profileCompletionPct: completion.percentage,
    completionChecklist: completion.checklist,
    history: historyRes.rows,
  };
}

async function notifyOrganizationFaculty(
  orgId: string | null,
  title: string,
  message: string,
  link: string,
) {
  if (!orgId) return;
  const faculty = await query<{ user_id: string }>(
    `SELECT user_id FROM user_roles
     WHERE organization_id = $1 AND role IN ('academician', 'institution') AND approval_status = 'approved'
     LIMIT 10`,
    [orgId],
  );
  for (const f of faculty.rows) {
    await createNotification({
      userId: f.user_id,
      category: 'profile',
      title,
      message,
      link,
    });
  }
}

// ---------------------------------------------------------------------------
// 1. STUDENT PROFILE
// ---------------------------------------------------------------------------
studentsRouter.get('/me', async (req, res) => {
  const bundle = await getStudentProfileBundle(req.authUser!.id);
  res.json(bundle);
});

const patchProfileSchema = z.object({
  fullName: z.string().min(2).max(120).optional(),
  phone: z.string().max(30).optional(),
  location: z.string().max(120).optional(),
  avatarUrl: z.string().max(150000).optional().or(z.literal('')),
  institutionName: z.string().max(180).optional(),
  currentSemester: z.number().int().min(1).max(12).optional().nullable(),
  cgpa: z.number().min(0).max(100).optional().nullable(),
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
  visibilitySettings: z
    .object({
      showEmail: z.boolean().optional(),
      showPhone: z.boolean().optional(),
      showCgpa: z.boolean().optional(),
      showBacklogs: z.boolean().optional(),
      showLinkedin: z.boolean().optional(),
      showGithub: z.boolean().optional(),
      showPortfolio: z.boolean().optional(),
      showDocuments: z.boolean().optional(),
    })
    .optional(),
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

  const mergedVisibilityJson = d.visibilitySettings
    ? JSON.stringify({ ...DEFAULT_VISIBILITY_SETTINGS, ...d.visibilitySettings })
    : null;

  await query(
    `INSERT INTO student_profiles (
       user_id, education, department, program, graduation_year, interests,
       career_goals, headline, portfolio_visibility, location, linkedin_url, github_url, portfolio_url,
       avatar_url, institution_name, current_semester, cgpa, visibility_settings
     )
     VALUES (
       $1, $2, $3, $4, $5, COALESCE($6::text[], '{}'::text[]),
       $7, $8, COALESCE($9, 'applied_recruiters'), $10, $11, $12, $13,
       $14, $15, $16, $17, COALESCE($18::jsonb, $19::jsonb)
     )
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
       avatar_url = CASE WHEN $14 IS NOT NULL THEN NULLIF($14, '') ELSE student_profiles.avatar_url END,
       institution_name = COALESCE(EXCLUDED.institution_name, student_profiles.institution_name),
       current_semester = COALESCE(EXCLUDED.current_semester, student_profiles.current_semester),
       cgpa = COALESCE(EXCLUDED.cgpa, student_profiles.cgpa),
       visibility_settings = COALESCE($18::jsonb, student_profiles.visibility_settings),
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
      d.avatarUrl ?? null,
      d.institutionName ?? null,
      d.currentSemester ?? null,
      d.cgpa ?? null,
      mergedVisibilityJson,
      JSON.stringify(DEFAULT_VISIBILITY_SETTINGS),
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

  const changedFields = Object.entries(d)
    .filter(([, val]) => val !== undefined)
    .map(([k]) => k);
  if (changedFields.length > 0) {
    await query(
      `INSERT INTO student_profile_history (student_id, changed_fields, summary, snapshot_json)
       VALUES ($1, $2::text[], $3, $4::jsonb)`,
      [
        userId,
        changedFields,
        `Updated ${changedFields.slice(0, 4).join(', ')}${changedFields.length > 4 ? ` (+${changedFields.length - 4} more)` : ''}`,
        JSON.stringify({ headline: d.headline, education: d.education, visibility: d.portfolioVisibility }),
      ],
    );
  }

  const bundle = await getStudentProfileBundle(userId);
  res.json(bundle);
}

studentsRouter.patch('/me', handleProfileUpdate);
studentsRouter.put('/me/profile', handleProfileUpdate);

studentsRouter.get('/me/profile-preview', async (req, res) => {
  const userId = req.authUser!.id;
  const [bundle, skillsRes, projectsRes, certsRes, achievementsRes] = await Promise.all([
    getStudentProfileBundle(userId),
    query(
      `SELECT s.name, s.external_id, ss.proficiency, ss.evidence_status
       FROM student_skills ss JOIN skills s ON s.id = ss.skill_id
       WHERE ss.student_id = $1 AND ss.confirmed_by_user = TRUE ORDER BY s.name ASC`,
      [userId],
    ),
    query(
      `SELECT title, category, description, github_url, live_url, visibility, verification_status
       FROM student_projects WHERE student_id = $1 ORDER BY created_at DESC`,
      [userId],
    ),
    query(
      `SELECT title, issuing_organization, verification_status FROM student_certifications WHERE student_id = $1 ORDER BY created_at DESC`,
      [userId],
    ),
    query(
      `SELECT title, category, organizer, endorsement_status FROM student_achievements WHERE student_id = $1 ORDER BY created_at DESC`,
      [userId],
    ),
  ]);

  const p = bundle.profile as Record<string, unknown> | undefined;
  const vis = {
    ...DEFAULT_VISIBILITY_SETTINGS,
    ...((p?.visibility_settings as Record<string, boolean>) ?? {}),
  };

  res.json({
    visibilityMode: p?.portfolio_visibility ?? 'applied_recruiters',
    visibilitySettings: vis,
    preview: {
      fullName: p?.full_name,
      headline: p?.headline,
      avatarUrl: p?.avatar_url,
      location: p?.location,
      email: vis.showEmail ? p?.email : 'Hidden by privacy settings',
      phone: vis.showPhone ? p?.phone || 'Not provided' : 'Hidden by privacy settings',
      education: p?.education,
      institutionName: p?.institution_name,
      department: p?.department,
      graduationYear: p?.graduation_year,
      cgpa: vis.showCgpa ? p?.cgpa : null,
      linkedinUrl: vis.showLinkedin ? p?.linkedin_url : null,
      githubUrl: vis.showGithub ? p?.github_url : null,
      portfolioUrl: vis.showPortfolio ? p?.portfolio_url : null,
      careerGoals: p?.career_goals,
      skills: skillsRes.rows,
      projects: projectsRes.rows.filter((pr) => pr.visibility !== 'private'),
      certifications: certsRes.rows,
      achievements: achievementsRes.rows,
    },
  });
});

// ---------------------------------------------------------------------------
// 2. ACADEMIC DETAILS MANAGEMENT
// ---------------------------------------------------------------------------
studentsRouter.get('/me/education', async (req, res) => {
  const rows = await query(
    `SELECT er.*, d.original_filename AS transcript_filename,
            COALESCE(
              json_agg(
                json_build_object('skillId', s.id, 'skillName', s.name, 'externalId', s.external_id)
              ) FILTER (WHERE s.id IS NOT NULL),
              '[]'::json
            ) AS skills
     FROM education_records er
     LEFT JOIN documents d ON d.id = er.transcript_document_id
     LEFT JOIN education_skills es ON es.education_id = er.id
     LEFT JOIN skills s ON s.id = es.skill_id
     WHERE er.student_id = $1
     GROUP BY er.id, d.original_filename
     ORDER BY er.graduation_year DESC NULLS LAST, er.created_at DESC`,
    [req.authUser!.id],
  );
  res.json({ educationRecords: rows.rows });
});

const educationSchema = z.object({
  institutionName: z.string().min(2).max(200),
  educationLevel: z.enum(['bachelors', 'masters', 'diploma', 'high_school', 'other']).default('bachelors'),
  degree: z.string().min(2).max(120),
  branch: z.string().max(120).optional(),
  startYear: z.number().int().min(1990).max(2035).optional().nullable(),
  graduationYear: z.number().int().min(1990).max(2040).optional().nullable(),
  currentSemester: z.number().int().min(1).max(12).optional().nullable(),
  cgpa: z.number().min(0).max(100).optional().nullable(),
  relevantSubjects: z.array(z.string().max(100)).max(30).default([]),
  academicProjects: z.string().max(800).optional().nullable(),
  backlogsCount: z.number().int().min(0).max(50).default(0),
  discloseBacklogs: z.boolean().default(false),
  semesterRecords: z
    .array(
      z.object({
        semester: z.number().int().min(1).max(12),
        gpa: z.number().min(0).max(100),
        credits: z.number().int().min(1).max(60).optional(),
      }),
    )
    .max(12)
    .default([]),
  transcriptDocumentId: z.string().uuid().optional().nullable(),
  skillIds: z.array(z.string().uuid()).max(20).default([]),
});

studentsRouter.post('/me/education', async (req, res) => {
  const parsed = educationSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const d = parsed.data;
  const inserted = await query<{ id: string }>(
    `INSERT INTO education_records (
       student_id, institution_name, education_level, degree, branch, start_year, graduation_year,
       current_semester, cgpa, relevant_subjects, academic_projects, backlogs_count, disclose_backlogs,
       semester_records, transcript_document_id
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::text[], $11, $12, $13, $14::jsonb, $15)
     RETURNING *`,
    [
      req.authUser!.id,
      d.institutionName,
      d.educationLevel,
      d.degree,
      d.branch ?? null,
      d.startYear ?? null,
      d.graduationYear ?? null,
      d.currentSemester ?? null,
      d.cgpa ?? null,
      d.relevantSubjects,
      d.academicProjects ?? null,
      d.backlogsCount,
      d.discloseBacklogs,
      JSON.stringify(d.semesterRecords),
      d.transcriptDocumentId ?? null,
    ],
  );
  const recordId = inserted.rows[0].id;
  for (const skillId of d.skillIds) {
    await query('INSERT INTO education_skills (education_id, skill_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [
      recordId,
      skillId,
    ]);
  }
  res.status(201).json({ educationRecord: inserted.rows[0] });
});

studentsRouter.put('/me/education/:id', async (req, res) => {
  const parsed = educationSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const d = parsed.data;
  const updated = await query<{ id: string }>(
    `UPDATE education_records
     SET institution_name = $1, education_level = $2, degree = $3, branch = $4,
         start_year = $5, graduation_year = $6, current_semester = $7, cgpa = $8,
         relevant_subjects = $9::text[], academic_projects = $10, backlogs_count = $11,
         disclose_backlogs = $12, semester_records = $13::jsonb, transcript_document_id = $14
     WHERE id = $15 AND student_id = $16
     RETURNING *`,
    [
      d.institutionName,
      d.educationLevel,
      d.degree,
      d.branch ?? null,
      d.startYear ?? null,
      d.graduationYear ?? null,
      d.currentSemester ?? null,
      d.cgpa ?? null,
      d.relevantSubjects,
      d.academicProjects ?? null,
      d.backlogsCount,
      d.discloseBacklogs,
      JSON.stringify(d.semesterRecords),
      d.transcriptDocumentId ?? null,
      req.params.id,
      req.authUser!.id,
    ],
  );
  if (!updated.rowCount) {
    res.status(404).json({ error: 'Education record not found' });
    return;
  }
  await query('DELETE FROM education_skills WHERE education_id = $1', [req.params.id]);
  for (const skillId of d.skillIds) {
    await query('INSERT INTO education_skills (education_id, skill_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [
      req.params.id,
      skillId,
    ]);
  }
  res.json({ educationRecord: updated.rows[0] });
});

studentsRouter.post('/me/education/:id/verify-request', async (req, res) => {
  const updated = await query<{ id: string; institution_name: string; degree: string }>(
    `UPDATE education_records SET verification_status = 'pending'
     WHERE id = $1 AND student_id = $2
     RETURNING id, institution_name, degree`,
    [req.params.id, req.authUser!.id],
  );
  if (!updated.rowCount) {
    res.status(404).json({ error: 'Education record not found' });
    return;
  }
  await notifyOrganizationFaculty(
    req.authUser!.organizationId,
    'Academic Record Verification Request',
    `${req.authUser!.fullName} requested verification for ${updated.rows[0].degree} at ${updated.rows[0].institution_name}.`,
    '/institution/governance',
  );
  res.json({ status: 'pending', recordId: updated.rows[0].id });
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

// ---------------------------------------------------------------------------
// 3. SKILLS MANAGEMENT + EVIDENCE + AI RELATED SUGGESTIONS
// ---------------------------------------------------------------------------
studentsRouter.get('/me/skills', async (req, res) => {
  const userId = req.authUser!.id;
  const [rows, evidenceRes, assessRes] = await Promise.all([
    query(
      `SELECT ss.id, ss.skill_id, s.name AS skill_name, s.external_id, s.category, s.skill_group,
              s.taxonomy_source, s.taxonomy_version, ss.proficiency, ss.experience_months,
              ss.evidence_status, ss.source_phrase, ss.confidence, ss.evidence_text,
              ss.confirmed_by_user, ss.created_at, ss.updated_at
       FROM student_skills ss
       JOIN skills s ON s.id = ss.skill_id
       WHERE ss.student_id = $1
       ORDER BY ss.updated_at DESC, s.name ASC`,
      [userId],
    ),
    query(
      `SELECT id, skill_id, evidence_type, reference_id, reference_title, reference_url, verified_status, created_at
       FROM skill_evidence WHERE student_id = $1 ORDER BY created_at DESC`,
      [userId],
    ),
    query(
      `SELECT id, skill_id, assessment_title, score, max_score, passed, evaluator_type, verified_at, created_at
       FROM skill_assessments WHERE student_id = $1 ORDER BY created_at DESC`,
      [userId],
    ),
  ]);

  const evidenceBySkill = new Map<string, unknown[]>();
  for (const ev of evidenceRes.rows) {
    const list = evidenceBySkill.get(ev.skill_id as string) ?? [];
    list.push(ev);
    evidenceBySkill.set(ev.skill_id as string, list);
  }
  const assessBySkill = new Map<string, unknown[]>();
  for (const a of assessRes.rows) {
    const list = assessBySkill.get(a.skill_id as string) ?? [];
    list.push(a);
    assessBySkill.set(a.skill_id as string, list);
  }

  res.json({
    skills: rows.rows.map((r) => ({
      ...r,
      evidenceItems: evidenceBySkill.get(r.skill_id as string) ?? [],
      assessments: assessBySkill.get(r.skill_id as string) ?? [],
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
  projectId: z.string().uuid().optional().nullable(),
});

studentsRouter.post('/me/skills', async (req, res) => {
  const parsed = addSkillSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const userId = req.authUser!.id;
  const d = parsed.data;

  const effectiveStatus = d.projectId && d.evidenceStatus === 'self_reported' ? 'project_evidenced' : d.evidenceStatus;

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
      effectiveStatus,
      d.sourcePhrase ?? null,
      d.evidenceText ?? null,
    ],
  );

  if (d.projectId) {
    const proj = await query<{ id: string; title: string; github_url: string | null; live_url: string | null }>(
      'SELECT id, title, github_url, live_url FROM student_projects WHERE id = $1 AND student_id = $2',
      [d.projectId, userId],
    );
    if (proj.rowCount) {
      await query('INSERT INTO project_skills (project_id, skill_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [
        proj.rows[0].id,
        d.skillId,
      ]);
      await query(
        `INSERT INTO skill_evidence (student_id, skill_id, evidence_type, reference_id, reference_title, reference_url, verified_status)
         VALUES ($1, $2, 'project', $3, $4, $5, 'evidence_attached')`,
        [userId, d.skillId, proj.rows[0].id, proj.rows[0].title, proj.rows[0].github_url || proj.rows[0].live_url || null],
      );
    }
  }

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

const patchSkillSchema = z.object({
  proficiency: z.enum(['beginner', 'elementary', 'intermediate', 'advanced', 'expert']).optional(),
  experienceMonths: z.number().int().min(0).max(600).optional(),
  evidenceText: z.string().max(400).optional().nullable(),
});

studentsRouter.patch('/me/skills/:id', async (req, res) => {
  const parsed = patchSkillSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const d = parsed.data;
  const updated = await query(
    `UPDATE student_skills
     SET proficiency = COALESCE($1, proficiency),
         experience_months = COALESCE($2, experience_months),
         evidence_text = COALESCE($3, evidence_text),
         updated_at = NOW()
     WHERE id = $4 AND student_id = $5
     RETURNING *`,
    [d.proficiency ?? null, d.experienceMonths ?? null, d.evidenceText ?? null, req.params.id, req.authUser!.id],
  );
  if (!updated.rowCount) {
    res.status(404).json({ error: 'Skill entry not found' });
    return;
  }
  res.json({ skill: updated.rows[0] });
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
            s.name AS skill_name, s.category, s.external_id, sm.confidence, sm.review_status, sm.model_version, sm.created_at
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

// ---------------------------------------------------------------------------
// 4. RESUME MANAGEMENT (WITH VERSIONS & PARSED PREVIEW)
// ---------------------------------------------------------------------------
studentsRouter.get('/me/resumes', async (req, res) => {
  const rows = await query(
    `SELECT id, document_type, original_filename, mime_type, file_size_bytes,
            verification_status, sha256_digest, version_label, target_role, is_primary,
            extracted_text, parsed_sections, created_at
     FROM documents
     WHERE owner_id = $1 AND document_type = 'resume'
     ORDER BY is_primary DESC, created_at DESC`,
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
      versionLabel: typeof req.body.versionLabel === 'string' ? req.body.versionLabel : undefined,
      targetRole: typeof req.body.targetRole === 'string' ? req.body.targetRole : undefined,
      isPrimary: req.body.isPrimary === 'true' || req.body.isPrimary === true,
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

const patchResumeSchema = z.object({
  versionLabel: z.string().max(80).optional().nullable(),
  targetRole: z.string().max(120).optional().nullable(),
  isPrimary: z.boolean().optional(),
});

studentsRouter.patch('/me/resumes/:id', async (req, res) => {
  const parsed = patchResumeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const userId = req.authUser!.id;
  if (parsed.data.isPrimary) {
    await query(
      `UPDATE documents SET is_primary = FALSE WHERE owner_id = $1 AND document_type = 'resume'`,
      [userId],
    );
  }
  const updated = await query(
    `UPDATE documents
     SET version_label = COALESCE($1, version_label),
         target_role = COALESCE($2, target_role),
         is_primary = COALESCE($3, is_primary)
     WHERE id = $4 AND owner_id = $5 AND document_type = 'resume'
     RETURNING id, original_filename, version_label, target_role, is_primary, created_at`,
    [
      parsed.data.versionLabel ?? null,
      parsed.data.targetRole ?? null,
      parsed.data.isPrimary ?? null,
      req.params.id,
      userId,
    ],
  );
  if (!updated.rowCount) {
    res.status(404).json({ error: 'Resume not found' });
    return;
  }
  res.json({ resume: updated.rows[0] });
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

// ---------------------------------------------------------------------------
// 5. PROJECT PORTFOLIO + GITHUB IMPORT + AI DESCRIPTION
// ---------------------------------------------------------------------------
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
  screenshots: z.array(z.string().max(500)).max(6).default([]),
  customTags: z.array(z.string().max(40)).max(15).default([]),
  githubStars: z.number().int().min(0).optional().nullable(),
  startDate: z.string().optional().nullable(),
  endDate: z.string().optional().nullable(),
  teamMembers: z.string().max(300).optional(),
  individualContribution: z.string().max(500).optional(),
  outcome: z.string().max(400).optional(),
  visibility: z.enum(['private', 'applied_recruiters', 'recruiters']).default('recruiters'),
  skillIds: z.array(z.string().uuid()).default([]),
});

async function syncProjectSkills(
  userId: string,
  projectId: string,
  projectTitle: string,
  linkUrl: string | null,
  skillIds: string[],
) {
  await query('DELETE FROM project_skills WHERE project_id = $1', [projectId]);
  await query("DELETE FROM skill_evidence WHERE reference_id = $1 AND student_id = $2 AND evidence_type = 'project'", [
    projectId,
    userId,
  ]);

  for (const skillId of skillIds) {
    await query('INSERT INTO project_skills (project_id, skill_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [
      projectId,
      skillId,
    ]);
    await query(
      `INSERT INTO skill_evidence (student_id, skill_id, evidence_type, reference_id, reference_title, reference_url, verified_status)
       VALUES ($1, $2, 'project', $3, $4, $5, 'evidence_attached')`,
      [userId, skillId, projectId, projectTitle, linkUrl],
    );
    await query(
      `UPDATE student_skills SET evidence_status = 'project_evidenced', updated_at = NOW()
       WHERE student_id = $1 AND skill_id = $2 AND evidence_status = 'self_reported'`,
      [userId, skillId],
    );
  }
}

studentsRouter.post('/me/projects', async (req, res) => {
  const parsed = projectSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const userId = req.authUser!.id;
  const d = parsed.data;

  const created = await query<{ id: string }>(
    `INSERT INTO student_projects (
       student_id, title, category, description, github_url, live_url,
       screenshots, custom_tags, github_stars, start_date, end_date,
       team_members, individual_contribution, outcome, visibility
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7::text[], $8::text[], $9, $10, $11, $12, $13, $14, $15)
     RETURNING *`,
    [
      userId,
      d.title,
      d.category,
      d.description,
      d.githubUrl || null,
      d.liveUrl || null,
      d.screenshots,
      d.customTags,
      d.githubStars ?? null,
      d.startDate || null,
      d.endDate || null,
      d.teamMembers ?? null,
      d.individualContribution ?? null,
      d.outcome ?? null,
      d.visibility,
    ],
  );
  const projectId = created.rows[0].id;
  await syncProjectSkills(userId, projectId, d.title, d.githubUrl || d.liveUrl || null, d.skillIds);
  res.status(201).json({ project: created.rows[0] });
});

studentsRouter.put('/me/projects/:id', async (req, res) => {
  const parsed = projectSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const userId = req.authUser!.id;
  const d = parsed.data;
  const updated = await query<{ id: string }>(
    `UPDATE student_projects
     SET title = $1, category = $2, description = $3, github_url = $4, live_url = $5,
         screenshots = $6::text[], custom_tags = $7::text[], github_stars = $8,
         start_date = $9, end_date = $10, team_members = $11, individual_contribution = $12,
         outcome = $13, visibility = $14
     WHERE id = $15 AND student_id = $16
     RETURNING *`,
    [
      d.title,
      d.category,
      d.description,
      d.githubUrl || null,
      d.liveUrl || null,
      d.screenshots,
      d.customTags,
      d.githubStars ?? null,
      d.startDate || null,
      d.endDate || null,
      d.teamMembers ?? null,
      d.individualContribution ?? null,
      d.outcome ?? null,
      d.visibility,
      req.params.id,
      userId,
    ],
  );
  if (!updated.rowCount) {
    res.status(404).json({ error: 'Project not found' });
    return;
  }
  await syncProjectSkills(userId, String(req.params.id), d.title, d.githubUrl || d.liveUrl || null, d.skillIds);
  res.json({ project: updated.rows[0] });
});

studentsRouter.post('/me/projects/:id/request-verification', async (req, res) => {
  const updated = await query<{ id: string; title: string }>(
    `UPDATE student_projects SET verification_status = 'pending_verification'
     WHERE id = $1 AND student_id = $2
     RETURNING id, title`,
    [req.params.id, req.authUser!.id],
  );
  if (!updated.rowCount) {
    res.status(404).json({ error: 'Project not found' });
    return;
  }
  await notifyOrganizationFaculty(
    req.authUser!.organizationId,
    'Project Verification Request',
    `${req.authUser!.fullName} requested faculty verification for project "${updated.rows[0].title}".`,
    '/institution/governance',
  );
  res.json({ status: 'pending_verification', projectId: updated.rows[0].id });
});

studentsRouter.post('/me/projects/github-import', async (req, res) => {
  const repoUrlOrSlug = typeof req.body?.repoUrl === 'string' ? req.body.repoUrl.trim() : '';
  if (!repoUrlOrSlug) {
    res.status(400).json({ error: 'repoUrl is required' });
    return;
  }
  const tax = await query<{ id: string; name: string; external_id: string; aliases: string[] }>(
    'SELECT id, name, external_id, aliases FROM skills',
  );
  const metadata = await fetchGithubRepoMetadata(repoUrlOrSlug, tax.rows);
  res.json({ repository: metadata });
});

studentsRouter.post('/me/projects/ai-description', async (req, res) => {
  const title = typeof req.body?.title === 'string' ? req.body.title.trim() : 'Capstone Project';
  const category = typeof req.body?.category === 'string' ? req.body.category.trim() : 'Software Engineering';
  const tech = Array.isArray(req.body?.technologies) ? req.body.technologies.filter(Boolean) : [];
  const techText = tech.length > 0 ? tech.join(', ') : 'modern full-stack technologies';

  res.json({
    suggestedDescription: `Designed and engineered ${title} (${category}) leveraging ${techText} to deliver a scalable, user-centric solution with structured data validation and clean APIs.`,
    suggestedContribution: `Architected core backend services and responsive frontend components using ${techText}, implemented automated checks, and optimized query workflows.`,
    suggestedOutcome: `Delivered an end-to-end working prototype validated with sample workloads and reproducible documentation.`,
  });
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

// ---------------------------------------------------------------------------
// 6. CERTIFICATIONS (WITH DUPLICATE CHECK & EXPIRATION SUPPORT)
// ---------------------------------------------------------------------------
studentsRouter.get('/me/certifications', async (req, res) => {
  const rows = await query(
    `SELECT sc.*, s.name AS linked_skill_name, d.original_filename AS document_filename
     FROM student_certifications sc
     LEFT JOIN skills s ON s.id = sc.linked_skill_id
     LEFT JOIN documents d ON d.id = sc.document_id
     WHERE sc.student_id = $1
     ORDER BY sc.issue_date DESC NULLS LAST, sc.created_at DESC`,
    [req.authUser!.id],
  );
  res.json({ certifications: rows.rows });
});

const certSchema = z.object({
  title: z.string().min(2).max(200),
  issuingOrganization: z.string().min(2).max(160),
  issueDate: z.string().optional().nullable(),
  expiryDate: z.string().optional().nullable(),
  credentialId: z.string().max(120).optional().nullable(),
  credentialUrl: z.string().url().optional().or(z.literal('')).nullable(),
  documentId: z.string().uuid().optional().nullable(),
  skillId: z.string().uuid().optional().nullable(),
  allowDuplicate: z.boolean().optional(),
});

studentsRouter.post('/me/certifications', async (req, res) => {
  const parsed = certSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const userId = req.authUser!.id;
  const d = parsed.data;

  if (!d.allowDuplicate) {
    const dupCheck = await query(
      `SELECT id, title FROM student_certifications
       WHERE student_id = $1
         AND (LOWER(title) = LOWER($2) OR ($3::text IS NOT NULL AND $3 <> '' AND credential_id = $3))
       LIMIT 1`,
      [userId, d.title.trim(), d.credentialId?.trim() ?? null],
    );
    if (dupCheck.rowCount) {
      res.status(409).json({
        error: `Possible duplicate certificate detected: "${dupCheck.rows[0].title}". Confirm to add anyway.`,
        code: 'DUPLICATE_CERT',
      });
      return;
    }
  }

  const created = await query<{ id: string }>(
    `INSERT INTO student_certifications (
       student_id, title, issuing_organization, issue_date, expiry_date,
       credential_id, credential_url, document_id, linked_skill_id
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`,
    [
      userId,
      d.title,
      d.issuingOrganization,
      d.issueDate || null,
      d.expiryDate || null,
      d.credentialId || null,
      d.credentialUrl || null,
      d.documentId || null,
      d.skillId || null,
    ],
  );
  if (d.skillId) {
    await query(
      `INSERT INTO skill_evidence (student_id, skill_id, evidence_type, reference_id, reference_title, reference_url, verified_status)
       VALUES ($1, $2, 'certificate', $3, $4, $5, 'evidence_attached')`,
      [userId, d.skillId, created.rows[0].id, d.title, d.credentialUrl || null],
    );
    await query(
      `UPDATE student_skills SET evidence_status = 'project_evidenced', updated_at = NOW()
       WHERE student_id = $1 AND skill_id = $2 AND evidence_status = 'self_reported'`,
      [userId, d.skillId],
    );
  }
  res.status(201).json({ certification: created.rows[0] });
});

studentsRouter.put('/me/certifications/:id', async (req, res) => {
  const parsed = certSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const d = parsed.data;
  const updated = await query(
    `UPDATE student_certifications
     SET title = $1, issuing_organization = $2, issue_date = $3, expiry_date = $4,
         credential_id = $5, credential_url = $6, document_id = COALESCE($7, document_id),
         linked_skill_id = $8
     WHERE id = $9 AND student_id = $10
     RETURNING *`,
    [
      d.title,
      d.issuingOrganization,
      d.issueDate || null,
      d.expiryDate || null,
      d.credentialId || null,
      d.credentialUrl || null,
      d.documentId || null,
      d.skillId || null,
      req.params.id,
      req.authUser!.id,
    ],
  );
  if (!updated.rowCount) {
    res.status(404).json({ error: 'Certification not found' });
    return;
  }
  res.json({ certification: updated.rows[0] });
});

studentsRouter.post('/me/certifications/:id/verify-link', async (req, res) => {
  const certRes = await query<{ id: string; credential_url: string | null; title: string }>(
    'SELECT id, credential_url, title FROM student_certifications WHERE id = $1 AND student_id = $2',
    [req.params.id, req.authUser!.id],
  );
  if (!certRes.rowCount) {
    res.status(404).json({ error: 'Certification not found' });
    return;
  }
  const url = certRes.rows[0].credential_url;
  if (!url) {
    res.status(400).json({ error: 'No credential verification URL attached to this certificate.' });
    return;
  }
  const hasHttps = /^https:\/\//i.test(url);
  await query(
    `UPDATE student_certifications SET verification_status = $1 WHERE id = $2`,
    [hasHttps ? 'verified' : 'pending', certRes.rows[0].id],
  );
  res.json({
    id: certRes.rows[0].id,
    verificationStatus: hasHttps ? 'verified' : 'pending',
    message: hasHttps
      ? 'Issuer HTTPS verification link validated and recorded.'
      : 'Verification URL recorded (HTTPS required for automated verification badge).',
  });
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
  await query("DELETE FROM skill_evidence WHERE reference_id = $1 AND student_id = $2 AND evidence_type = 'certificate'", [
    req.params.id,
    req.authUser!.id,
  ]);
  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// 7. ACHIEVEMENTS (WITH SPORTS, ENDORSEMENT, & SKILL LINKING)
// ---------------------------------------------------------------------------
studentsRouter.get('/me/achievements', async (req, res) => {
  const rows = await query(
    `SELECT sa.*, s.name AS linked_skill_name
     FROM student_achievements sa
     LEFT JOIN skills s ON s.id = sa.linked_skill_id
     WHERE sa.student_id = $1
     ORDER BY sa.achieved_date DESC NULLS LAST, sa.created_at DESC`,
    [req.authUser!.id],
  );
  res.json({ achievements: rows.rows });
});

const achievementSchema = z.object({
  title: z.string().min(2).max(200),
  category: z
    .enum(['competition', 'hackathon', 'publication', 'award', 'sports', 'leadership', 'workshop', 'volunteering'])
    .default('competition'),
  organizer: z.string().max(160).optional().nullable(),
  achievedDate: z.string().optional().nullable(),
  description: z.string().max(600).optional().nullable(),
  skillId: z.string().uuid().optional().nullable(),
});

studentsRouter.post('/me/achievements', async (req, res) => {
  const parsed = achievementSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const userId = req.authUser!.id;
  const d = parsed.data;
  const created = await query<{ id: string }>(
    `INSERT INTO student_achievements (student_id, title, category, organizer, achieved_date, description, linked_skill_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
    [userId, d.title, d.category, d.organizer ?? null, d.achievedDate || null, d.description ?? null, d.skillId ?? null],
  );
  if (d.skillId) {
    await query(
      `INSERT INTO skill_evidence (student_id, skill_id, evidence_type, reference_id, reference_title, verified_status)
       VALUES ($1, $2, 'achievement', $3, $4, 'evidence_attached')`,
      [userId, d.skillId, created.rows[0].id, `${d.title} (${d.category})`],
    );
  }
  res.status(201).json({ achievement: created.rows[0] });
});

studentsRouter.put('/me/achievements/:id', async (req, res) => {
  const parsed = achievementSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const d = parsed.data;
  const updated = await query(
    `UPDATE student_achievements
     SET title = $1, category = $2, organizer = $3, achieved_date = $4, description = $5, linked_skill_id = $6
     WHERE id = $7 AND student_id = $8
     RETURNING *`,
    [
      d.title,
      d.category,
      d.organizer ?? null,
      d.achievedDate || null,
      d.description ?? null,
      d.skillId ?? null,
      req.params.id,
      req.authUser!.id,
    ],
  );
  if (!updated.rowCount) {
    res.status(404).json({ error: 'Achievement not found' });
    return;
  }
  res.json({ achievement: updated.rows[0] });
});

studentsRouter.post('/me/achievements/:id/request-endorsement', async (req, res) => {
  const updated = await query<{ id: string; title: string }>(
    `UPDATE student_achievements SET endorsement_status = 'pending_endorsement'
     WHERE id = $1 AND student_id = $2
     RETURNING id, title`,
    [req.params.id, req.authUser!.id],
  );
  if (!updated.rowCount) {
    res.status(404).json({ error: 'Achievement not found' });
    return;
  }
  await notifyOrganizationFaculty(
    req.authUser!.organizationId,
    'Achievement Endorsement Request',
    `${req.authUser!.fullName} requested faculty endorsement for "${updated.rows[0].title}".`,
    '/institution/governance',
  );
  res.json({ endorsementStatus: 'pending_endorsement', achievementId: updated.rows[0].id });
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
  await query("DELETE FROM skill_evidence WHERE reference_id = $1 AND student_id = $2 AND evidence_type = 'achievement'", [
    req.params.id,
    req.authUser!.id,
  ]);
  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// 8. CAREER PREFERENCES & O*NET OCCUPATION EXPLORER
// ---------------------------------------------------------------------------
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
      target_skills: [],
      target_occupation_ids: [],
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
  targetSkills: z.array(z.string().max(100)).max(25).default([]),
  targetOccupationIds: z.array(z.string().uuid()).max(5).default([]),
});

studentsRouter.put('/me/career-preferences', async (req, res) => {
  const parsed = careerPrefSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const d = parsed.data;
  const saved = await query(
    `INSERT INTO career_preferences (
       student_id, target_roles, preferred_industries, preferred_locations,
       work_preference, employment_types, expected_graduation, target_skills, target_occupation_ids, updated_at
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::uuid[], NOW())
     ON CONFLICT (student_id) DO UPDATE SET
       target_roles = EXCLUDED.target_roles,
       preferred_industries = EXCLUDED.preferred_industries,
       preferred_locations = EXCLUDED.preferred_locations,
       work_preference = EXCLUDED.work_preference,
       employment_types = EXCLUDED.employment_types,
       expected_graduation = EXCLUDED.expected_graduation,
       target_skills = EXCLUDED.target_skills,
       target_occupation_ids = EXCLUDED.target_occupation_ids,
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
      d.targetSkills,
      d.targetOccupationIds,
    ],
  );
  res.json({ preferences: saved.rows[0] });
});

studentsRouter.get('/me/career-explorer', async (req, res) => {
  const userId = req.authUser!.id;
  const [skillsRes, occRes, prefRes] = await Promise.all([
    query<{ skill_id: string }>('SELECT skill_id FROM student_skills WHERE student_id = $1 AND confirmed_by_user = TRUE', [
      userId,
    ]),
    query<{
      id: string;
      soc_code: string;
      title: string;
      description: string;
      job_zone: number;
      skills: Array<{ skillId: string; name: string; externalId: string; category: string; importance: number }>;
    }>(
      `SELECT o.id, o.soc_code, o.title, o.description, o.job_zone,
              COALESCE(
                json_agg(
                  json_build_object(
                    'skillId', s.id,
                    'name', s.name,
                    'externalId', s.external_id,
                    'category', s.category,
                    'importance', os.importance
                  )
                ) FILTER (WHERE s.id IS NOT NULL),
                '[]'::json
              ) AS skills
       FROM onet_occupations o
       LEFT JOIN onet_occupation_skills os ON os.occupation_id = o.id
       LEFT JOIN skills s ON s.id = os.skill_id
       GROUP BY o.id
       ORDER BY o.title ASC`,
    ),
    query<{ target_roles: string[] }>('SELECT target_roles FROM career_preferences WHERE student_id = $1', [userId]),
  ]);

  const studentSkillSet = new Set(skillsRes.rows.map((s) => s.skill_id));
  const targetRolesLower = (prefRes.rows[0]?.target_roles ?? []).map((r) => r.toLowerCase());

  const recommendations = occRes.rows
    .map((occ) => {
      const matched = occ.skills.filter((s) => studentSkillSet.has(s.skillId));
      const missing = occ.skills.filter((s) => !studentSkillSet.has(s.skillId));
      const baseReadiness = occ.skills.length > 0 ? Math.round((matched.length / occ.skills.length) * 100) : 0;
      const roleMatchBoost = targetRolesLower.some(
        (r) => occ.title.toLowerCase().includes(r) || r.includes(occ.title.toLowerCase().split(' ')[0]),
      )
        ? 15
        : 0;
      return {
        id: occ.id,
        socCode: occ.soc_code,
        title: occ.title,
        description: occ.description,
        jobZone: occ.job_zone,
        readinessPct: baseReadiness,
        rankScore: baseReadiness + roleMatchBoost,
        matchedSkills: matched,
        missingSkills: missing,
      };
    })
    .sort((a, b) => b.rankScore - a.rankScore);

  res.json({ recommendations });
});

// ---------------------------------------------------------------------------
// 9. SKILL VERIFICATION, EVIDENCE GRAPH & IN-PLATFORM ASSESSMENTS
// ---------------------------------------------------------------------------
studentsRouter.get('/me/verification', async (req, res) => {
  const userId = req.authUser!.id;
  const [skillsRes, evidenceRes, assessRes, projRes, certRes] = await Promise.all([
    query<{
      id: string;
      skill_id: string;
      skill_name: string;
      external_id: string;
      category: string;
      skill_group: string;
      proficiency: string;
      evidence_status: string;
      source_phrase: string | null;
    }>(
      `SELECT ss.id, ss.skill_id, s.name AS skill_name, s.external_id, s.category, s.skill_group,
              ss.proficiency, ss.evidence_status, ss.source_phrase
       FROM student_skills ss JOIN skills s ON s.id = ss.skill_id
       WHERE ss.student_id = $1 AND ss.confirmed_by_user = TRUE ORDER BY s.name ASC`,
      [userId],
    ),
    query<{
      id: string;
      skill_id: string;
      evidence_type: string;
      reference_title: string;
      reference_url: string | null;
      verified_status: string;
      created_at: string;
    }>('SELECT * FROM skill_evidence WHERE student_id = $1 ORDER BY created_at DESC', [userId]),
    query<{
      id: string;
      skill_id: string;
      assessment_title: string;
      score: number;
      max_score: number;
      passed: boolean;
      evaluator_type: string;
      integrity_status: string | null;
      violation_count: number | null;
      duration_seconds: number | null;
      verified_at: string | null;
      created_at: string;
    }>('SELECT * FROM skill_assessments WHERE student_id = $1 ORDER BY created_at DESC', [userId]),
    query<{ id: string; title: string }>('SELECT id, title FROM student_projects WHERE student_id = $1', [userId]),
    query<{ id: string; title: string }>('SELECT id, title FROM student_certifications WHERE student_id = $1', [userId]),
  ]);

  const cooldownCutoffMs = Date.now() - QUIZ_COOLDOWN_MINUTES * 60 * 1000;
  const items = skillsRes.rows.map((sk) => {
    const ev = evidenceRes.rows.filter((e) => e.skill_id === sk.skill_id);
    const asmt = assessRes.rows.filter((a) => a.skill_id === sk.skill_id);

    let verificationTier: 'not_verified' | 'evidence_attached' | 'pending_endorsement' | 'endorsed' | 'assessed' =
      'not_verified';
    if (asmt.some((a) => a.passed) || sk.evidence_status === 'verified') {
      verificationTier = 'assessed';
    } else if (ev.some((e) => e.verified_status === 'endorsed')) {
      verificationTier = 'endorsed';
    } else if (ev.some((e) => e.verified_status === 'pending_endorsement')) {
      verificationTier = 'pending_endorsement';
    } else if (ev.length > 0 || sk.evidence_status === 'project_evidenced') {
      verificationTier = 'evidence_attached';
    }

    const latestAttempt = asmt[0];
    let cooldownUntil: string | null = null;
    if (latestAttempt && !latestAttempt.passed) {
      const createdMs = new Date(latestAttempt.created_at).getTime();
      if (createdMs > cooldownCutoffMs) {
        cooldownUntil = new Date(createdMs + QUIZ_COOLDOWN_MINUTES * 60 * 1000).toISOString();
      }
    }

    return {
      ...sk,
      verificationTier,
      cooldownUntil,
      evidenceItems: ev,
      assessments: asmt,
    };
  });

  res.json({
    skills: items,
    availableProjects: projRes.rows,
    availableCertificates: certRes.rows,
    summary: {
      total: items.length,
      assessed: items.filter((i) => i.verificationTier === 'assessed').length,
      endorsed: items.filter((i) => i.verificationTier === 'endorsed').length,
      evidenceAttached: items.filter((i) => i.verificationTier === 'evidence_attached').length,
      notVerified: items.filter((i) => i.verificationTier === 'not_verified').length,
    },
  });
});

const linkEvidenceSchema = z.object({
  skillId: z.string().uuid(),
  evidenceType: z.enum(['project', 'certificate']),
  referenceId: z.string().uuid(),
});

studentsRouter.post('/me/verification/link-evidence', async (req, res) => {
  const parsed = linkEvidenceSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const userId = req.authUser!.id;
  const { skillId, evidenceType, referenceId } = parsed.data;

  let refTitle = '';
  let refUrl: string | null = null;
  if (evidenceType === 'project') {
    const p = await query<{ title: string; github_url: string | null; live_url: string | null }>(
      'SELECT title, github_url, live_url FROM student_projects WHERE id = $1 AND student_id = $2',
      [referenceId, userId],
    );
    if (!p.rowCount) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }
    refTitle = p.rows[0].title;
    refUrl = p.rows[0].github_url || p.rows[0].live_url || null;
    await query('INSERT INTO project_skills (project_id, skill_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [
      referenceId,
      skillId,
    ]);
  } else {
    const c = await query<{ title: string; credential_url: string | null }>(
      'SELECT title, credential_url FROM student_certifications WHERE id = $1 AND student_id = $2',
      [referenceId, userId],
    );
    if (!c.rowCount) {
      res.status(404).json({ error: 'Certificate not found' });
      return;
    }
    refTitle = c.rows[0].title;
    refUrl = c.rows[0].credential_url || null;
  }

  const inserted = await query(
    `INSERT INTO skill_evidence (student_id, skill_id, evidence_type, reference_id, reference_title, reference_url, verified_status)
     VALUES ($1, $2, $3, $4, $5, $6, 'evidence_attached') RETURNING *`,
    [userId, skillId, evidenceType, referenceId, refTitle, refUrl],
  );
  await query(
    `UPDATE student_skills SET evidence_status = 'project_evidenced', updated_at = NOW()
     WHERE student_id = $1 AND skill_id = $2 AND evidence_status = 'self_reported'`,
    [userId, skillId],
  );
  res.status(201).json({ evidence: inserted.rows[0] });
});

studentsRouter.post('/me/verification/request-endorsement', async (req, res) => {
  const skillId = typeof req.body?.skillId === 'string' ? req.body.skillId : '';
  if (!skillId) {
    res.status(400).json({ error: 'skillId is required' });
    return;
  }
  const userId = req.authUser!.id;
  const sk = await query<{ name: string }>('SELECT name FROM skills WHERE id = $1', [skillId]);
  if (!sk.rowCount) {
    res.status(404).json({ error: 'Skill not found' });
    return;
  }

  await query(
    `INSERT INTO skill_evidence (student_id, skill_id, evidence_type, reference_title, verified_status)
     VALUES ($1, $2, 'endorsement', $3, 'pending_endorsement')`,
    [userId, skillId, `Faculty endorsement request for ${sk.rows[0].name}`],
  );
  await notifyOrganizationFaculty(
    req.authUser!.organizationId,
    'Faculty Skill Endorsement Request',
    `${req.authUser!.fullName} requested faculty endorsement for ${sk.rows[0].name}.`,
    '/institution/governance',
  );
  res.status(201).json({ status: 'pending_endorsement' });
});

async function getAssessmentCooldown(studentId: string, skillId: string): Promise<string | null> {
  const latest = await query<{ passed: boolean; created_at: string }>(
    `SELECT passed, created_at FROM skill_assessments
     WHERE student_id = $1 AND skill_id = $2
     ORDER BY created_at DESC LIMIT 1`,
    [studentId, skillId],
  );
  const row = latest.rows[0];
  if (!row || row.passed) return null;
  const elapsedMs = Date.now() - new Date(row.created_at).getTime();
  const windowMs = QUIZ_COOLDOWN_MINUTES * 60 * 1000;
  if (elapsedMs < windowMs) {
    return new Date(new Date(row.created_at).getTime() + windowMs).toISOString();
  }
  return null;
}

function sanitizeQuestionsForClient(questions: QuizBankQuestion[]) {
  return questions.map((q) => ({
    id: q.id,
    topic: q.topic,
    prompt: q.prompt,
    options: q.options,
  }));
}

studentsRouter.get('/me/assessments/:skillId', async (req, res) => {
  const userId = req.authUser!.id;
  const sk = await query<{
    id: string;
    name: string;
    category: string;
    skill_group: string;
    description: string;
  }>('SELECT id, name, category, skill_group, description FROM skills WHERE id = $1', [
    req.params.skillId,
  ]);
  if (!sk.rowCount) {
    res.status(404).json({ error: 'Skill not found' });
    return;
  }

  const cooldownUntil = await getAssessmentCooldown(userId, req.params.skillId);
  if (cooldownUntil) {
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((new Date(cooldownUntil).getTime() - Date.now()) / 1000),
    );
    res.status(429).json({
      error: `Cooldown active after previous incomplete/failed attempt. Please wait ${Math.ceil(retryAfterSeconds / 60)} min before retrying.`,
      cooldownUntil,
      retryAfterSeconds,
    });
    return;
  }

  // Expire any stale in-progress sessions older than expires_at
  await query(
    `UPDATE skill_assessment_sessions
     SET status = 'expired'
     WHERE student_id = $1 AND skill_id = $2 AND status = 'in_progress' AND expires_at <= NOW()`,
    [userId, req.params.skillId],
  );

  // Reuse active unexpired session so closing/reopening doesn't cherry-pick easier questions
  const existing = await query<{
    id: string;
    question_payload: QuizBankQuestion[];
    started_at: string;
    expires_at: string;
    tab_switch_count: number;
  }>(
    `SELECT id, question_payload, started_at, expires_at, tab_switch_count
     FROM skill_assessment_sessions
     WHERE student_id = $1 AND skill_id = $2 AND status = 'in_progress' AND expires_at > NOW()
     ORDER BY started_at DESC LIMIT 1`,
    [userId, req.params.skillId],
  );

  if (existing.rowCount) {
    const sess = existing.rows[0];
    res.json({
      sessionId: sess.id,
      startedAt: sess.started_at,
      expiresAt: sess.expires_at,
      durationSeconds: QUIZ_DURATION_SECONDS,
      passThreshold: QUIZ_PASS_THRESHOLD,
      maxViolations: QUIZ_MAX_VIOLATIONS,
      violationCount: sess.tab_switch_count,
      skill: sk.rows[0],
      questions: sanitizeQuestionsForClient(sess.question_payload),
    });
    return;
  }

  const fullQuestions = buildProctoredQuizAttempt(sk.rows[0]);
  const created = await query<{
    id: string;
    started_at: string;
    expires_at: string;
    tab_switch_count: number;
  }>(
    `INSERT INTO skill_assessment_sessions (student_id, skill_id, question_payload, expires_at)
     VALUES ($1, $2, $3::jsonb, NOW() + ($4 || ' seconds')::interval)
     RETURNING id, started_at, expires_at, tab_switch_count`,
    [userId, req.params.skillId, JSON.stringify(fullQuestions), String(QUIZ_DURATION_SECONDS)],
  );

  res.json({
    sessionId: created.rows[0].id,
    startedAt: created.rows[0].started_at,
    expiresAt: created.rows[0].expires_at,
    durationSeconds: QUIZ_DURATION_SECONDS,
    passThreshold: QUIZ_PASS_THRESHOLD,
    maxViolations: QUIZ_MAX_VIOLATIONS,
    violationCount: created.rows[0].tab_switch_count,
    skill: sk.rows[0],
    questions: sanitizeQuestionsForClient(fullQuestions),
  });
});

const telemetrySchema = z.object({
  sessionId: z.string().uuid(),
  eventType: z.enum([
    'tab_switch',
    'window_blur',
    'copy_attempt',
    'context_menu',
    'devtools_shortcut',
    'fullscreen_exit',
  ]),
  detail: z.string().max(160).optional(),
});

studentsRouter.post('/me/assessments/:skillId/telemetry', async (req, res) => {
  const parsed = telemetrySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const userId = req.authUser!.id;
  const sessRes = await query<{
    id: string;
    status: string;
    started_at: string;
    tab_switch_count: number;
  }>(
    `SELECT id, status, started_at, tab_switch_count
     FROM skill_assessment_sessions
     WHERE id = $1 AND student_id = $2 AND skill_id = $3`,
    [parsed.data.sessionId, userId, req.params.skillId],
  );
  if (!sessRes.rowCount) {
    res.status(404).json({ error: 'Assessment session not found' });
    return;
  }
  const sess = sessRes.rows[0];
  if (sess.status !== 'in_progress') {
    res.json({
      invalidated: sess.status === 'invalidated',
      violationCount: sess.tab_switch_count,
      maxViolations: QUIZ_MAX_VIOLATIONS,
    });
    return;
  }

  const eventPayload = JSON.stringify([
    {
      eventType: parsed.data.eventType,
      detail: parsed.data.detail ?? null,
      at: new Date().toISOString(),
    },
  ]);

  const updated = await query<{ tab_switch_count: number }>(
    `UPDATE skill_assessment_sessions
     SET tab_switch_count = tab_switch_count + 1,
         violation_events = violation_events || $1::jsonb
     WHERE id = $2
     RETURNING tab_switch_count`,
    [eventPayload, sess.id],
  );
  const violationCount = updated.rows[0].tab_switch_count;
  const invalidated = violationCount >= QUIZ_MAX_VIOLATIONS;

  if (invalidated) {
    await query(
      `UPDATE skill_assessment_sessions
       SET status = 'invalidated', submitted_at = NOW()
       WHERE id = $1`,
      [sess.id],
    );
    const sk = await query<{ name: string }>('SELECT name FROM skills WHERE id = $1', [
      req.params.skillId,
    ]);
    const elapsedSeconds = Math.max(
      1,
      Math.round((Date.now() - new Date(sess.started_at).getTime()) / 1000),
    );
    await query(
      `INSERT INTO skill_assessments (
         student_id, skill_id, session_id, assessment_title, score, max_score, passed,
         evaluator_type, evaluator_name, integrity_status, violation_count, duration_seconds
       )
       VALUES ($1, $2, $3, $4, 0, 100, FALSE, 'auto_quiz', 'SkillBridge Proctored Engine', 'invalidated', $5, $6)`,
      [
        userId,
        req.params.skillId,
        sess.id,
        `${sk.rows[0]?.name ?? 'Skill'} Proctored Check (Invalidated)`,
        violationCount,
        elapsedSeconds,
      ],
    );
  }

  res.json({
    invalidated,
    violationCount,
    maxViolations: QUIZ_MAX_VIOLATIONS,
    cooldownUntil: invalidated
      ? new Date(Date.now() + QUIZ_COOLDOWN_MINUTES * 60 * 1000).toISOString()
      : null,
  });
});

const submitAssessmentSchema = z.object({
  sessionId: z.string().uuid(),
  answers: z.record(z.string(), z.number().int().min(0).max(5)),
});

studentsRouter.post('/me/assessments/:skillId', async (req, res) => {
  const parsed = submitAssessmentSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const userId = req.authUser!.id;
  const [sk, sessRes] = await Promise.all([
    query<{ id: string; name: string; category: string; description: string }>(
      'SELECT id, name, category, description FROM skills WHERE id = $1',
      [req.params.skillId],
    ),
    query<{
      id: string;
      question_payload: QuizBankQuestion[];
      started_at: string;
      expires_at: string;
      tab_switch_count: number;
      status: string;
    }>(
      `SELECT id, question_payload, started_at, expires_at, tab_switch_count, status
       FROM skill_assessment_sessions
       WHERE id = $1 AND student_id = $2 AND skill_id = $3`,
      [parsed.data.sessionId, userId, req.params.skillId],
    ),
  ]);

  if (!sk.rowCount) {
    res.status(404).json({ error: 'Skill not found' });
    return;
  }
  if (!sessRes.rowCount) {
    res.status(404).json({ error: 'Invalid or unknown assessment session' });
    return;
  }

  const sess = sessRes.rows[0];
  if (sess.status === 'submitted') {
    res.status(409).json({ error: 'This assessment session has already been submitted.' });
    return;
  }
  if (sess.status === 'invalidated' || sess.tab_switch_count >= QUIZ_MAX_VIOLATIONS) {
    res.status(403).json({
      error: 'Assessment was invalidated due to proctoring integrity violations.',
      invalidated: true,
    });
    return;
  }

  // Enforce server deadline (+15s network grace)
  const graceMs = 15 * 1000;
  if (Date.now() > new Date(sess.expires_at).getTime() + graceMs) {
    await query(
      `UPDATE skill_assessment_sessions SET status = 'expired', submitted_at = NOW() WHERE id = $1`,
      [sess.id],
    );
    res.status(400).json({ error: 'Assessment time limit expired before submission.' });
    return;
  }

  const questions = sess.question_payload;
  let correctCount = 0;
  const review = questions.map((q) => {
    const selectedIndex = parsed.data.answers[q.id];
    const isCorrect = selectedIndex === q.correctIndex;
    if (isCorrect) correctCount += 1;
    return {
      id: q.id,
      topic: q.topic,
      prompt: q.prompt,
      selectedIndex: typeof selectedIndex === 'number' ? selectedIndex : null,
      correctIndex: q.correctIndex,
      correctOption: q.options[q.correctIndex],
      isCorrect,
      explanation: q.explanation,
    };
  });

  const score = Math.round((correctCount / questions.length) * 100);
  const passed = score >= QUIZ_PASS_THRESHOLD;
  const integrityStatus = sess.tab_switch_count > 0 ? 'flagged' : 'clean';
  const durationSeconds = Math.max(
    1,
    Math.round((Date.now() - new Date(sess.started_at).getTime()) / 1000),
  );

  await query(
    `UPDATE skill_assessment_sessions
     SET status = 'submitted', submitted_at = NOW()
     WHERE id = $1`,
    [sess.id],
  );

  const saved = await query(
    `INSERT INTO skill_assessments (
       student_id, skill_id, session_id, assessment_title, score, max_score, passed,
       evaluator_type, evaluator_name, integrity_status, violation_count, duration_seconds, verified_at
     )
     VALUES ($1, $2, $3, $4, $5, 100, $6, 'auto_quiz', 'SkillBridge Proctored Engine', $7, $8, $9, $10)
     RETURNING *`,
    [
      userId,
      sk.rows[0].id,
      sess.id,
      `${sk.rows[0].name} Proctored Assessment`,
      score,
      passed,
      integrityStatus,
      sess.tab_switch_count,
      durationSeconds,
      passed ? new Date().toISOString() : null,
    ],
  );

  if (passed) {
    await query(
      `INSERT INTO skill_evidence (student_id, skill_id, evidence_type, reference_id, reference_title, verified_status)
       VALUES ($1, $2, 'assessment', $3, $4, 'assessed')`,
      [userId, sk.rows[0].id, saved.rows[0].id, `${sk.rows[0].name} Proctored Check (${score}%)`],
    );
    await query(
      `UPDATE student_skills SET evidence_status = 'verified', updated_at = NOW()
       WHERE student_id = $1 AND skill_id = $2`,
      [userId, sk.rows[0].id],
    );
  }

  res.status(201).json({
    assessment: saved.rows[0],
    score,
    passed,
    passThreshold: QUIZ_PASS_THRESHOLD,
    correctCount,
    totalQuestions: questions.length,
    integrityStatus,
    violationCount: sess.tab_switch_count,
    durationSeconds,
    cooldownUntil: passed
      ? null
      : new Date(Date.now() + QUIZ_COOLDOWN_MINUTES * 60 * 1000).toISOString(),
    review,
  });
});

// ---------------------------------------------------------------------------
// 10. STUDENT DASHBOARD (COMPREHENSIVE REAL DATABASE INSIGHTS)
// ---------------------------------------------------------------------------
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
    completion,
    activityRes,
    progressRes,
    prefRes,
    missingInfo,
  ] = await Promise.all([
    query('SELECT * FROM student_profiles WHERE user_id = $1', [userId]),
    query<{
      skill_id: string;
      name: string;
      category: string;
      evidence_status: string;
      created_at: string;
    }>(
      `SELECT ss.skill_id, s.name, s.category, ss.evidence_status, ss.created_at
       FROM student_skills ss JOIN skills s ON s.id = ss.skill_id
       WHERE ss.student_id = $1 AND ss.confirmed_by_user = TRUE
       ORDER BY ss.created_at ASC`,
      [userId],
    ),
    query<{ cnt: number }>(
      `SELECT count(*)::int AS cnt FROM skill_mappings
       WHERE entity_type = 'resume' AND entity_id = $1 AND review_status = 'pending_review'`,
      [userId],
    ),
    query<{
      id: string;
      title: string;
      opportunity_type: string;
      company_name: string;
      deadline: string | null;
      total_req: number;
      matched_req: number;
    }>(
      `SELECT j.id, j.title, j.opportunity_type, o.name AS company_name, j.deadline::text,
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
    query<{ id: string; title: string; expiry_date: string | null }>(
      'SELECT id, title, expiry_date::text FROM student_certifications WHERE student_id = $1',
      [userId],
    ),
    query<{ cnt: number }>('SELECT count(*)::int AS cnt FROM student_achievements WHERE student_id = $1', [userId]),
    query<{ cnt: number }>('SELECT count(*)::int AS cnt FROM applications WHERE student_id = $1', [userId]),
    computeProfileCompletion(userId),
    query<{ id: string; summary: string; created_at: string }>(
      'SELECT id, summary, created_at FROM student_profile_history WHERE student_id = $1 ORDER BY created_at DESC LIMIT 6',
      [userId],
    ),
    query<{ total: number; completed: number; in_progress: number }>(
      `SELECT count(*)::int AS total,
              count(*) FILTER (WHERE status = 'completed')::int AS completed,
              count(*) FILTER (WHERE status = 'in_progress')::int AS in_progress
       FROM student_learning_progress WHERE student_id = $1`,
      [userId],
    ),
    query<{ target_roles: string[]; target_occupation_ids: string[] }>(
      'SELECT target_roles, target_occupation_ids FROM career_preferences WHERE student_id = $1',
      [userId],
    ),
    detectMissingProfileInfo(userId),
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
  let verifiedAssessedSkills = 0;
  for (const sk of skillsRes.rows) {
    categoryCounts[sk.category] = (categoryCounts[sk.category] ?? 0) + 1;
    if (sk.evidence_status === 'verified' || sk.evidence_status === 'project_evidenced') {
      verifiedOrEvidencedSkills += 1;
    }
    if (sk.evidence_status === 'verified') {
      verifiedAssessedSkills += 1;
    }
  }

  // Skill growth timeline grouped by date
  const timelineBuckets = new Map<string, { label: string; totalSkills: number; verifiedSkills: number }>();
  let runningTotal = 0;
  let runningVerified = 0;
  for (const sk of skillsRes.rows) {
    const label = new Date(sk.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    runningTotal += 1;
    if (sk.evidence_status === 'verified' || sk.evidence_status === 'project_evidenced') runningVerified += 1;
    timelineBuckets.set(label, { label, totalSkills: runningTotal, verifiedSkills: runningVerified });
  }

  const requiredJobSkills = await query<{ skill_id: string }>(
    `SELECT DISTINCT js.skill_id FROM job_skills js JOIN jobs j ON j.id = js.job_id
     WHERE j.status = 'published' AND js.requirement_type = 'required'`,
  );
  const totalInDemand = requiredJobSkills.rows.length;
  const coveredCount = requiredJobSkills.rows.filter((r) => confirmedSkillIds.has(r.skill_id)).length;
  const profileSkillCoverage = totalInDemand > 0 ? Math.round((coveredCount / totalInDemand) * 100) : 0;
  const skillsToDevelop = Math.max(0, totalInDemand - coveredCount);

  const recommendedCoursesRes = await query<{
    id: string;
    title: string;
    provider: string;
    url: string;
    difficulty: string;
    skill_name: string;
  }>(
    `SELECT lr.id, lr.title, lr.provider, lr.url, lr.difficulty, s.name AS skill_name
     FROM learning_resources lr
     JOIN skills s ON s.id = lr.skill_id
     WHERE NOT (lr.skill_id = ANY($1::uuid[]))
     LIMIT 4`,
    [Array.from(confirmedSkillIds)],
  );

  // Role readiness against primary target occupation or Software Developers fallback
  const occRes = await query<{ id: string; title: string; skill_id: string }>(
    `SELECT o.id, o.title, os.skill_id
     FROM onet_occupations o
     JOIN onet_occupation_skills os ON os.occupation_id = o.id
     WHERE ($1::uuid IS NOT NULL AND o.id = $1) OR ($1::uuid IS NULL AND o.title ILIKE '%Software%')
     ORDER BY o.title ASC`,
    [prefRes.rows[0]?.target_occupation_ids?.[0] ?? null],
  );
  let roleReadiness = {
    roleTitle: prefRes.rows[0]?.target_roles?.[0] ?? 'Software Developer',
    readinessPct: profileSkillCoverage,
    matchedCount: coveredCount,
    totalCount: totalInDemand,
  };
  if (occRes.rowCount) {
    const firstTitle = occRes.rows[0].title;
    const occRows = occRes.rows.filter((r) => r.title === firstTitle);
    const matched = occRows.filter((r) => confirmedSkillIds.has(r.skill_id)).length;
    roleReadiness = {
      roleTitle: firstTitle,
      readinessPct: occRows.length ? Math.round((matched / occRows.length) * 100) : 0,
      matchedCount: matched,
      totalCount: occRows.length,
    };
  }

  // Expiring certs + upcoming deadlines
  const now = Date.now();
  const expiringCerts = certsRes.rows
    .filter((c) => c.expiry_date)
    .map((c) => {
      const daysLeft = Math.ceil((new Date(c.expiry_date!).getTime() - now) / (1000 * 60 * 60 * 24));
      return { id: c.id, title: c.title, expiryDate: c.expiry_date!, daysLeft };
    })
    .filter((c) => c.daysLeft <= 60);

  const upcomingDeadlines = jobsRes.rows
    .filter((j) => j.deadline)
    .map((j) => ({ id: j.id, title: j.title, companyName: j.company_name, deadline: j.deadline! }))
    .sort((a, b) => a.deadline.localeCompare(b.deadline))
    .slice(0, 4);

  const matchingJobsCount = jobsRes.rows.filter((j) => Number(j.matched_req) > 0).length;
  const projectsCount = projectsRes.rows[0]?.cnt ?? 0;
  const certificationsCount = certsRes.rows.length;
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
      profileCompletionPct: completion.percentage,
      profileSkillCoverage,
      totalSkills: confirmedSkillIds.size,
      verifiedOrEvidencedSkills,
      verifiedAssessedSkills,
      potentialJobMatches: matchingJobsCount,
      skillsToDevelop,
      portfolioItems,
      projectsCount,
      certificationsCount,
      achievementsCount,
      applicationsCount: appsRes.rows[0]?.cnt ?? 0,
      pendingReviewCount,
      learningCompleted: progressRes.rows[0]?.completed ?? 0,
      learningInProgress: progressRes.rows[0]?.in_progress ?? 0,
    },
    skillCategories: Object.entries(categoryCounts).map(([category, count]) => ({
      category,
      count,
    })),
    skillTimeline: Array.from(timelineBuckets.values()),
    roleReadiness,
    recentActivity: activityRes.rows,
    recommendedCourses: recommendedCoursesRes.rows,
    resumeSuggestions: missingInfo,
    upcomingDeadlines,
    expiringCerts,
    nextAction,
    topOpportunities: jobsRes.rows.slice(0, 4),
  });
});
