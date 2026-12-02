import { query } from '../db/pool.js';

export interface ProfileChecklistItem {
  key: string;
  label: string;
  completed: boolean;
  href: string;
}

export async function computeProfileCompletion(userId: string): Promise<{
  percentage: number;
  checklist: ProfileChecklistItem[];
}> {
  const [userRes, profRes, eduRes, skillRes, projRes, docRes, prefRes, certRes] = await Promise.all([
    query<{ full_name: string; phone: string | null }>('SELECT full_name, phone FROM users WHERE id = $1', [userId]),
    query<{
      education: string | null;
      headline: string | null;
      career_goals: string | null;
      location: string | null;
      github_url: string | null;
      linkedin_url: string | null;
    }>(
      'SELECT education, headline, career_goals, location, github_url, linkedin_url FROM student_profiles WHERE user_id = $1',
      [userId],
    ),
    query<{ cnt: number }>('SELECT count(*)::int AS cnt FROM education_records WHERE student_id = $1', [userId]),
    query<{ cnt: number }>('SELECT count(*)::int AS cnt FROM student_skills WHERE student_id = $1 AND confirmed_by_user = TRUE', [userId]),
    query<{ cnt: number }>('SELECT count(*)::int AS cnt FROM student_projects WHERE student_id = $1', [userId]),
    query<{ cnt: number }>("SELECT count(*)::int AS cnt FROM documents WHERE owner_id = $1 AND document_type = 'resume'", [userId]),
    query<{ cnt: number }>('SELECT count(*)::int AS cnt FROM career_preferences WHERE student_id = $1', [userId]),
    query<{ cnt: number }>('SELECT count(*)::int AS cnt FROM student_certifications WHERE student_id = $1', [userId]),
  ]);

  const u = userRes.rows[0];
  const p = profRes.rows[0];

  const checklist: ProfileChecklistItem[] = [
    { key: 'identity', label: 'Full name & contact details', completed: Boolean(u?.full_name && (p?.location || u?.phone)), href: '/student/profile' },
    { key: 'headline', label: 'Professional headline & career goals', completed: Boolean(p?.headline && p?.career_goals), href: '/student/profile' },
    { key: 'links', label: 'GitHub or LinkedIn profile link', completed: Boolean(p?.github_url || p?.linkedin_url), href: '/student/profile' },
    { key: 'academics', label: 'Academic / education record added', completed: Boolean(p?.education || (eduRes.rows[0]?.cnt ?? 0) > 0), href: '/student/academics' },
    { key: 'skills', label: 'At least 3 confirmed O*NET skills', completed: (skillRes.rows[0]?.cnt ?? 0) >= 3, href: '/student/skills' },
    { key: 'resume', label: 'Resume uploaded & analyzed', completed: (docRes.rows[0]?.cnt ?? 0) >= 1, href: '/student/resumes' },
    { key: 'projects', label: 'At least 1 portfolio project', completed: (projRes.rows[0]?.cnt ?? 0) >= 1, href: '/student/projects' },
    { key: 'certs', label: 'Certification or training added', completed: (certRes.rows[0]?.cnt ?? 0) >= 1, href: '/student/certifications' },
    { key: 'preferences', label: 'Career roles & work preferences saved', completed: (prefRes.rows[0]?.cnt ?? 0) >= 1, href: '/student/career-preferences' },
  ];

  const doneCount = checklist.filter((c) => c.completed).length;
  return {
    percentage: Math.round((doneCount / checklist.length) * 100),
    checklist,
  };
}

export async function detectMissingProfileInfo(userId: string): Promise<string[]> {
  const [profRes, eduRes, projRes, certRes, skillRes, prefRes] = await Promise.all([
    query<{ location: string | null; github_url: string | null; linkedin_url: string | null }>(
      'SELECT location, github_url, linkedin_url FROM student_profiles WHERE user_id = $1',
      [userId],
    ),
    query<{ cnt: number }>('SELECT count(*)::int AS cnt FROM education_records WHERE student_id = $1', [userId]),
    query<{ cnt: number }>('SELECT count(*)::int AS cnt FROM student_projects WHERE student_id = $1', [userId]),
    query<{ cnt: number }>('SELECT count(*)::int AS cnt FROM student_certifications WHERE student_id = $1', [userId]),
    query<{ cnt: number; verified: number }>(
      `SELECT count(*)::int AS cnt,
              count(*) FILTER (WHERE evidence_status IN ('project_evidenced', 'verified'))::int AS verified
       FROM student_skills WHERE student_id = $1 AND confirmed_by_user = TRUE`,
      [userId],
    ),
    query<{ cnt: number }>('SELECT count(*)::int AS cnt FROM career_preferences WHERE student_id = $1', [userId]),
  ]);

  const missing: string[] = [];
  const p = profRes.rows[0];
  if (!p?.github_url) missing.push('Add your GitHub URL in My Profile so recruiters can inspect code repositories.');
  if (!p?.linkedin_url) missing.push('Add your LinkedIn URL to boost profile trust.');
  if ((eduRes.rows[0]?.cnt ?? 0) === 0) missing.push('Add structured Academic Details (degree, semester, CGPA).');
  if ((projRes.rows[0]?.cnt ?? 0) === 0) missing.push('Showcase at least 1 practical project with linked O*NET skills.');
  if ((certRes.rows[0]?.cnt ?? 0) === 0) missing.push('Upload or link a relevant certification to strengthen skill evidence.');
  if ((skillRes.rows[0]?.cnt ?? 0) > 0 && (skillRes.rows[0]?.verified ?? 0) === 0) {
    missing.push('Attach project/certificate evidence or pass a skill assessment in Skill Verification.');
  }
  if ((prefRes.rows[0]?.cnt ?? 0) === 0) missing.push('Set Career Preferences so AI recommendations align to your target roles.');
  return missing;
}

