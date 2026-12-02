import { Router } from 'express';
import { query } from '../db/pool.js';
import { requireActiveAccount, requireAuth, requireRole } from '../middleware/auth.js';

export const analyticsRouter = Router();

/**
 * Public aggregated insights for the Landing Page (no private user data, no fabricated stats).
 */
analyticsRouter.get('/public-insights', async (_req, res) => {
  const [countsRes, topSkillsRes, featuredJobsRes] = await Promise.all([
    query<{
      published_jobs: number;
      onet_skills: number;
      onet_occupations: number;
      mapped_courses: number;
    }>(`
      SELECT
        (SELECT count(*)::int FROM jobs WHERE status = 'published') AS published_jobs,
        (SELECT count(*)::int FROM skills) AS onet_skills,
        (SELECT count(*)::int FROM onet_occupations) AS onet_occupations,
        (SELECT count(*)::int FROM courses) AS mapped_courses
    `),
    query(
      `SELECT s.name, s.external_id, COUNT(DISTINCT js.job_id)::int AS demand_count
       FROM job_skills js
       JOIN jobs j ON j.id = js.job_id AND j.status = 'published'
       JOIN skills s ON s.id = js.skill_id
       GROUP BY s.id
       ORDER BY demand_count DESC, s.name ASC
       LIMIT 6`,
    ),
    query(
      `SELECT j.id, j.title, j.opportunity_type, j.location, j.work_mode, o.name AS organization_name
       FROM jobs j
       JOIN organizations o ON o.id = j.organization_id
       WHERE j.status = 'published'
       ORDER BY j.created_at DESC
       LIMIT 4`,
    ),
  ]);

  res.json({
    counts: countsRes.rows[0],
    topDemandedSkills: topSkillsRes.rows,
    featuredOpportunities: featuredJobsRes.rows,
  });
});

analyticsRouter.get('/skills', async (_req, res) => {
  const rows = await query(
    `SELECT s.id, s.name, s.external_id, s.category,
            COUNT(DISTINCT CASE WHEN js.requirement_type = 'required' THEN js.job_id END)::int AS required_by_jobs,
            COUNT(DISTINCT CASE WHEN js.requirement_type = 'preferred' THEN js.job_id END)::int AS preferred_by_jobs,
            COUNT(DISTINCT os.outcome_id)::int AS mapped_outcomes,
            COUNT(DISTINCT ss.student_id)::int AS students_with_skill
     FROM skills s
     LEFT JOIN job_skills js ON js.skill_id = s.id
     LEFT JOIN outcome_skills os ON os.skill_id = s.id AND os.review_status = 'confirmed'
     LEFT JOIN student_skills ss ON ss.skill_id = s.id AND ss.confirmed_by_user = TRUE
     GROUP BY s.id
     ORDER BY required_by_jobs DESC, s.name ASC`,
  );
  res.json({ skills: rows.rows });
});

