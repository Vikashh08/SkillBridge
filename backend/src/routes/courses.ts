import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db/pool.js';
import { requireActiveAccount, requireAuth, requireRole } from '../middleware/auth.js';
import { extractSkillsWithAI } from '../services/aiClient.js';

export const coursesRouter = Router();

coursesRouter.use(requireAuth, requireActiveAccount, requireRole('academician', 'institution'));

coursesRouter.get('/', async (req, res) => {
  const orgId = req.authUser!.organizationId;
  const rows = await query(
    `SELECT c.*,
            COALESCE(
              json_agg(
                DISTINCT jsonb_build_object(
                  'id', lo.id,
                  'code', lo.code,
                  'description', lo.description
                )
              ) FILTER (WHERE lo.id IS NOT NULL),
              '[]'::json
            ) AS outcomes
     FROM courses c
     LEFT JOIN learning_outcomes lo ON lo.course_id = c.id
     WHERE ($1::uuid IS NULL OR c.institution_id = $1)
     GROUP BY c.id
     ORDER BY c.code ASC`,
    [orgId],
  );
  res.json({ courses: rows.rows });
});

coursesRouter.get('/heatmap', async (req, res) => {
  const orgId = req.authUser!.organizationId;
  const [coursesRes, skillsRes, mappingsRes] = await Promise.all([
    query('SELECT id, code, name, department FROM courses WHERE ($1::uuid IS NULL OR institution_id = $1) ORDER BY code', [orgId]),
    query('SELECT id, name, external_id, category FROM skills ORDER BY name'),
    query(
      `SELECT lo.course_id, os.id AS outcome_skill_id, os.skill_id, os.coverage_level, os.review_status, os.confidence, lo.code AS outcome_code
       FROM outcome_skills os
       JOIN learning_outcomes lo ON lo.id = os.outcome_id
       JOIN courses c ON c.id = lo.course_id
       WHERE ($1::uuid IS NULL OR c.institution_id = $1)`,
      [orgId],
    ),
  ]);

  res.json({
    courses: coursesRes.rows,
    skills: skillsRes.rows,
    cells: mappingsRes.rows,
  });
});

const createCourseSchema = z.object({
  code: z.string().min(2).max(30),
  name: z.string().min(3).max(160),
  department: z.string().min(2).max(120),
  program: z.string().max(120).optional(),
  semester: z.string().max(60).optional(),
  description: z.string().max(1000).optional(),
});

coursesRouter.post('/', async (req, res) => {
  const parsed = createCourseSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const user = req.authUser!;
  if (!user.organizationId) {
    res.status(400).json({ error: 'Academician must be linked to an institution' });
    return;
  }
  const d = parsed.data;
  const created = await query(
    `INSERT INTO courses (institution_id, created_by, code, name, department, program, semester, description)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING *`,
    [user.organizationId, user.id, d.code, d.name, d.department, d.program ?? null, d.semester ?? null, d.description ?? null],
  );
  res.status(201).json({ course: created.rows[0] });
});

const createOutcomeSchema = z.object({
  code: z.string().min(1).max(30),
  description: z.string().min(5).max(800),
});

coursesRouter.post('/:id/outcomes', async (req, res) => {
  const parsed = createOutcomeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const courseCheck = await query('SELECT 1 FROM courses WHERE id = $1 AND institution_id = $2', [
    req.params.id,
    req.authUser!.organizationId,
  ]);
  if (!courseCheck.rowCount) {
    res.status(404).json({ error: 'Course not found' });
    return;
  }

  const created = await query(
    `INSERT INTO learning_outcomes (course_id, code, description) VALUES ($1, $2, $3) RETURNING *`,
    [req.params.id, parsed.data.code, parsed.data.description],
  );
  res.status(201).json({ outcome: created.rows[0] });
});

const mapOutcomeSchema = z.object({
  outcomeId: z.string().uuid(),
  skillId: z.string().uuid().optional(),
  coverageLevel: z.enum(['introduced', 'practiced', 'assessed']).default('practiced'),
  autoSuggest: z.boolean().default(false),
});

coursesRouter.post('/:id/skill-mappings', async (req, res) => {
  const parsed = mapOutcomeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }

  const loRes = await query<{ id: string; description: string }>(
    `SELECT lo.id, lo.description FROM learning_outcomes lo
     JOIN courses c ON c.id = lo.course_id
     WHERE lo.id = $1 AND c.id = $2 AND c.institution_id = $3`,
    [parsed.data.outcomeId, req.params.id, req.authUser!.organizationId],
  );
  if (!loRes.rowCount) {
    res.status(404).json({ error: 'Learning outcome not found for this course' });
    return;
  }

  if (parsed.data.autoSuggest) {
    const taxonomyRes = await query<{
      id: string;
      external_id: string;
      name: string;
      description: string;
      aliases: string[];
    }>('SELECT id, external_id, name, description, aliases FROM skills');
    const ai = await extractSkillsWithAI(loRes.rows[0].description, taxonomyRes.rows);
    const createdSuggestions = [];
    for (const ext of ai.extractions) {
      const upserted = await query(
        `INSERT INTO outcome_skills (outcome_id, skill_id, coverage_level, confidence, review_status)
         VALUES ($1, $2, $3, $4, 'pending_review')
         ON CONFLICT (outcome_id, skill_id) DO NOTHING
         RETURNING *`,
        [loRes.rows[0].id, ext.skill_id, parsed.data.coverageLevel, ext.confidence],
      );
      if (upserted.rowCount) createdSuggestions.push(upserted.rows[0]);
    }
    res.status(201).json({ suggestions: createdSuggestions, modelVersion: ai.model_version });
    return;
  }

  if (!parsed.data.skillId) {
    res.status(400).json({ error: 'skillId is required when autoSuggest is false' });
    return;
  }

  const saved = await query(
    `INSERT INTO outcome_skills (outcome_id, skill_id, coverage_level, confidence, review_status, reviewed_by)
     VALUES ($1, $2, $3, 1.0, 'confirmed', $4)
     ON CONFLICT (outcome_id, skill_id) DO UPDATE SET
       coverage_level = EXCLUDED.coverage_level,
       review_status = 'confirmed',
       reviewed_by = EXCLUDED.reviewed_by
     RETURNING *`,
    [loRes.rows[0].id, parsed.data.skillId, parsed.data.coverageLevel, req.authUser!.id],
  );
  res.status(201).json({ mapping: saved.rows[0] });
});