export async function fetchGithubRepoMetadata(
  repoUrlOrSlug: string,
  taxonomySkills: Array<{ id: string; name: string; external_id: string; aliases: string[] }>,
) {
  const cleaned = repoUrlOrSlug
    .trim()
    .replace(/^https?:\/\/github\.com\//i, '')
    .replace(/\.git$/i, '')
    .replace(/\/+$/, '');
  const parts = cleaned.split('/').filter(Boolean);
  const owner = parts[0] ?? 'student';
  const repoName = parts[1] ?? parts[0] ?? 'project';

  let description = `Software engineering project (${owner}/${repoName}) imported from GitHub.`;
  let stars = 0;
  let topics: string[] = [];
  let primaryLanguage = '';
  let liveUrl = '';
  let source: 'github_api' | 'parsed_fallback' = 'parsed_fallback';

  if (parts.length >= 2) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 2500);
      const res = await fetch(`https://api.github.com/repos/${owner}/${repoName}`, {
        headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'SkillBridge-App' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (res.ok) {
        const json = (await res.json()) as {
          description?: string | null;
          stargazers_count?: number;
          language?: string | null;
          topics?: string[];
          homepage?: string | null;
        };
        if (json.description) description = json.description;
        stars = json.stargazers_count ?? 0;
        primaryLanguage = json.language ?? '';
        topics = Array.isArray(json.topics) ? json.topics : [];
        if (json.homepage) liveUrl = json.homepage;
        source = 'github_api';
      }
    } catch {
      // Offline/sandboxed fallback stays graceful
    }
  }

  const hay = `${repoName} ${description} ${primaryLanguage} ${topics.join(' ')}`.toLowerCase();
  const suggestedSkillIds: string[] = [];
  for (const sk of taxonomySkills) {
    const terms = [sk.name.toLowerCase(), ...sk.aliases.map((a) => a.toLowerCase())];
    if (terms.some((t) => t.length >= 2 && hay.includes(t))) {
      suggestedSkillIds.push(sk.id);
    }
  }

  return {
    title: repoName.replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
    githubUrl: parts.length >= 2 ? `https://github.com/${owner}/${repoName}` : '',
    liveUrl,
    description,
    stars,
    primaryLanguage,
    topics,
    suggestedSkillIds: suggestedSkillIds.slice(0, 6),
    source,
  };
}

export interface QuizQuestion {
  id: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export function buildSkillAssessmentQuestions(skill: {
  name: string;
  category: string;
  description: string;
}): QuizQuestion[] {
  const name = skill.name;
  const cat = skill.category;

  if (cat === 'soft') {
    return [
      {
        id: 'q1',
        prompt: `Which practice best demonstrates applied ${name} in an engineering team?`,
        options: [
          'Documenting clear expectations, listening actively, and aligning stakeholders early',
          'Working completely in isolation until release day',
          'Ignoring code review feedback to ship faster',
          'Communicating only when an outage happens',
        ],
        correctIndex: 0,
        explanation: `Effective ${name} relies on proactive alignment and clear documentation.`,
      },
      {
        id: 'q2',
        prompt: `How should ${name} be evidenced for recruiter and faculty verification?`,
        options: [
          'By listing the keyword once on a resume without context',
          'Through concrete team project roles, leadership logs, or peer/faculty evaluations',
          'Only by taking an unrelated multiple-choice math test',
          'By keeping all team contributions private',
        ],
        correctIndex: 1,
        explanation: 'SkillBridge distinguishes evidence-backed competence from unverified self-claims.',
      },
      {
        id: 'q3',
        prompt: `When conflict arises during sprint delivery, strong ${name} focuses on:`,
        options: [
          'Blaming junior contributors',
          'Shared goals, objective trade-offs, and constructive resolution',
          'Delaying decisions indefinitely',
          'Escalating immediately without discussion',
        ],
        correctIndex: 1,
        explanation: 'Constructive trade-off analysis resolves delivery bottlenecks cleanly.',
      },
    ];
  }

  return [
    {
      id: 'q1',
      prompt: `What is a primary production engineering concern when applying ${name}?`,
      options: [
        'Correctness, maintainability, edge-case handling, and automated verification',
        'Duplicating business logic across every controller',
        'Disabling error handling and validation checks',
        'Storing secrets directly inside frontend bundles',
      ],
      correctIndex: 0,
      explanation: `Production use of ${name} prioritizes correctness, validation, and maintainability.`,
    },
    {
      id: 'q2',
      prompt: `Which artifact provides the strongest verifiable evidence for ${name} alongside this assessment?`,
      options: [
        'A plain text mention on a cover page',
        'A documented repository, reproducible tests, or verified credential linked to the skill',
        'An unlinked screenshot without source or context',
        'Copying boilerplate without understanding dependencies',
      ],
      correctIndex: 1,
      explanation: 'Pairing assessments with repository/credential artifacts yields verified confidence.',
    },
    {
      id: 'q3',
      prompt: `When troubleshooting a failure in a system built with ${name}, the recommended first step is:`,
      options: [
        'Reproducing the failure with minimal inputs and inspecting logs/telemetry',
        'Deleting database migrations blindly',
        'Rewriting the entire application before checking logs',
        'Suppressing exceptions in production',
      ],
      correctIndex: 0,
      explanation: 'Minimal reproduction plus telemetry inspection isolates root causes rapidly.',
    },
  ];
}
