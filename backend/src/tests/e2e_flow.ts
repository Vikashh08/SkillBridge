/**
 * Live End-to-End Flow Verification for Section 1 (Auth & RBAC) and Section 2 (Student Portal).
 * Run with the Docker Compose stack up: npm run test:e2e
 */
import assert from 'node:assert/strict';
import { findQuizAnswerTextByPrompt } from '../services/skillQuizBank.js';

const BASE = process.env.E2E_API_URL ?? 'http://localhost:4000';

async function req(path: string, init: RequestInit = {}, token?: string) {
  const headers: Record<string, string> = {
    ...(init.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
    ...((init.headers as Record<string, string>) ?? {}),
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE}${path}`, { ...init, headers });
  const text = await res.text();
  let json: Record<string, unknown> = {};
  try {
    json = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    // non-json
  }
  return { status: res.status, json, text };
}

async function run() {
  const suffix = Date.now();
  const studentEmail = `rahul.${suffix}@stateuniversity.edu`;
  const password = 'SecurePass123!';

  console.log('1. Testing Section 1: Register -> Email Verification Gate -> Login...');
  const reg = await req('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      fullName: 'Rahul Sharma',
      email: studentEmail,
      password,
      phone: '9876543210',
      role: 'student',
      organizationName: 'State University of Technology',
      education: 'B.Tech Computer Science',
      graduationYear: 2027,
    }),
  });
  assert.equal(reg.status, 201, `Register failed: ${reg.text}`);
  const verifyUrl = String(reg.json.devVerificationUrl ?? '');
  assert.ok(verifyUrl.includes('token='), 'Expected devVerificationUrl');
  const verifyToken = new URL(verifyUrl).searchParams.get('token')!;

  // Login BEFORE verifying email must fail with 403
  const preVerifyLogin = await req('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: studentEmail, password }),
  });
  assert.equal(preVerifyLogin.status, 403, 'Expected 403 before email verification');
  assert.equal(preVerifyLogin.json.code, 'EMAIL_NOT_VERIFIED');

  // Verify email
  const verified = await req('/api/auth/verify-email', {
    method: 'POST',
    body: JSON.stringify({ token: verifyToken }),
  });
  assert.equal(verified.status, 200);

  // Login AFTER verifying email succeeds
  const login = await req('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: studentEmail, password }),
  });
  assert.equal(login.status, 200, `Login failed: ${login.text}`);
  const rahulToken = String(login.json.token);

  console.log('2. Testing Privileged Pending Verification & Cross-Role 403...');
  const privReg = await req('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      fullName: 'Beta Recruiter',
      email: `recruiter.${suffix}@betacorp.io`,
      password,
      role: 'industry',
      organizationName: `BetaCorp ${suffix}`,
    }),
  });
  assert.equal(privReg.status, 201);
  const privToken = String(privReg.json.token);
  const blockedJob = await req(
    '/api/jobs',
    { method: 'POST', body: JSON.stringify({ title: 'Test', description: 'Test job description' }) },
    privToken,
  );
  assert.equal(blockedJob.status, 403);

  // Student cross-role 403
  const studentAdminTry = await req('/api/admin/audit-logs', {}, rahulToken);
  assert.equal(studentAdminTry.status, 403);

  console.log('3. Testing Cross-Institution Admin Isolation...');
  const metroLogin = await req('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({
      email: 'director.sato@metroinstitute.edu',
      password: 'SkillBridge123!',
    }),
  });
  assert.equal(metroLogin.status, 200);
  const metroToken = String(metroLogin.json.token);
  const metroUsers = await req('/api/admin/users', {}, metroToken);
  assert.equal(metroUsers.status, 200);
  const usersList = (metroUsers.json.users as Array<{ email: string }>) ?? [];
  assert.ok(
    !usersList.some((u) => u.email === 'maya.patel@stateuniversity.edu'),
    'Metro admin must NOT see State University users',
  );

  console.log('4. Testing Section 2 Student Portal Flow...');
  const profUpdate = await req(
    '/api/students/me/profile',
    {
      method: 'PUT',
      body: JSON.stringify({
        location: 'Punjab, India',
        githubUrl: 'https://github.com/rahul-test',
        headline: 'B.Tech CS · Python, React & PostgreSQL',
        careerGoals: 'Full-Stack Developer building resilient cloud APIs',
      }),
    },
    rahulToken,
  );
  assert.equal(profUpdate.status, 200);

  const eduRes = await req(
    '/api/students/me/education',
    {
      method: 'POST',
      body: JSON.stringify({
        institutionName: 'State University of Technology',
        degree: 'B.Tech Computer Science',
        branch: 'CSE',
        graduationYear: 2027,
        currentSemester: 6,
        cgpa: 8.6,
      }),
    },
    rahulToken,
  );
  assert.equal(eduRes.status, 201);

  const skillsList = await req('/api/onet/skills', {}, rahulToken);
  const onetSkills = skillsList.json.skills as Array<{ id: string }>;
  const addedSkill = await req(
    '/api/students/me/skills',
    {
      method: 'POST',
      body: JSON.stringify({
        skillId: onetSkills[0].id,
        proficiency: 'elementary',
        experienceMonths: 8,
        evidenceStatus: 'self_reported',
      }),
    },
    rahulToken,
  );
  assert.equal(addedSkill.status, 201);
  assert.ok(Array.isArray(addedSkill.json.relatedSuggestions), 'Expected relatedSuggestions');
  await req(
    '/api/students/me/skills',
    { method: 'POST', body: JSON.stringify({ skillId: onetSkills[1].id, proficiency: 'intermediate', experienceMonths: 6 }) },
    rahulToken,
  );
  await req(
    '/api/students/me/skills',
    { method: 'POST', body: JSON.stringify({ skillId: onetSkills[2].id, proficiency: 'advanced', experienceMonths: 12 }) },
    rahulToken,
  );

  const projRes = await req(
    '/api/students/me/projects',
    {
      method: 'POST',
      body: JSON.stringify({
        title: 'SkillBridge Demo Project',
        description: 'Built REST APIs using Node.js and PostgreSQL.',
        githubUrl: 'https://github.com/example/demo',
        skillIds: [onetSkills[0].id],
      }),
    },
    rahulToken,
  );
  assert.equal(projRes.status, 201);
  const createdProjectId = (projRes.json.project as { id: string }).id;

  const certRes = await req(
    '/api/students/me/certifications',
    {
      method: 'POST',
      body: JSON.stringify({
        title: 'Database Systems Certificate',
        issuingOrganization: 'OpenCourse',
        credentialId: 'DB-101',
      }),
    },
    rahulToken,
  );
  assert.equal(certRes.status, 201);

  const achRes = await req(
    '/api/students/me/achievements',
    {
      method: 'POST',
      body: JSON.stringify({ title: 'Campus Coding Winner', category: 'competition' }),
    },
    rahulToken,
  );
  assert.equal(achRes.status, 201);

  const prefRes = await req(
    '/api/students/me/career-preferences',
    {
      method: 'PUT',
      body: JSON.stringify({
        targetRoles: ['Backend Developer'],
        preferredIndustries: ['Software'],
        workPreference: 'hybrid',
      }),
    },
    rahulToken,
  );
  assert.equal(prefRes.status, 200);

  // Resume upload + AI analysis + delete
  const fd = new FormData();
  fd.append(
    'file',
    new Blob(['Experienced in Python, TypeScript, REST APIs, PostgreSQL, and automated testing.'], {
      type: 'text/plain',
    }),
    'rahul-resume.txt',
  );
  const resUpload = await req('/api/students/me/resumes', { method: 'POST', body: fd }, rahulToken);
  assert.equal(resUpload.status, 201, `Resume upload failed: ${resUpload.text}`);
  const resumeId = (resUpload.json.document as { id: string }).id;
  assert.ok(((resUpload.json.proposedSkills as unknown[]) ?? []).length > 0, 'Expected proposedSkills');

  const aiRun = await req(`/api/ai/resume-analysis/${resumeId}`, { method: 'POST' }, rahulToken);
  assert.equal(aiRun.status, 200);

  // Cross-student isolation: Maya cannot access Rahul's resume or delete Rahul's project
  const mayaLogin = await req('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'maya.patel@stateuniversity.edu', password: 'SkillBridge123!' }),
  });
  const mayaToken = String(mayaLogin.json.token);
  const crossResume = await req(`/api/ai/resume-analysis/${resumeId}`, {}, mayaToken);
  assert.equal(crossResume.status, 404, 'Another student must not access Rahul resume');
  const crossProjDel = await req(`/api/students/me/projects/${createdProjectId}`, { method: 'DELETE' }, mayaToken);
  assert.equal(crossProjDel.status, 404, 'Another student must not delete Rahul project');

  const dash = await req('/api/students/me/dashboard', {}, rahulToken);
  assert.equal(dash.status, 200);
  assert.ok(((dash.json.metrics as { profileCompletionPct: number }).profileCompletionPct) >= 80);
  assert.ok(Boolean(dash.json.roleReadiness), 'Expected roleReadiness on dashboard');

  // Verify extended 10-subsection endpoints
  const previewRes = await req('/api/students/me/profile-preview', {}, rahulToken);
  assert.equal(previewRes.status, 200);

  const dupCert = await req(
    '/api/students/me/certifications',
    {
      method: 'POST',
      body: JSON.stringify({
        title: 'Database Systems Certificate',
        issuingOrganization: 'OpenCourse',
        credentialId: 'DB-101',
      }),
    },
    rahulToken,
  );
  assert.equal(dupCert.status, 409, 'Duplicate cert should return 409');

  const sportsAch = await req(
    '/api/students/me/achievements',
    {
      method: 'POST',
      body: JSON.stringify({ title: 'Inter-College Varsity Athletics', category: 'sports' }),
    },
    rahulToken,
  );
  assert.equal(sportsAch.status, 201);

  const aiDesc = await req(
    '/api/students/me/projects/ai-description',
    { method: 'POST', body: JSON.stringify({ title: 'SkillBridge', technologies: ['React', 'Node.js'] }) },
    rahulToken,
  );
  assert.equal(aiDesc.status, 200);

  const ghImport = await req(
    '/api/students/me/projects/github-import',
    { method: 'POST', body: JSON.stringify({ repoUrl: 'https://github.com/example/react-node-portal' }) },
    rahulToken,
  );
  assert.equal(ghImport.status, 200);

  const explorer = await req('/api/students/me/career-explorer', {}, rahulToken);
  assert.equal(explorer.status, 200);
  assert.ok(((explorer.json.recommendations as unknown[]) ?? []).length > 0);

  const verSummary = await req('/api/students/me/verification', {}, rahulToken);
  assert.equal(verSummary.status, 200);

  const asmtGet = await req(`/api/students/me/assessments/${onetSkills[0].id}`, {}, rahulToken);
  assert.equal(asmtGet.status, 200);
  const quizQuestions = asmtGet.json.questions as Array<{ id: string; prompt: string; options: string[] }>;
  const quizSessionId = asmtGet.json.sessionId as string;
  assert.ok(quizSessionId, 'Expected server-issued proctored sessionId');
  assert.equal(quizQuestions.length, 6, 'Expected 6 randomized questions per attempt');
  assert.equal('correctIndex' in quizQuestions[0], false, 'Correct answers must not leak to client');

  // Verify missing sessionId is rejected
  const noSessPost = await req(
    `/api/students/me/assessments/${onetSkills[0].id}`,
    { method: 'POST', body: JSON.stringify({ answers: {} }) },
    rahulToken,
  );
  assert.equal(noSessPost.status, 400);

  const solvedAnswers: Record<string, number> = {};
  for (const item of quizQuestions) {
    const expectedText = findQuizAnswerTextByPrompt(item.prompt);
    const idx = expectedText ? item.options.indexOf(expectedText) : 0;
    solvedAnswers[item.id] = idx >= 0 ? idx : 0;
  }

  const asmtPost = await req(
    `/api/students/me/assessments/${onetSkills[0].id}`,
    { method: 'POST', body: JSON.stringify({ sessionId: quizSessionId, answers: solvedAnswers }) },
    rahulToken,
  );
  assert.equal(asmtPost.status, 201);
  assert.equal(asmtPost.json.passed, true);
  assert.equal(asmtPost.json.integrityStatus, 'clean');

  // Replay protection: reusing the same sessionId must return 409
  const replayPost = await req(
    `/api/students/me/assessments/${onetSkills[0].id}`,
    { method: 'POST', body: JSON.stringify({ sessionId: quizSessionId, answers: solvedAnswers }) },
    rahulToken,
  );
  assert.equal(replayPost.status, 409);

  // Anti-cheat proctoring test on skill[1]: 3 tab-switch violations invalidate + trigger cooldown
  const cheatGet = await req(`/api/students/me/assessments/${onetSkills[1].id}`, {}, rahulToken);
  assert.equal(cheatGet.status, 200);
  const cheatSessionId = cheatGet.json.sessionId as string;
  for (let v = 0; v < 2; v += 1) {
    const tel = await req(
      `/api/students/me/assessments/${onetSkills[1].id}/telemetry`,
      { method: 'POST', body: JSON.stringify({ sessionId: cheatSessionId, eventType: 'tab_switch' }) },
      rahulToken,
    );
    assert.equal(tel.json.invalidated, false);
  }
  const tel3 = await req(
    `/api/students/me/assessments/${onetSkills[1].id}/telemetry`,
    { method: 'POST', body: JSON.stringify({ sessionId: cheatSessionId, eventType: 'tab_switch' }) },
    rahulToken,
  );
  assert.equal(tel3.json.invalidated, true);

  const cooldownGet = await req(`/api/students/me/assessments/${onetSkills[1].id}`, {}, rahulToken);
  assert.equal(cooldownGet.status, 429, 'Expected cooldown lock after invalidated attempt');

  console.log('5. Testing Password Reset & Session Revocation...');
  const forgot = await req('/api/auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify({ email: studentEmail }),
  });
  assert.equal(forgot.status, 200);
  const resetToken = new URL(String(forgot.json.devResetUrl)).searchParams.get('token')!;
  const reset = await req('/api/auth/reset-password', {
    method: 'POST',
    body: JSON.stringify({ token: resetToken, newPassword: 'NewPassword456!' }),
  });
  assert.equal(reset.status, 200);

  // Old token bound to revoked session MUST now return 401
  const oldSessionCheck = await req('/api/auth/me', {}, rahulToken);
  assert.equal(oldSessionCheck.status, 401, 'Old session token must be invalidated after password reset');

  console.log('ALL SECTION 1 & SECTION 2 E2E FLOWS PASSED!');
}

run().catch((err) => {
  console.error('E2E Verification Failed:', err);
  process.exit(1);
});