analyticsRouter.get(
  '/institution',
  requireAuth,
  requireActiveAccount,
  requireRole('institution', 'academician'),
  async (req, res) => {
    const orgId = req.authUser!.organizationId;

    const [orgRes, deptCoverageRes, demandVsCurriculumRes, collaborationRes, employabilityRes] =
      await Promise.all([
        query('SELECT id, name, academic_year, domain FROM organizations WHERE id = $1', [orgId]),
        query(
          `SELECT c.department,
                  COUNT(DISTINCT c.id)::int AS course_count,
                  COUNT(DISTINCT lo.id)::int AS outcome_count,
                  COUNT(DISTINCT CASE WHEN os.review_status = 'confirmed' THEN os.skill_id END)::int AS mapped_skills_count
           FROM courses c
           LEFT JOIN learning_outcomes lo ON lo.course_id = c.id
           LEFT JOIN outcome_skills os ON os.outcome_id = lo.id
           WHERE ($1::uuid IS NULL OR c.institution_id = $1)
           GROUP BY c.department
           ORDER BY c.department ASC`,
          [orgId],
        ),
        query(
          `SELECT s.id, s.name, s.external_id,
                  COUNT(DISTINCT js.job_id)::int AS industry_job_demand,
                  COUNT(DISTINCT CASE WHEN os.review_status = 'confirmed' AND ($1::uuid IS NULL OR c.institution_id = $1) THEN lo.course_id END)::int AS courses_covering,
                  COUNT(DISTINCT CASE WHEN ss.confirmed_by_user AND ($1::uuid IS NULL OR ur.organization_id = $1) THEN ss.student_id END)::int AS students_confirmed
           FROM skills s
           LEFT JOIN job_skills js ON js.skill_id = s.id
           LEFT JOIN outcome_skills os ON os.skill_id = s.id
           LEFT JOIN learning_outcomes lo ON lo.id = os.outcome_id
           LEFT JOIN courses c ON c.id = lo.course_id
           LEFT JOIN student_skills ss ON ss.skill_id = s.id
           LEFT JOIN user_roles ur ON ur.user_id = ss.student_id
           GROUP BY s.id
           HAVING COUNT(DISTINCT js.job_id) > 0 OR COUNT(DISTINCT CASE WHEN $1::uuid IS NULL OR c.institution_id = $1 THEN os.outcome_id END) > 0
           ORDER BY industry_job_demand DESC, s.name ASC`,
          [orgId],
        ),
        query(
          `SELECT opportunity_type, COUNT(*)::int AS count
           FROM jobs
           WHERE status = 'published'
           GROUP BY opportunity_type`,
        ),
        query(
          `SELECT
             (SELECT count(*)::int FROM users u JOIN user_roles ur ON ur.user_id = u.id WHERE ur.role = 'student' AND u.status = 'active' AND ($1::uuid IS NULL OR ur.organization_id = $1)) AS active_students,
             (SELECT count(*)::int FROM applications a JOIN user_roles ur ON ur.user_id = a.student_id WHERE ($1::uuid IS NULL OR ur.organization_id = $1)) AS total_applications,
             (SELECT count(*)::int FROM applications a JOIN user_roles ur ON ur.user_id = a.student_id WHERE a.status IN ('shortlisted', 'selected') AND ($1::uuid IS NULL OR ur.organization_id = $1)) AS shortlisted_or_selected,
             (SELECT COALESCE(ROUND(AVG(a.match_score), 1), 0)::float FROM applications a JOIN user_roles ur ON ur.user_id = a.student_id WHERE a.match_score IS NOT NULL AND ($1::uuid IS NULL OR ur.organization_id = $1)) AS avg_application_match_score`,
          [orgId],
        ),
      ]);

    res.json({
      institution: orgRes.rows[0] ?? null,
      departmentCoverage: deptCoverageRes.rows,
      skillAlignment: demandVsCurriculumRes.rows,
      collaborations: collaborationRes.rows,
      employabilityIndicators: employabilityRes.rows[0],
      metricDefinitions: {
        industry_job_demand: 'Count of active published jobs listing this O*NET skill.',
        courses_covering: 'Count of institution courses with confirmed learning-outcome mappings to this skill.',
        avg_application_match_score: 'Mean recorded job-match score across submitted student applications.',
      },
    });
  },
);

analyticsRouter.get(
  '/institution/export',
  requireAuth,
  requireActiveAccount,
  requireRole('institution', 'academician'),
  async (_req, res) => {
    const rows = await query<{
      name: string;
      external_id: string;
      industry_job_demand: number;
      courses_covering: number;
      students_confirmed: number;
    }>(
      `SELECT s.name, s.external_id,
              COUNT(DISTINCT js.job_id)::int AS industry_job_demand,
              COUNT(DISTINCT CASE WHEN os.review_status = 'confirmed' THEN lo.course_id END)::int AS courses_covering,
              COUNT(DISTINCT CASE WHEN ss.confirmed_by_user THEN ss.student_id END)::int AS students_confirmed
       FROM skills s
       LEFT JOIN job_skills js ON js.skill_id = s.id
       LEFT JOIN outcome_skills os ON os.skill_id = s.id
       LEFT JOIN learning_outcomes lo ON lo.id = os.outcome_id
       LEFT JOIN student_skills ss ON ss.skill_id = s.id
       GROUP BY s.id
       ORDER BY industry_job_demand DESC, s.name ASC`,
    );

    const header = 'ONET_ID,Skill_Name,Industry_Job_Demand,Courses_Covering,Students_Confirmed';
    const lines = rows.rows.map(
      (r) =>
        `"${r.external_id}","${r.name.replace(/"/g, '""')}",${r.industry_job_demand},${r.courses_covering},${r.students_confirmed}`,
    );
    const csv = [header, ...lines].join('\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="skillbridge-institution-report.csv"');
    res.send(csv);
  },
);

