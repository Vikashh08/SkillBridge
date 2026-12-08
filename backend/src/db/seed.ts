import { fileURLToPath } from 'node:url';
import { pool } from './pool.js';
import { ONET_OCCUPATIONS, ONET_SKILLS, ONET_TAXONOMY_VERSION } from './onet-data.js';
import { hashPassword } from '../services/security.js';

export async function seedDatabase(): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // 1. Seed O*NET & SkillBridge catalog skills + learning resources
    const skillIdByExternalId = new Map<string, string>();
    for (const skill of ONET_SKILLS) {
      const taxonomySource = skill.taxonomySource ?? 'O*NET';
      const res = await client.query<{ id: string }>(
        `INSERT INTO skills (name, description, category, skill_group, taxonomy_source, external_id, taxonomy_version, aliases)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (taxonomy_source, external_id) DO UPDATE
           SET name = EXCLUDED.name,
               description = EXCLUDED.description,
               category = EXCLUDED.category,
               skill_group = EXCLUDED.skill_group,
               taxonomy_version = EXCLUDED.taxonomy_version,
               aliases = EXCLUDED.aliases
         RETURNING id`,
        [
          skill.name,
          skill.description,
          skill.category,
          skill.skillGroup,
          taxonomySource,
          skill.externalId,
          ONET_TAXONOMY_VERSION,
          skill.aliases,
        ],
      );
      const skillId = res.rows[0].id;
      skillIdByExternalId.set(skill.externalId, skillId);

      const existingResources = await client.query(
        'SELECT 1 FROM learning_resources WHERE skill_id = $1 LIMIT 1',
        [skillId],
      );
      if (!existingResources.rowCount) {
        for (const r of skill.resources) {
          await client.query(
            `INSERT INTO learning_resources (skill_id, title, provider, url, resource_type, difficulty, estimated_hours)
             VALUES ($1, $2, $3, $4, $5, $6, $7)`,
            [skillId, r.title, r.provider, r.url, r.resourceType, r.difficulty, r.estimatedHours],
          );
        }
      }
    }

    // 2. Seed O*NET occupations and occupation-skill links
    const occIdBySoc = new Map<string, string>();
    for (const occ of ONET_OCCUPATIONS) {
      const res = await client.query<{ id: string }>(
        `INSERT INTO onet_occupations (soc_code, title, description, job_zone, taxonomy_source, taxonomy_version)
         VALUES ($1, $2, $3, $4, 'O*NET', $5)
         ON CONFLICT (soc_code) DO UPDATE
           SET title = EXCLUDED.title,
               description = EXCLUDED.description,
               job_zone = EXCLUDED.job_zone,
               taxonomy_version = EXCLUDED.taxonomy_version
         RETURNING id`,
        [occ.socCode, occ.title, occ.description, occ.jobZone, ONET_TAXONOMY_VERSION],
      );
      const occId = res.rows[0].id;
      occIdBySoc.set(occ.socCode, occId);

      for (const link of occ.skills) {
        const skillId = skillIdByExternalId.get(link.externalId);
        if (!skillId) continue;
        await client.query(
          `INSERT INTO onet_occupation_skills (occupation_id, skill_id, importance, level)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (occupation_id, skill_id) DO UPDATE
             SET importance = EXCLUDED.importance, level = EXCLUDED.level`,
          [occId, skillId, link.importance, link.level],
        );
      }
    }

    // 3. Seed organizations (1 University + 2 Companies)
    const ensureOrg = async (
      name: string,
      type: 'institution' | 'company',
      industry: string,
      description: string,
      domain: string,
      academicYear?: string,
    ): Promise<string> => {
      const found = await client.query<{ id: string }>(
        'SELECT id FROM organizations WHERE name = $1 LIMIT 1',
        [name],
      );
      if (found.rowCount && found.rowCount > 0) return found.rows[0].id;
      const inserted = await client.query<{ id: string }>(
        `INSERT INTO organizations (name, organization_type, industry, description, domain, academic_year)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id`,
        [name, type, industry, description, domain, academicYear ?? null],
      );
      return inserted.rows[0].id;
    };

    const univId = await ensureOrg(
      'State University of Technology',
      'institution',
      'Higher Education',
      'Public research university partnering with regional technology employers on skill-aligned curricula.',
      'stateuniversity.edu',
      '2026-2027',
    );
    const novaId = await ensureOrg(
      'NovaTech Systems',
      'company',
      'Cloud & Enterprise Software',
      'Builds developer platforms, distributed APIs, and applied AI tools for enterprise engineering teams.',
      'novatech.io',
    );
    const dataPulseId = await ensureOrg(
      'DataPulse Analytics',
      'company',
      'Data & AI Consulting',
      'Delivers applied machine learning, data pipelines, and analytics products.',
      'datapulse.ai',
    );

    // 4. Seed users + roles matching Keycloak realm + default scrypt password hash
    const defaultDemoPasswordHash = await hashPassword('SkillBridge123!');
    const ensureUser = async (
      email: string,
      fullName: string,
      role: 'student' | 'industry' | 'academician' | 'institution',
      orgId: string,
      idpId: string,
    ): Promise<string> => {
      const existing = await client.query<{ id: string }>(
        'SELECT id FROM users WHERE email = $1 LIMIT 1',
        [email],
      );
      let userId: string;
      if (existing.rowCount && existing.rowCount > 0) {
        userId = existing.rows[0].id;
        await client.query(
          `UPDATE users
           SET password_hash = COALESCE(password_hash, $1),
               email_verified_at = COALESCE(email_verified_at, NOW())
           WHERE id = $2`,
          [defaultDemoPasswordHash, userId],
        );
      } else {
        const res = await client.query<{ id: string }>(
          `INSERT INTO users (email, full_name, identity_provider_id, password_hash, email_verified_at, status, onboarding_completed)
           VALUES ($1, $2, $3, $4, NOW(), 'active', TRUE)
           RETURNING id`,
          [email, fullName, idpId, defaultDemoPasswordHash],
        );
        userId = res.rows[0].id;
      }

      await client.query(
        `INSERT INTO user_roles (user_id, role, organization_id, approval_status, approved_at)
         VALUES ($1, $2, $3, 'approved', NOW())
         ON CONFLICT (user_id, role) DO NOTHING`,
        [userId, role, orgId],
      );
      return userId;
    };

    const studentId = await ensureUser(
      'maya.patel@stateuniversity.edu',
      'Maya Patel',
      'student',
      univId,
      'oidc-maya-patel',
    );
    const student2Id = await ensureUser(
      'liam.okafor@stateuniversity.edu',
      'Liam Okafor',
      'student',
      univId,
      'oidc-liam-okafor',
    );
    const recruiterId = await ensureUser(
      'alex.rivera@novatech.io',
      'Alex Rivera',
      'industry',
      novaId,
      'oidc-alex-rivera',
    );
    const facultyId = await ensureUser(
      'elena.chen@stateuniversity.edu',
      'Dr. Elena Chen',
      'academician',
      univId,
      'oidc-elena-chen',
    );
    const adminId = await ensureUser(
      'marcus.cole@stateuniversity.edu',
      'Dean Marcus Cole',
      'institution',
      univId,
      'oidc-marcus-cole',
    );

    // Pending approval sample account for Institution Governance testing
    const pendingFaculty = await client.query<{ id: string }>(
      'SELECT id FROM users WHERE email = $1',
      ['priya.nair@stateuniversity.edu'],
    );
    if (!pendingFaculty.rowCount) {
      const pf = await client.query<{ id: string }>(
        `INSERT INTO users (email, full_name, identity_provider_id, status, onboarding_completed)
         VALUES ('priya.nair@stateuniversity.edu', 'Prof. Priya Nair', 'oidc-priya-nair', 'pending_verification', TRUE)
         RETURNING id`,
      );
      await client.query(
        `INSERT INTO user_roles (user_id, role, organization_id, approval_status)
         VALUES ($1, 'academician', $2, 'pending')`,
        [pf.rows[0].id, univId],
      );
    }

    // 5. Seed student profiles, skills, portfolios
    await client.query(
      `INSERT INTO student_profiles (user_id, education, department, program, graduation_year, interests, career_goals, headline, portfolio_visibility)
       VALUES ($1, 'B.S. in Computer Science', 'Computer Science', 'Software Engineering Track', 2027,
               ARRAY['Backend APIs', 'Full-Stack Web', 'Applied AI'],
               'Full-stack or backend software engineering role building reliable cloud applications.',
               'Final-year CS Student · TypeScript, React & PostgreSQL', 'recruiters')
       ON CONFLICT (user_id) DO NOTHING`,
      [studentId],
    );
    await client.query(
      `INSERT INTO student_profiles (user_id, education, department, program, graduation_year, interests, career_goals, headline, portfolio_visibility)
       VALUES ($1, 'B.S. in Data Science', 'Computer Science', 'Data & AI Track', 2027,
               ARRAY['NLP', 'Data Pipelines', 'Analytics'],
               'Junior Data Scientist or ML Engineer working on applied NLP.',
               'Data Science Senior · Python, SQL & NLP', 'applied_recruiters')
       ON CONFLICT (user_id) DO NOTHING`,
      [student2Id],
    );

    const assignStudentSkill = async (
      sid: string,
      extId: string,
      proficiency: string,
      evidenceStatus: string,
      sourcePhrase: string,
      evidenceText: string,
      confirmed = true,
    ) => {
      const skillId = skillIdByExternalId.get(extId);
      if (!skillId) return;
      await client.query(
        `INSERT INTO student_skills (student_id, skill_id, proficiency, evidence_status, source_phrase, confidence, evidence_text, confirmed_by_user)
         VALUES ($1, $2, $3, $4, $5, 0.92, $6, $7)
         ON CONFLICT (student_id, skill_id) DO NOTHING`,
        [sid, skillId, proficiency, evidenceStatus, sourcePhrase, evidenceText, confirmed],
      );
    };

    await assignStudentSkill(
      studentId,
      '2.B.3.e',
      'advanced',
      'project_evidenced',
      'TypeScript & Python application development',
      'Built campus transit REST backend and React client',
    );
    await assignStudentSkill(
      studentId,
      '4.A.2.b.2',
      'intermediate',
      'project_evidenced',
      'React & Tailwind CSS UI design',
      'Designed accessible student dashboard components',
    );
    await assignStudentSkill(
      studentId,
      '4.A.2.a.4',
      'intermediate',
      'self_reported',
      'PostgreSQL schema design & SQL',
      'Coursework project using PostgreSQL 16',
    );
    await assignStudentSkill(
      studentId,
      '4.A.3.b.1',
      'advanced',
      'verified',
      'Git & GitHub workflows',
      'Maintained multi-contributor team repository',
    );
    await assignStudentSkill(
      studentId,
      '2.B.2.i',
      'intermediate',
      'self_reported',
      'Debugging & complex problem solving',
      'Algorithmic coursework & hackathon finalist',
    );
    // An unconfirmed AI-extracted skill waiting for student review
    const testingSkillId = skillIdByExternalId.get('2.B.3.k');
    if (testingSkillId) {
      const existingMap = await client.query(
        `SELECT 1 FROM skill_mappings WHERE entity_type = 'resume' AND entity_id = $1 AND skill_id = $2`,
        [studentId, testingSkillId],
      );
      if (!existingMap.rowCount) {
        await client.query(
          `INSERT INTO skill_mappings (entity_type, entity_id, source_text, evidence_span, skill_id, confidence, review_status, model_version)
           VALUES ('resume', $1, 'Wrote API tests during summer capstone', 'capstone testing suite', $2, 0.74, 'pending_review', 'skillbridge-nlp-v1')`,
          [studentId, testingSkillId],
        );
      }
    }

    await assignStudentSkill(
      student2Id,
      '4.A.2.a.4',
      'advanced',
      'project_evidenced',
      'SQL & exploratory data analysis',
      'Analyzed 100k+ municipal transit records in PostgreSQL',
    );
    await assignStudentSkill(
      student2Id,
      '2.C.4.a',
      'intermediate',
      'project_evidenced',
      'Statistical modeling & cosine similarity',
      'Implemented document clustering pipeline',
    );
    await assignStudentSkill(
      student2Id,
      '2.B.3.e',
      'intermediate',
      'self_reported',
      'Python scripting & FastAPI',
      'Course lab work',
    );

    await client.query(
      `INSERT INTO portfolios (student_id, title, summary, projects_json, visibility)
       VALUES ($1, 'Maya Patel — Software Engineering Portfolio',
               'Selected full-stack web engineering and database systems projects.',
               $2::jsonb, 'recruiters')
       ON CONFLICT (student_id) DO NOTHING`,
      [
        studentId,
        JSON.stringify([
          {
            id: 'proj-1',
            title: 'Campus Transit Live Tracker',
            description: 'Full-stack React + Node.js application tracking shuttle routes with PostgreSQL spatial queries.',
            technologies: ['React', 'TypeScript', 'Node.js', 'PostgreSQL'],
            repositoryUrl: 'https://github.com/example/campus-transit',
            outcome: 'Used by 450+ students during spring pilot.',
          },
          {
            id: 'proj-2',
            title: 'StudyGroup Matcher',
            description: 'Course-matching web platform built with accessible Tailwind UI components.',
            technologies: ['React', 'Tailwind CSS', 'REST API'],
            repositoryUrl: 'https://github.com/example/studygroup-matcher',
            outcome: 'Top 5 finish at University Hackathon.',
          },
        ]),
      ],
    );

    // 6. Seed jobs & internships + job_skills
    const existingJobs = await client.query('SELECT count(*)::int AS cnt FROM jobs');
    if ((existingJobs.rows[0]?.cnt ?? 0) === 0) {
      const sweOccId = occIdBySoc.get('15-1252.00') ?? null;
      const dsOccId = occIdBySoc.get('15-2051.00') ?? null;
      const secOccId = occIdBySoc.get('15-1212.00') ?? null;

      const j1 = await client.query<{ id: string }>(
        `INSERT INTO jobs (organization_id, posted_by, title, description, opportunity_type, location, work_mode, eligibility, target_occupation_id, status, deadline)
         VALUES ($1, $2, 'Junior Full-Stack Software Engineer',
                 'Build secure REST APIs, React TypeScript interfaces, PostgreSQL schemas, and automated tests in an agile engineering team.',
                 'full_time', 'Austin, TX', 'hybrid', 'B.S. in Computer Science or equivalent portfolio', $3, 'published', CURRENT_DATE + INTERVAL '45 days')
         RETURNING id`,
        [novaId, recruiterId, sweOccId],
      );
      const j2 = await client.query<{ id: string }>(
        `INSERT INTO jobs (organization_id, posted_by, title, description, opportunity_type, location, work_mode, duration, eligibility, target_occupation_id, status, deadline)
         VALUES ($1, $2, 'Software Engineering Summer Intern — API & Cloud Platform',
                 '12-week paid internship focused on containerized backend services, API integration, automated testing, and OAuth security.',
                 'internship', 'Remote', 'remote', '12 weeks', 'Rising seniors in CS / Engineering', $3, 'published', CURRENT_DATE + INTERVAL '30 days')
         RETURNING id`,
        [novaId, recruiterId, sweOccId],
      );
      const j3 = await client.query<{ id: string }>(
        `INSERT INTO jobs (organization_id, posted_by, title, description, opportunity_type, location, work_mode, duration, eligibility, target_occupation_id, status, deadline)
         VALUES ($1, $2, 'Applied NLP & Data Science Intern',
                 'Analyze structured job and curriculum text using Python, SQL, statistical modeling, and vector similarity.',
                 'internship', 'Boston, MA', 'hybrid', '10 weeks', 'Data Science / CS undergraduates or graduates', $3, 'published', CURRENT_DATE + INTERVAL '35 days')
         RETURNING id`,
        [dataPulseId, recruiterId, dsOccId],
      );
      const j4 = await client.query<{ id: string }>(
        `INSERT INTO jobs (organization_id, posted_by, title, description, opportunity_type, location, work_mode, duration, eligibility, target_occupation_id, status, deadline)
         VALUES ($1, $2, 'Industry Capstone: Zero-Trust OIDC Portal Audit',
                 'Industry-sponsored student team project evaluating RBAC, OAuth 2.0/OIDC security flows, and automated security testing.',
                 'sponsored_project', 'State University Campus', 'hybrid', '1 semester', 'Senior CS Capstone Teams', $3, 'published', CURRENT_DATE + INTERVAL '60 days')
         RETURNING id`,
        [novaId, recruiterId, secOccId],
      );

      const addJobSkill = async (
        jobId: string,
        extId: string,
        reqType: 'required' | 'preferred',
        importance: number,
        phrase: string,
      ) => {
        const skillId = skillIdByExternalId.get(extId);
        if (!skillId) return;
        await client.query(
          `INSERT INTO job_skills (job_id, skill_id, requirement_type, importance, expected_proficiency, source_phrase)
           VALUES ($1, $2, $3, $4, 'intermediate', $5)
           ON CONFLICT (job_id, skill_id) DO NOTHING`,
          [jobId, skillId, reqType, importance, phrase],
        );
      };

      // Job 1: Junior Full-Stack Software Engineer
      await addJobSkill(j1.rows[0].id, '2.B.3.e', 'required', 1.0, 'TypeScript / Node.js / Python programming');
      await addJobSkill(j1.rows[0].id, '2.B.3.b', 'required', 0.9, 'REST API systems analysis and design');
      await addJobSkill(j1.rows[0].id, '4.A.2.a.4', 'required', 0.85, 'PostgreSQL & relational data modeling');
      await addJobSkill(j1.rows[0].id, '2.B.3.k', 'required', 0.8, 'Automated unit and integration testing');
      await addJobSkill(j1.rows[0].id, '4.A.2.b.2', 'preferred', 0.7, 'React & accessible UI design');
      await addJobSkill(j1.rows[0].id, '2.C.9.a', 'preferred', 0.75, 'OAuth 2.0 / RBAC security awareness');

      // Job 2: SWE Intern
      await addJobSkill(j2.rows[0].id, '2.B.3.e', 'required', 1.0, 'Software programming');
      await addJobSkill(j2.rows[0].id, '2.B.3.b', 'required', 0.85, 'API integration & systems analysis');
      await addJobSkill(j2.rows[0].id, '2.B.3.k', 'required', 0.8, 'Automated testing');
      await addJobSkill(j2.rows[0].id, '2.C.3.a', 'preferred', 0.7, 'Docker & container tooling');
      await addJobSkill(j2.rows[0].id, '4.A.3.b.1', 'preferred', 0.6, 'Git version control');

      // Job 3: Applied NLP Intern
      await addJobSkill(j3.rows[0].id, '4.A.2.a.4', 'required', 1.0, 'SQL & data analysis');
      await addJobSkill(j3.rows[0].id, '2.C.4.a', 'required', 0.95, 'Statistics, embeddings & cosine similarity');
      await addJobSkill(j3.rows[0].id, '2.B.3.e', 'required', 0.9, 'Python programming');
      await addJobSkill(j3.rows[0].id, '2.B.1.c', 'preferred', 0.65, 'Technical reporting');

      // Job 4: Capstone
      await addJobSkill(j4.rows[0].id, '2.C.9.a', 'required', 1.0, 'OIDC & OWASP access control');
      await addJobSkill(j4.rows[0].id, '2.B.3.k', 'required', 0.85, 'Security & integration testing');
      await addJobSkill(j4.rows[0].id, '2.B.1.a', 'preferred', 0.6, 'Team collaboration');

      // Sample application from Maya to SWE Intern
      await client.query(
        `INSERT INTO applications (student_id, job_id, status, cover_note, match_score)
         VALUES ($1, $2, 'submitted', 'Excited to apply my React, Node.js, and PostgreSQL experience from Campus Transit.', 74.50)
         ON CONFLICT (student_id, job_id) DO NOTHING`,
        [studentId, j2.rows[0].id],
      );
    }

    // 7. Seed Academic Courses, Learning Outcomes, and Curriculum Mappings
    const existingCourses = await client.query('SELECT count(*)::int AS cnt FROM courses');
    if ((existingCourses.rows[0]?.cnt ?? 0) === 0) {
      const c1 = await client.query<{ id: string }>(
        `INSERT INTO courses (institution_id, created_by, code, name, department, program, semester, description)
         VALUES ($1, $2, 'CS-310', 'Web Systems & API Architecture', 'Computer Science', 'B.S. Computer Science', 'Fall 2026',
                 'Covers full-stack web applications, REST API design, relational databases, and automated testing.')
         RETURNING id`,
        [univId, facultyId],
      );
      const c2 = await client.query<{ id: string }>(
        `INSERT INTO courses (institution_id, created_by, code, name, department, program, semester, description)
         VALUES ($1, $2, 'CS-340', 'Database Management & Data Analytics', 'Computer Science', 'B.S. Computer Science', 'Spring 2027',
                 'Relational schema design, indexing, SQL optimization, and analytical data workflows.')
         RETURNING id`,
        [univId, facultyId],
      );
      const c3 = await client.query<{ id: string }>(
        `INSERT INTO courses (institution_id, created_by, code, name, department, program, semester, description)
         VALUES ($1, $2, 'DS-220', 'Applied Statistical Learning & NLP', 'Data Science', 'B.S. Data Science', 'Fall 2026',
                 'Introduces statistical inference, vector representations, and text similarity evaluation.')
         RETURNING id`,
        [univId, facultyId],
      );

      const addOutcome = async (
        courseId: string,
        code: string,
        description: string,
        skillLinks: Array<{ extId: string; level: string; status: string }>,
      ) => {
        const lo = await client.query<{ id: string }>(
          `INSERT INTO learning_outcomes (course_id, code, description) VALUES ($1, $2, $3) RETURNING id`,
          [courseId, code, description],
        );
        for (const link of skillLinks) {
          const skillId = skillIdByExternalId.get(link.extId);
          if (!skillId) continue;
          await client.query(
            `INSERT INTO outcome_skills (outcome_id, skill_id, coverage_level, confidence, review_status, reviewed_by)
             VALUES ($1, $2, $3, 0.90, $4, $5)
             ON CONFLICT (outcome_id, skill_id) DO NOTHING`,
            [lo.rows[0].id, skillId, link.level, link.status, link.status === 'confirmed' ? facultyId : null],
          );
        }
      };

      await addOutcome(
        c1.rows[0].id,
        'LO-1',
        'Design and implement modular REST APIs with structured validation and error handling.',
        [
          { extId: '2.B.3.e', level: 'assessed', status: 'confirmed' },
          { extId: '2.B.3.b', level: 'practiced', status: 'confirmed' },
        ],
      );
      await addOutcome(
        c1.rows[0].id,
        'LO-2',
        'Build accessible client interfaces and verify behavior with automated integration tests.',
        [
          { extId: '4.A.2.b.2', level: 'practiced', status: 'confirmed' },
          { extId: '2.B.3.k', level: 'introduced', status: 'pending_review' },
        ],
      );
      await addOutcome(
        c2.rows[0].id,
        'LO-1',
        'Model normalized relational databases and write analytical SQL queries.',
        [
          { extId: '4.A.2.a.4', level: 'assessed', status: 'confirmed' },
          { extId: '2.B.2.i', level: 'practiced', status: 'confirmed' },
        ],
      );
      await addOutcome(
        c3.rows[0].id,
        'LO-1',
        'Evaluate text embeddings, cosine similarity, and precision/recall metrics.',
        [
          { extId: '2.C.4.a', level: 'assessed', status: 'confirmed' },
          { extId: '4.A.2.a.4', level: 'practiced', status: 'confirmed' },
        ],
      );
    }

    // 8. Seed initial audit log entry
    const existingLogs = await client.query('SELECT count(*)::int AS cnt FROM audit_logs');
    if ((existingLogs.rows[0]?.cnt ?? 0) === 0) {
      await client.query(
        `INSERT INTO audit_logs (actor_id, actor_role, action, resource_type, resource_id, metadata_json)
         VALUES ($1, 'institution', 'SEED_INITIALIZED', 'system', 'skillbridge-mvp', '{"taxonomyVersion":"29.1"}'::jsonb)`,
        [adminId],
      );
    }

    // 9. Seed Phase 2 sample guest lecture collaboration & notifications
    const existingGuestLecture = await client.query(
      "SELECT 1 FROM jobs WHERE opportunity_type = 'guest_lecture' LIMIT 1",
    );
    if (!existingGuestLecture.rowCount) {
      await client.query(
        `INSERT INTO jobs (organization_id, posted_by, title, description, opportunity_type, location, work_mode, duration, eligibility, status, deadline)
         VALUES ($1, $2, 'Guest Lecture: Production REST APIs & OAuth 2.0 Security',
                 'Technical session for CS-310 students covering real-world API versioning, rate limiting, and OIDC threat modeling.',
                 'guest_lecture', 'State University Hall 204', 'onsite', '90 minutes', 'CS-310 & Senior Undergraduates', 'published', CURRENT_DATE + INTERVAL '21 days')`,
        [novaId, recruiterId],
      );
    }

    const existingNotifs = await client.query('SELECT count(*)::int AS cnt FROM notifications');
    if ((existingNotifs.rows[0]?.cnt ?? 0) === 0) {
      await client.query(
        `INSERT INTO notifications (user_id, category, title, message, link)
         VALUES
           ($1, 'profile', '1 Extracted Skill Awaits Review', 'Review your pending resume extraction for Quality Control Analysis in My Skills.', '/student/skills'),
           ($2, 'application', 'New Application Received', 'Maya Patel applied to Software Engineering Summer Intern — API & Cloud Platform.', '/industry/jobs'),
           ($3, 'governance', '1 Privileged Role Request Pending', 'Prof. Priya Nair requested Academician verification in Access & Governance.', '/institution/governance')`,
        [studentId, recruiterId, adminId],
      );
    }

    // 10. Seed Phase 3 multi-institution benchmarking partner, integrations & pending credential
    const metroId = await ensureOrg(
      'Metro Institute of Applied Sciences',
      'institution',
      'Higher Education',
      'Applied engineering and data sciences institute participating in SkillBridge cross-institution benchmarking.',
      'metroinstitute.edu',
      '2026-2027',
    );
    const metroAdminId = await ensureUser(
      'director.sato@metroinstitute.edu',
      'Dr. Kenji Sato',
      'institution',
      metroId,
      'oidc-kenji-sato',
    );
    const metroStudentId = await ensureUser(
      'aria.gomez@metroinstitute.edu',
      'Aria Gomez',
      'student',
      metroId,
      'oidc-aria-gomez',
    );
    await client.query(
      `INSERT INTO student_profiles (user_id, education, department, program, graduation_year, headline, portfolio_visibility)
       VALUES ($1, 'B.S. Software Systems', 'Engineering', 'Cloud Systems', 2027, 'Cloud & Security Student', 'recruiters')
       ON CONFLICT (user_id) DO NOTHING`,
      [metroStudentId],
    );
    await assignStudentSkill(metroStudentId, '2.B.3.e', 'intermediate', 'project_evidenced', 'Python & Go services', 'Capstone microservice');
    await assignStudentSkill(metroStudentId, '2.C.3.a', 'intermediate', 'verified', 'Docker & Linux', 'Lab credential');

    const metroCourse = await client.query('SELECT 1 FROM courses WHERE institution_id = $1 LIMIT 1', [metroId]);
    if (!metroCourse.rowCount) {
      const mc = await client.query<{ id: string }>(
        `INSERT INTO courses (institution_id, created_by, code, name, department, program, semester, description)
         VALUES ($1, $2, 'ENG-305', 'Cloud & Security Foundations', 'Engineering', 'B.S. Software Systems', 'Fall 2026', 'Containerization, OIDC security, and automated testing.')
         RETURNING id`,
        [metroId, metroAdminId],
      );
      const mlo = await client.query<{ id: string }>(
        `INSERT INTO learning_outcomes (course_id, code, description) VALUES ($1, 'LO-1', 'Deploy containerized services with OAuth access controls.') RETURNING id`,
        [mc.rows[0].id],
      );
      for (const extId of ['2.C.3.a', '2.C.9.a']) {
        const sid = skillIdByExternalId.get(extId);
        if (sid) {
          await client.query(
            `INSERT INTO outcome_skills (outcome_id, skill_id, coverage_level, confidence, review_status, reviewed_by)
             VALUES ($1, $2, 'assessed', 0.95, 'confirmed', $3) ON CONFLICT (outcome_id, skill_id) DO NOTHING`,
            [mlo.rows[0].id, sid, metroAdminId],
          );
        }
      }
    }

    await client.query(
      `INSERT INTO learning_platform_integrations (organization_id, provider_name, integration_type, endpoint_url, status, last_synced_at)
       VALUES
         ($1, 'Moodle LMS (LTI 1.3)', 'lti_1_3', 'https://lms.stateuniversity.edu/lti', 'active', NOW()),
         ($1, 'Coursera Campus Sync', 'rest_api', 'https://api.coursera.org/api/businesses.v1', 'active', NOW() - INTERVAL '2 days')
       ON CONFLICT (organization_id, provider_name) DO NOTHING`,
      [univId],
    );

    const existingExtCred = await client.query(
      'SELECT 1 FROM external_credential_syncs WHERE student_id = $1 LIMIT 1',
      [studentId],
    );
    if (!existingExtCred.rowCount) {
      const integ = await client.query<{ id: string }>(
        'SELECT id FROM learning_platform_integrations WHERE organization_id = $1 LIMIT 1',
        [univId],
      );
      const apiSkillId = skillIdByExternalId.get('2.B.3.b') ?? null;
      if (integ.rowCount) {
        await client.query(
          `INSERT INTO external_credential_syncs (student_id, integration_id, external_course_title, mapped_skill_id, credential_code, verified)
           VALUES ($1, $2, 'REST API Design & Automated Verification', $3, 'MOODLE-CS310-2026', TRUE)
           ON CONFLICT (student_id, integration_id, credential_code) DO NOTHING`,
          [studentId, integ.rows[0].id, apiSkillId],
        );
      }
    }

    const existingDocs = await client.query('SELECT count(*)::int AS cnt FROM documents');
    if ((existingDocs.rows[0]?.cnt ?? 0) === 0) {
      await client.query(
        `INSERT INTO documents (owner_id, document_type, original_filename, storage_key, mime_type, file_size_bytes, verification_status, visibility, sha256_digest)
         VALUES ($1, 'certificate', 'PostgreSQL-Performance-Certificate.pdf', 'seed-cert-postgres.pdf', 'application/pdf', 184320, 'pending', 'recruiters', 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855')`,
        [studentId],
      );
    }

    // 11. Seed Section 2 Student Portal records for Maya Patel
    await client.query(
      `UPDATE student_profiles
       SET location = COALESCE(location, 'Austin, TX'),
           linkedin_url = COALESCE(linkedin_url, 'https://linkedin.com/in/mayapatel-dev'),
           github_url = COALESCE(github_url, 'https://github.com/mayapatel-dev'),
           portfolio_url = COALESCE(portfolio_url, 'https://mayapatel.dev')
       WHERE user_id = $1`,
      [studentId],
    );

    const existingEdu = await client.query('SELECT 1 FROM education_records WHERE student_id = $1 LIMIT 1', [studentId]);
    if (!existingEdu.rowCount) {
      await client.query(
        `INSERT INTO education_records (student_id, institution_name, degree, branch, start_year, graduation_year, current_semester, cgpa)
         VALUES ($1, 'State University of Technology', 'B.S. in Computer Science', 'Software Engineering', 2023, 2027, 7, 8.75)`,
        [studentId],
      );
    }

    const existingProj = await client.query('SELECT 1 FROM student_projects WHERE student_id = $1 LIMIT 1', [studentId]);
    if (!existingProj.rowCount) {
      const p1 = await client.query<{ id: string }>(
        `INSERT INTO student_projects (student_id, title, category, description, github_url, live_url, individual_contribution, outcome, visibility)
         VALUES ($1, 'Campus Transit Live Tracker', 'Full-Stack Web',
                 'Full-stack React + Node.js application tracking shuttle routes with PostgreSQL queries.',
                 'https://github.com/example/campus-transit', 'https://transit.stateuniversity.edu',
                 'Designed PostgreSQL schema, REST endpoints, and React UI.', 'Used by 450+ students during spring pilot.', 'recruiters')
         RETURNING id`,
        [studentId],
      );
      const progId = skillIdByExternalId.get('2.B.3.e');
      const dbId = skillIdByExternalId.get('4.A.2.a.4');
      const uiId = skillIdByExternalId.get('4.A.2.b.2');
      for (const sid of [progId, dbId, uiId]) {
        if (sid) {
          await client.query('INSERT INTO project_skills (project_id, skill_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [p1.rows[0].id, sid]);
          await client.query(
            `INSERT INTO skill_evidence (student_id, skill_id, evidence_type, reference_id, reference_title, reference_url, verified_status)
             VALUES ($1, $2, 'project', $3, 'Campus Transit Live Tracker', 'https://github.com/example/campus-transit', 'evidence_attached')`,
            [studentId, sid, p1.rows[0].id],
          );
        }
      }
    }

    const existingCert = await client.query('SELECT 1 FROM student_certifications WHERE student_id = $1 LIMIT 1', [studentId]);
    if (!existingCert.rowCount) {
      await client.query(
        `INSERT INTO student_certifications (student_id, title, issuing_organization, issue_date, credential_id, credential_url, verification_status)
         VALUES ($1, 'PostgreSQL Relational Modeling & Query Tuning', 'PostgreSQL Training Group', CURRENT_DATE - INTERVAL '90 days', 'PG-2026-8812', 'https://example.edu/verify/PG-2026-8812', 'verified')`,
        [studentId],
      );
    }

    const existingAch = await client.query('SELECT 1 FROM student_achievements WHERE student_id = $1 LIMIT 1', [studentId]);
    if (!existingAch.rowCount) {
      await client.query(
        `INSERT INTO student_achievements (student_id, title, category, organizer, achieved_date, description)
         VALUES ($1, 'Top 5 Finalist — State University Annual Hackathon', 'hackathon', 'State University CS Society', CURRENT_DATE - INTERVAL '60 days', 'Built StudyGroup Matcher in 24 hours with accessible Tailwind UI.')`,
        [studentId],
      );
    }

    await client.query(
      `INSERT INTO career_preferences (student_id, target_roles, preferred_industries, preferred_locations, work_preference, employment_types)
       VALUES ($1, ARRAY['Full-Stack Software Engineer', 'Backend Developer'], ARRAY['Cloud & Enterprise Software', 'FinTech'], ARRAY['Austin, TX', 'Remote'], 'hybrid', ARRAY['Internship', 'Full-Time'])
       ON CONFLICT (student_id) DO NOTHING`,
      [studentId],
    );

    await client.query('COMMIT');
    console.log('Seed data applied successfully.');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  seedDatabase()
    .then(() => pool.end())
    .catch((err) => {
      console.error('Seeding failed:', err);
      process.exit(1);
    });
}
