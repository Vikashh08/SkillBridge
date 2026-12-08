import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db/pool.js';
import { requireActiveAccount, requireAuth, requireRole } from '../middleware/auth.js';
import {
  analyzeMatchWithAI,
  recommendLearningPathWithAI,
  type JobSkillForMatch,
  type StudentSkillForMatch,
} from '../services/aiClient.js';
import { analyzeAndProposeResumeSkills, parseResumeSections } from '../services/documentPipeline.js';
import { detectMissingProfileInfo } from '../services/studentIntelligence.js';

export const matchesRouter = Router();

const analyzeSchema = z.object({
  jobId: z.string().uuid().optional(),
  occupationId: z.string().uuid().optional(),
});

matchesRouter.post(
  '/matches/analyze',
  requireAuth,
  requireActiveAccount,
  requireRole('student'),
  async (req, res) => {
    const parsed = analyzeSchema.safeParse(req.body);
    if (!parsed.success || (!parsed.data.jobId && !parsed.data.occupationId)) {
      res.status(400).json({ error: 'Provide either jobId or occupationId' });
      return;
    }

    const studentId = req.authUser!.id;
    const [studentSkillsRes, uncertainRes, profileRes] = await Promise.all([
      query<StudentSkillForMatch>(
        `SELECT ss.skill_id, s.name AS skill_name, s.external_id, ss.proficiency,
                ss.evidence_status, ss.confirmed_by_user, ss.evidence_text
         FROM student_skills ss
         JOIN skills s ON s.id = ss.skill_id
         WHERE ss.student_id = $1`,
        [studentId],
      ),
      query<{
        skill_id: string;
        skill_name: string;
        source_phrase: string;
        confidence: number;
      }>(
        `SELECT sm.skill_id, s.name AS skill_name, sm.source_text AS source_phrase, sm.confidence::float
         FROM skill_mappings sm
         JOIN skills s ON s.id = sm.skill_id
         WHERE sm.entity_type = 'resume' AND sm.entity_id = $1 AND sm.review_status = 'pending_review'`,
        [studentId],
      ),
      query('SELECT headline, career_goals, education FROM student_profiles WHERE user_id = $1', [
        studentId,
      ]),
    ]);

    let targetTitle = '';
    let targetText = '';
    let targetJobId: string | null = null;
    let targetMeta: Record<string, unknown> | null = null;
    let jobSkills: Array<{
      skill_id: string;
      skill_name: string;
      external_id: string;
      requirement_type: 'required' | 'preferred';
      importance: number;
      expected_proficiency: string;
      source_phrase?: string | null;
    }> = [];

    if (parsed.data.jobId) {
      const jobRes = await query<{
        id: string;
        title: string;
        description: string;
        opportunity_type: string;
        location: string;
        work_mode: string;
        duration: string | null;
        deadline: string | null;
        organization_name: string;
      }>(
        `SELECT j.id, j.title, j.description, j.opportunity_type, j.location, j.work_mode,
                j.duration, j.deadline, o.name AS organization_name
         FROM jobs j
         JOIN organizations o ON o.id = j.organization_id
         WHERE j.id = $1`,
        [parsed.data.jobId],
      );
      if (!jobRes.rowCount) {
        res.status(404).json({ error: 'Job not found' });
        return;
      }
      targetJobId = jobRes.rows[0].id;
      targetTitle = jobRes.rows[0].title;
      targetText = `${jobRes.rows[0].title}. ${jobRes.rows[0].description}`;
      const appCheck = await query<{ status: string }>(
        'SELECT status FROM applications WHERE job_id = $1 AND student_id = $2 LIMIT 1',
        [targetJobId, studentId],
      );
      targetMeta = {
        ...jobRes.rows[0],
        applicationStatus: appCheck.rows[0]?.status ?? null,
      };

      const jsRes = await query(
        `SELECT js.skill_id, s.name AS skill_name, s.external_id, js.requirement_type,
                js.importance::float, js.expected_proficiency, js.source_phrase
         FROM job_skills js
         JOIN skills s ON s.id = js.skill_id
         WHERE js.job_id = $1`,
        [targetJobId],
      );
      jobSkills = jsRes.rows as typeof jobSkills;
    } else if (parsed.data.occupationId) {
      const occRes = await query<{
        id: string;
        title: string;
        description: string;
        soc_code: string;
        job_zone: number;
      }>('SELECT id, title, description, soc_code, job_zone FROM onet_occupations WHERE id = $1', [
        parsed.data.occupationId,
      ]);
      if (!occRes.rowCount) {
        res.status(404).json({ error: 'O*NET occupation not found' });
        return;
      }
      targetTitle = `O*NET Role: ${occRes.rows[0].title}`;
      targetText = `${occRes.rows[0].title}. ${occRes.rows[0].description}`;
      targetMeta = occRes.rows[0];

      const osRes = await query(
        `SELECT os.skill_id, s.name AS skill_name, s.external_id,
                CASE WHEN os.importance >= 4.2 THEN 'required' ELSE 'preferred' END AS requirement_type,
                (os.importance / 5.0)::float AS importance,
                'intermediate' AS expected_proficiency
         FROM onet_occupation_skills os
         JOIN skills s ON s.id = os.skill_id
         WHERE os.occupation_id = $1`,
        [parsed.data.occupationId],
      );
      jobSkills = osRes.rows as typeof jobSkills;
    }

    const p = profileRes.rows[0];
    const studentText = [
      p?.headline ?? '',
      p?.education ?? '',
      p?.career_goals ?? '',
      ...studentSkillsRes.rows.map((s) => `${s.skill_name} (${s.evidence_text ?? ''})`),
    ].join(' ');

    const analysis = await analyzeMatchWithAI({
      studentText,
      jobText: targetText,
      studentSkills: studentSkillsRes.rows,
      jobSkills,
      uncertainMappings: uncertainRes.rows,
    });

    const missingSkillIds = Array.from(
      new Set([
        ...analysis.missing_required.map((m) => m.skill_id),
        ...analysis.preferred_missing.map((m) => m.skill_id),
      ]),
    );
    const allAnalyzedSkillIds = Array.from(
      new Set(jobSkills.map((js) => js.skill_id)),
    );

    const [resourcesRes, skillMetaRes, coursesRes, historyRes] = await Promise.all([
      missingSkillIds.length > 0
        ? query(
            `SELECT lr.*, s.name AS skill_name, s.skill_group, COALESCE(slp.status, 'not_started') AS progress_status
             FROM learning_resources lr
             JOIN skills s ON s.id = lr.skill_id
             LEFT JOIN student_learning_progress slp ON slp.resource_id = lr.id AND slp.student_id = $2
             WHERE lr.skill_id = ANY($1::uuid[])
             ORDER BY lr.difficulty ASC`,
            [missingSkillIds, studentId],
          )
        : Promise.resolve({ rows: [] }),
      allAnalyzedSkillIds.length > 0
        ? query<{ id: string; skill_group: string; category: string }>(
            'SELECT id, skill_group, category FROM skills WHERE id = ANY($1::uuid[])',
            [allAnalyzedSkillIds],
          )
        : Promise.resolve({ rows: [] }),
      missingSkillIds.length > 0
        ? query<{
            course_id: string;
            course_code: string;
            course_name: string;
            department: string;
            semester: string | null;
            outcome_code: string;
            skill_id: string;
            skill_name: string;
            coverage_level: string;
          }>(
            `SELECT DISTINCT c.id AS course_id, c.code AS course_code, c.name AS course_name,
                    c.department, c.semester, co.code AS outcome_code,
                    s.id AS skill_id, s.name AS skill_name, os.coverage_level
             FROM outcome_skills os
             JOIN course_outcomes co ON co.id = os.outcome_id
             JOIN courses c ON c.id = co.course_id
             JOIN skills s ON s.id = os.skill_id
             WHERE os.skill_id = ANY($1::uuid[]) AND os.review_status = 'confirmed'
             ORDER BY c.code ASC
             LIMIT 10`,
            [missingSkillIds],
          )
        : Promise.resolve({ rows: [] }),
      targetJobId
        ? query<{ score: number; created_at: string }>(
            `SELECT score::float, created_at FROM match_results
             WHERE student_id = $1 AND job_id = $2
             ORDER BY created_at DESC LIMIT 6`,
            [studentId, targetJobId],
          )
        : Promise.resolve({ rows: [] }),
    ]);

    const skillGroups: Record<string, { skillGroup: string; category: string }> = {};
    for (const row of skillMetaRes.rows) {
      skillGroups[row.id] = { skillGroup: row.skill_group, category: row.category };
    }

    let savedId: string | null = null;
    if (targetJobId) {
      const saved = await query<{ id: string }>(
        `INSERT INTO match_results (student_id, job_id, score, model_version, breakdown_json)
         VALUES ($1, $2, $3, $4, $5::jsonb)
         RETURNING id`,
        [studentId, targetJobId, analysis.score, analysis.model_version, JSON.stringify(analysis)],
      );
      savedId = saved.rows[0].id;
    }

    res.json({
      matchId: savedId,
      targetTitle,
      targetMeta,
      analysis,
      skillGroups,
      recommendedResources: resourcesRes.rows,
      relevantCourses: coursesRes.rows,
      scoreHistory: [...historyRes.rows]
        .reverse()
        .map((h) => ({ score: Math.round(Number(h.score)), createdAt: h.created_at })),
    });
  },
);