coursesRouter.patch('/outcome-skills/:id', async (req, res) => {
  const statusSchema = z.object({ reviewStatus: z.enum(['confirmed', 'rejected']) });
  const parsed = statusSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const updated = await query(
    `UPDATE outcome_skills os
     SET review_status = $1, reviewed_by = $2
     FROM learning_outcomes lo
     JOIN courses c ON c.id = lo.course_id
     WHERE os.id = $3 AND os.outcome_id = lo.id AND c.institution_id = $4
     RETURNING os.*`,
    [parsed.data.reviewStatus, req.authUser!.id, req.params.id, req.authUser!.organizationId],
  );
  if (!updated.rowCount) {
    res.status(404).json({ error: 'Outcome skill mapping not found' });
    return;
  }
  res.json({ mapping: updated.rows[0] });
});

coursesRouter.get('/:id/gaps', async (req, res) => {
  const courseRes = await query('SELECT * FROM courses WHERE id = $1 AND institution_id = $2', [
    req.params.id,
    req.authUser!.organizationId,
  ]);
  if (!courseRes.rowCount) {
    res.status(404).json({ error: 'Course not found' });
    return;
  }

  const [coveredRes, demandRes] = await Promise.all([
    query(
      `SELECT DISTINCT s.id, s.name, s.external_id, os.coverage_level, os.review_status
       FROM outcome_skills os
       JOIN learning_outcomes lo ON lo.id = os.outcome_id
       JOIN skills s ON s.id = os.skill_id
       WHERE lo.course_id = $1 AND os.review_status != 'rejected'`,
      [req.params.id],
    ),
    query(
      `SELECT s.id, s.name, s.external_id, COUNT(DISTINCT js.job_id)::int AS job_demand_count
       FROM job_skills js
       JOIN jobs j ON j.id = js.job_id AND j.status = 'published'
       JOIN skills s ON s.id = js.skill_id
       WHERE js.requirement_type = 'required'
       GROUP BY s.id
       ORDER BY job_demand_count DESC`,
    ),
  ]);

  const coveredIds = new Set(coveredRes.rows.map((r) => r.id));
  const potentialCurriculumGaps = demandRes.rows.filter((d) => !coveredIds.has(d.id));

  res.json({
    course: courseRes.rows[0],
    coveredSkills: coveredRes.rows,
    potentialCurriculumGaps,
    advisoryNote:
      'Recommendations for academic review only: industry-skill gap indicators highlight skills requested in job postings that are not yet mapped to this course and do not evaluate course adequacy automatically.',
  });
});

coursesRouter.get('/:id/export', async (req, res) => {
  const courseRes = await query<{ id: string; code: string; name: string }>(
    'SELECT id, code, name FROM courses WHERE id = $1 AND institution_id = $2',
    [req.params.id, req.authUser!.organizationId],
  );
  if (!courseRes.rowCount) {
    res.status(404).json({ error: 'Course not found' });
    return;
  }

  const rows = await query<{
    outcome_code: string;
    outcome_desc: string;
    skill_name: string | null;
    external_id: string | null;
    coverage_level: string | null;
    review_status: string | null;
  }>(
    `SELECT lo.code AS outcome_code, lo.description AS outcome_desc,
            s.name AS skill_name, s.external_id, os.coverage_level, os.review_status
     FROM learning_outcomes lo
     LEFT JOIN outcome_skills os ON os.outcome_id = lo.id
     LEFT JOIN skills s ON s.id = os.skill_id
     WHERE lo.course_id = $1
     ORDER BY lo.code ASC`,
    [req.params.id],
  );

  const header = 'Course_Code,Outcome_Code,Outcome_Description,ONET_ID,Skill_Name,Coverage_Level,Review_Status';
  const lines = rows.rows.map(
    (r) =>
      `"${courseRes.rows[0].code}","${r.outcome_code}","${r.outcome_desc.replace(/"/g, '""')}","${r.external_id ?? ''}","${(r.skill_name ?? 'Unmapped').replace(/"/g, '""')}","${r.coverage_level ?? ''}","${r.review_status ?? 'unmapped'}"`,
  );
  const csv = [header, ...lines].join('\n');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="${courseRes.rows[0].code}-skill-mapping.csv"`,
  );
  res.send(csv);
});