analyticsRouter.get(
  '/industry',
  requireAuth,
  requireActiveAccount,
  requireRole('industry'),
  async (req, res) => {
    const orgId = req.authUser!.organizationId;

    const [funnelRes, shortlistRes, matchBucketsRes, missingSkillsRes] = await Promise.all([
      query<{ status: string; count: number }>(
        `SELECT a.status, COUNT(*)::int AS count
         FROM applications a
         JOIN jobs j ON j.id = a.job_id
         WHERE j.organization_id = $1
         GROUP BY a.status`,
        [orgId],
      ),
      query<{ decision: string; count: number }>(
        `SELECT decision, COUNT(*)::int AS count
         FROM shortlists
         WHERE organization_id = $1
         GROUP BY decision`,
        [orgId],
      ),
      query<{ bucket: string; count: number }>(
        `SELECT bucket, COUNT(*)::int AS count FROM (
           SELECT CASE
             WHEN a.match_score >= 85 THEN '85-100%'
             WHEN a.match_score >= 70 THEN '70-84%'
             WHEN a.match_score >= 50 THEN '50-69%'
             ELSE '0-49%'
           END AS bucket
           FROM applications a
           JOIN jobs j ON j.id = a.job_id
           WHERE j.organization_id = $1 AND a.match_score IS NOT NULL
         ) t
         GROUP BY bucket`,
        [orgId],
      ),
      query<{ skill_name: string; external_id: string; missing_count: number }>(
        `SELECT s.name AS skill_name, s.external_id, COUNT(*)::int AS missing_count
         FROM applications a
         JOIN jobs j ON j.id = a.job_id
         JOIN job_skills js ON js.job_id = j.id AND js.requirement_type = 'required'
         JOIN skills s ON s.id = js.skill_id
         LEFT JOIN student_skills ss
           ON ss.student_id = a.student_id AND ss.skill_id = js.skill_id AND ss.confirmed_by_user = TRUE
         WHERE j.organization_id = $1 AND ss.id IS NULL
         GROUP BY s.id
         ORDER BY missing_count DESC, s.name ASC
         LIMIT 6`,
        [orgId],
      ),
    ]);

    res.json({
      applicationFunnel: funnelRes.rows,
      shortlistStats: shortlistRes.rows,
      matchScoreDistribution: matchBucketsRes.rows,
      frequentlyMissingSkills: missingSkillsRes.rows,
    });
  },
);

/**
 * Phase 3: Cross-institution anonymized benchmarking (strictly aggregated, no student PII).
 */
analyticsRouter.get(
  '/benchmarking',
  requireAuth,
  requireActiveAccount,
  requireRole('institution', 'academician'),
  async (_req, res) => {
    const rows = await query(
      `SELECT o.id, o.name AS institution_name, o.academic_year,
              COUNT(DISTINCT c.id)::int AS course_count,
              COUNT(DISTINCT CASE WHEN os.review_status = 'confirmed' THEN os.skill_id END)::int AS confirmed_skills_covered,
              COUNT(DISTINCT CASE WHEN ur.role = 'student' AND u.status = 'active' THEN ur.user_id END)::int AS active_students,
              ROUND(
                COALESCE(
                  COUNT(DISTINCT ss.id)::numeric /
                  NULLIF(COUNT(DISTINCT CASE WHEN ur.role = 'student' AND u.status = 'active' THEN ur.user_id END), 0),
                  0
                ),
                1
              )::float AS avg_confirmed_skills_per_student
       FROM organizations o
       LEFT JOIN courses c ON c.institution_id = o.id
       LEFT JOIN learning_outcomes lo ON lo.course_id = c.id
       LEFT JOIN outcome_skills os ON os.outcome_id = lo.id
       LEFT JOIN user_roles ur ON ur.organization_id = o.id
       LEFT JOIN users u ON u.id = ur.user_id
       LEFT JOIN student_skills ss ON ss.student_id = ur.user_id AND ss.confirmed_by_user = TRUE
       WHERE o.organization_type = 'institution'
       GROUP BY o.id
       ORDER BY confirmed_skills_covered DESC, o.name ASC`,
    );

    res.json({
      benchmarks: rows.rows,
      privacyNotice: 'Benchmarking figures are strictly aggregated per institution; student-level records are never shared across institutions.',
    });
  },
);