matchesRouter.get('/matches/:id', requireAuth, requireActiveAccount, async (req, res) => {
  const row = await query(
    `SELECT mr.*, j.organization_id
     FROM match_results mr
     JOIN jobs j ON j.id = mr.job_id
     WHERE mr.id = $1`,
    [req.params.id],
  );
  if (!row.rowCount) {
    res.status(404).json({ error: 'Match result not found' });
    return;
  }
  const match = row.rows[0];
  const requester = req.authUser!;
  const isOwner = match.student_id === requester.id;
  const isRecruiter =
    requester.activeRole === 'industry' && requester.organizationId === match.organization_id;
  if (!isOwner && !isRecruiter) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }
  res.json({ match });
});

matchesRouter.get(
  '/recommendations/me',
  requireAuth,
  requireActiveAccount,
  requireRole('student'),
  async (req, res) => {
    const studentId = req.authUser!.id;
    const [studentSkillsRes, jobsRes, profileRes] = await Promise.all([
      query<StudentSkillForMatch>(
        `SELECT ss.skill_id, s.name AS skill_name, s.external_id, ss.proficiency,
                ss.evidence_status, ss.confirmed_by_user, ss.evidence_text
         FROM student_skills ss JOIN skills s ON s.id = ss.skill_id
         WHERE ss.student_id = $1`,
        [studentId],
      ),
      query<{
        id: string;
        title: string;
        description: string;
        opportunity_type: string;
        location: string;
        work_mode: string;
        duration: string | null;
        eligibility: string | null;
        deadline: string | null;
        organization_name: string;
        industry: string | null;
      }>(
        `SELECT j.id, j.title, j.description, j.opportunity_type, j.location, j.work_mode,
                j.duration, j.eligibility, j.deadline, o.name AS organization_name, o.industry
         FROM jobs j JOIN organizations o ON o.id = j.organization_id
         WHERE j.status = 'published'`,
      ),
      query<{ career_goals: string | null; headline: string | null }>(
        'SELECT career_goals, headline FROM student_profiles WHERE user_id = $1',
        [studentId],
      ),
    ]);

    const studentProfileText = [
      profileRes.rows[0]?.headline ?? '',
      profileRes.rows[0]?.career_goals ?? '',
      ...studentSkillsRes.rows.map((s) => `${s.skill_name} ${s.evidence_text ?? ''}`),
    ].join(' ');

    const rankedJobs = await Promise.all(
      jobsRes.rows.map(async (job) => {
        const js = await query<JobSkillForMatch>(
          `SELECT js.skill_id, s.name AS skill_name, s.external_id, js.requirement_type,
                  js.importance::float, js.expected_proficiency, js.source_phrase
           FROM job_skills js JOIN skills s ON s.id = js.skill_id WHERE js.job_id = $1`,
          [job.id],
        );
        const result = await analyzeMatchWithAI({
          studentText: studentProfileText,
          jobText: `${job.title}. ${job.description}`,
          studentSkills: studentSkillsRes.rows,
          jobSkills: js.rows,
          uncertainMappings: [],
        });
        return {
          ...job,
          matchScore: result.score,
          explanation: result.explanation,
          missingSkills: result.missing_required,
          matchedSkills: result.matched_required,
          matchedCount: result.matched_required.length,
          skills: js.rows.map((row) => ({
            skillId: row.skill_id,
            skillName: row.skill_name,
            externalId: row.external_id,
            requirementType: row.requirement_type,
            importance: row.importance,
            expectedProficiency: row.expected_proficiency,
            sourcePhrase: row.source_phrase,
          })),
        };
      }),
    );

    rankedJobs.sort((a, b) => b.matchScore - a.matchScore);

    const missingDemandMap = new Map<
      string,
      { skill_id: string; skill_name: string; external_id: string; demand_count: number; target_roles: string[] }
    >();
    for (const job of rankedJobs) {
      for (const m of job.missingSkills) {
        const cur = missingDemandMap.get(m.skill_id) ?? {
          skill_id: m.skill_id,
          skill_name: m.skill_name,
          external_id: m.external_id,
          demand_count: 0,
          target_roles: [],
        };
        cur.demand_count += 1;
        if (!cur.target_roles.includes(job.title)) cur.target_roles.push(job.title);
        missingDemandMap.set(m.skill_id, cur);
      }
    }
    const missingSkillIds = Array.from(missingDemandMap.keys());

    const roadmapRes =
      missingSkillIds.length > 0
        ? await query<{
            id: string;
            skill_id: string;
            skill_name: string;
            external_id: string;
            skill_group: string;
            skill_description: string;
            title: string;
            provider: string;
            url: string;
            resource_type: string;
            difficulty: 'beginner' | 'intermediate' | 'advanced';
            estimated_hours: number | null;
            progress_status: 'not_started' | 'in_progress' | 'completed';
          }>(
            `SELECT lr.id, lr.skill_id, s.name AS skill_name, s.external_id,
                    s.skill_group, s.description AS skill_description,
                    lr.title, lr.provider, lr.url,
                    lr.resource_type, lr.difficulty, lr.estimated_hours,
                    COALESCE(slp.status, 'not_started') AS progress_status
             FROM learning_resources lr
             JOIN skills s ON s.id = lr.skill_id
             LEFT JOIN student_learning_progress slp ON slp.resource_id = lr.id AND slp.student_id = $2
             WHERE lr.skill_id = ANY($1::uuid[])`,
            [missingSkillIds, studentId],
          )
        : await query<{
            id: string;
            skill_id: string;
            skill_name: string;
            external_id: string;
            skill_group: string;
            skill_description: string;
            title: string;
            provider: string;
            url: string;
            resource_type: string;
            difficulty: 'beginner' | 'intermediate' | 'advanced';
            estimated_hours: number | null;
            progress_status: 'not_started' | 'in_progress' | 'completed';
          }>(
            `SELECT lr.id, lr.skill_id, s.name AS skill_name, s.external_id,
                    s.skill_group, s.description AS skill_description,
                    lr.title, lr.provider, lr.url,
                    lr.resource_type, lr.difficulty, lr.estimated_hours,
                    COALESCE(slp.status, 'not_started') AS progress_status
             FROM learning_resources lr
             JOIN skills s ON s.id = lr.skill_id
             LEFT JOIN student_learning_progress slp ON slp.resource_id = lr.id AND slp.student_id = $1
             LIMIT 10`,
            [studentId],
          );

    const resourceMetaById = new Map(roadmapRes.rows.map((r) => [r.id, r]));
    const pathResult = await recommendLearningPathWithAI({
      studentGoals: profileRes.rows[0]?.career_goals ?? '',
      missingSkills: Array.from(missingDemandMap.values()),
      resources: roadmapRes.rows,
    });

    const enrichedSteps = pathResult.steps.map((step) => {
      const resMeta = resourceMetaById.get(step.id);
      const demand = missingDemandMap.get(step.skill_id);
      return {
        ...step,
        skill_group: resMeta?.skill_group ?? 'Core CS & Systems',
        skill_description: resMeta?.skill_description ?? '',
        target_roles: demand?.target_roles ?? [],
        demand_count: demand?.demand_count ?? 0,
      };
    });

    res.json({
      recommendedJobs: rankedJobs,
      learningRoadmap: enrichedSteps,
      roadmapModelVersion: pathResult.model_version,
    });
  },
);

const progressSchema = z.object({
  status: z.enum(['not_started', 'in_progress', 'completed']),
});

matchesRouter.patch(
  '/recommendations/progress/:resourceId',
  requireAuth,
  requireActiveAccount,
  requireRole('student'),
  async (req, res) => {
    const parsed = progressSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.flatten() });
      return;
    }

    const updated = await query(
      `INSERT INTO student_learning_progress (student_id, resource_id, status, updated_at)
       VALUES ($1, $2, $3, NOW())
       ON CONFLICT (student_id, resource_id) DO UPDATE SET
         status = EXCLUDED.status, updated_at = NOW()
       RETURNING *`,
      [req.authUser!.id, req.params.resourceId, parsed.data.status],
    );
    res.json({ progress: updated.rows[0] });
  },
);

matchesRouter.post(
  '/ai/resume-analysis/:resumeId',
  requireAuth,
  requireActiveAccount,
  requireRole('student'),
  async (req, res) => {
    const userId = req.authUser!.id;
    const docRes = await query<{ id: string; extracted_text: string | null }>(
      `SELECT id, extracted_text FROM documents WHERE id = $1 AND owner_id = $2`,
      [req.params.resumeId, userId],
    );
    if (!docRes.rowCount) {
      res.status(404).json({ error: 'Resume not found' });
      return;
    }
    const [result, missingProfileInfo] = await Promise.all([
      analyzeAndProposeResumeSkills(
        userId,
        docRes.rows[0].extracted_text ?? '',
        docRes.rows[0].id,
      ),
      detectMissingProfileInfo(userId),
    ]);
    res.json({
      resumeId: docRes.rows[0].id,
      missingProfileInfo,
      ...result,
    });
  },
);

matchesRouter.get(
  '/ai/resume-analysis/:resumeId',
  requireAuth,
  requireActiveAccount,
  requireRole('student'),
  async (req, res) => {
    const userId = req.authUser!.id;
    const docCheck = await query<{
      id: string;
      extracted_text: string | null;
      parsed_sections: unknown;
    }>('SELECT id, extracted_text, parsed_sections FROM documents WHERE id = $1 AND owner_id = $2', [
      req.params.resumeId,
      userId,
    ]);
    if (!docCheck.rowCount) {
      res.status(404).json({ error: 'Resume not found' });
      return;
    }
    const [rows, missingProfileInfo] = await Promise.all([
      query<{
        id: string;
        source_text: string;
        evidence_span: string | null;
        skill_id: string;
        skill_name: string;
        category: string;
        external_id: string;
        confidence: number;
        review_status: string;
        model_version: string;
        created_at: string;
      }>(
        `SELECT sm.id, sm.source_text, sm.evidence_span, sm.skill_id,
                s.name AS skill_name, s.category, s.external_id, sm.confidence, sm.review_status, sm.model_version, sm.created_at
         FROM skill_mappings sm
         JOIN skills s ON s.id = sm.skill_id
         WHERE sm.entity_type = 'resume' AND sm.entity_id = $1
         ORDER BY sm.confidence DESC, sm.created_at DESC`,
        [userId],
      ),
      detectMissingProfileInfo(userId),
    ]);

    const doc = docCheck.rows[0];
    const parsedSections =
      doc.parsed_sections ??
      parseResumeSections(doc.extracted_text ?? '', rows.rows);

    let jobComparison: {
      jobId: string;
      jobTitle: string;
      matchedSkills: string[];
      missingSkills: string[];
      readinessPct: number;
    } | null = null;
    const jobId = typeof req.query.jobId === 'string' ? req.query.jobId.trim() : '';
    if (jobId) {
      const [jobRes, jobSkillsRes] = await Promise.all([
        query<{ id: string; title: string }>('SELECT id, title FROM jobs WHERE id = $1', [jobId]),
        query<{ skill_id: string; name: string }>(
          'SELECT js.skill_id, s.name FROM job_skills js JOIN skills s ON s.id = js.skill_id WHERE js.job_id = $1',
          [jobId],
        ),
      ]);
      if (jobRes.rowCount) {
        const resumeSkillSet = new Set(
          rows.rows.filter((r) => r.review_status !== 'rejected').map((r) => r.skill_id),
        );
        const matchedSkills = jobSkillsRes.rows
          .filter((js) => resumeSkillSet.has(js.skill_id))
          .map((js) => js.name);
        const missingSkills = jobSkillsRes.rows
          .filter((js) => !resumeSkillSet.has(js.skill_id))
          .map((js) => js.name);
        const readinessPct = jobSkillsRes.rows.length
          ? Math.round((matchedSkills.length / jobSkillsRes.rows.length) * 100)
          : 0;
        jobComparison = {
          jobId: jobRes.rows[0].id,
          jobTitle: jobRes.rows[0].title,
          matchedSkills,
          missingSkills,
          readinessPct,
        };
      }
    }

    res.json({
      resumeId: req.params.resumeId,
      extractions: rows.rows,
      parsedSections,
      missingProfileInfo,
      jobComparison,
    });
  },
);
