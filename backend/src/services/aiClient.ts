import { config } from '../config.js';

export interface CanonicalSkillInput {
  id: string;
  external_id: string;
  name: string;
  description: string;
  aliases: string[];
}

export interface ExtractedSkillProposal {
  source_phrase: string;
  evidence_span: string;
  skill_id: string;
  external_id: string;
  skill_name: string;
  confidence: number;
  review_status: 'pending_review' | 'confirmed';
}

export interface ExtractSkillsResponse {
  model_version: string;
  extractions: ExtractedSkillProposal[];
}

export interface StudentSkillForMatch {
  skill_id: string;
  skill_name: string;
  external_id: string;
  proficiency: string;
  evidence_status: string;
  confirmed_by_user: boolean;
  evidence_text?: string | null;
}

export interface JobSkillForMatch {
  skill_id: string;
  skill_name: string;
  external_id: string;
  requirement_type: 'required' | 'preferred';
  importance: number;
  expected_proficiency: string;
  source_phrase?: string | null;
}

export interface AnalyzeMatchResponse {
  score: number;
  model_version: string;
  explanation: string;
  formula_details: {
    required_weight: number;
    preferred_weight: number;
    required_coverage: number;
    preferred_coverage: number;
    semantic_similarity: number;
  };
  matched_required: Array<{
    skill_id: string;
    skill_name: string;
    external_id: string;
    status: 'matched';
    evidence: string;
    proficiency: string;
    similarity: number;
  }>;
  missing_required: Array<{
    skill_id: string;
    skill_name: string;
    external_id: string;
    status: 'not_found_in_submitted_profile';
    note: string;
  }>;
  preferred_matched: Array<{
    skill_id: string;
    skill_name: string;
    external_id: string;
    evidence: string;
  }>;
  preferred_missing: Array<{
    skill_id: string;
    skill_name: string;
    external_id: string;
  }>;
  uncertain_mappings: Array<{
    skill_id: string;
    skill_name: string;
    source_phrase: string;
    confidence: number;
    status: 'review_required';
  }>;
  recommended_next_steps: string[];
}

function deterministicFallbackExtract(
  text: string,
  taxonomy: CanonicalSkillInput[],
): ExtractSkillsResponse {
  const lower = text.toLowerCase();
  const extractions: ExtractedSkillProposal[] = [];

  for (const skill of taxonomy) {
    const terms = [skill.name.toLowerCase(), ...skill.aliases.map((a) => a.toLowerCase())];
    const matchedTerm = terms.find((term) => term.length >= 2 && lower.includes(term));
    if (matchedTerm) {
      const idx = lower.indexOf(matchedTerm);
      const start = Math.max(0, idx - 35);
      const end = Math.min(text.length, idx + matchedTerm.length + 35);
      extractions.push({
        source_phrase: matchedTerm,
        evidence_span: text.slice(start, end).trim(),
        skill_id: skill.id,
        external_id: skill.external_id,
        skill_name: skill.name,
        confidence: matchedTerm === skill.name.toLowerCase() ? 0.88 : 0.76,
        review_status: 'pending_review',
      });
    }
  }

  return {
    model_version: 'ts-lexical-fallback-v1',
    extractions,
  };
}

function deterministicFallbackMatch(
  studentSkills: StudentSkillForMatch[],
  jobSkills: JobSkillForMatch[],
  uncertainPhrases: Array<{ skill_id: string; skill_name: string; source_phrase: string; confidence: number }>,
): AnalyzeMatchResponse {
  const confirmedBySkillId = new Map(
    studentSkills.filter((s) => s.confirmed_by_user).map((s) => [s.skill_id, s]),
  );

  const required = jobSkills.filter((j) => j.requirement_type === 'required');
  const preferred = jobSkills.filter((j) => j.requirement_type === 'preferred');

  const matchedRequired: AnalyzeMatchResponse['matched_required'] = [];
  const missingRequired: AnalyzeMatchResponse['missing_required'] = [];

  let reqWeightTotal = 0;
  let reqWeightMatched = 0;
  for (const req of required) {
    const w = Number(req.importance) || 1;
    reqWeightTotal += w;
    const hit = confirmedBySkillId.get(req.skill_id);
    if (hit) {
      reqWeightMatched += w;
      matchedRequired.push({
        skill_id: req.skill_id,
        skill_name: req.skill_name,
        external_id: req.external_id,
        status: 'matched',
        evidence: hit.evidence_text || `Confirmed in profile (${hit.evidence_status})`,
        proficiency: hit.proficiency,
        similarity: 1.0,
      });
    } else {
      missingRequired.push({
        skill_id: req.skill_id,
        skill_name: req.skill_name,
        external_id: req.external_id,
        status: 'not_found_in_submitted_profile',
        note: 'Not found in submitted profile data (missing evidence is not proof of missing competence).',
      });
    }
  }

  const preferredMatched: AnalyzeMatchResponse['preferred_matched'] = [];
  const preferredMissing: AnalyzeMatchResponse['preferred_missing'] = [];
  let prefWeightTotal = 0;
  let prefWeightMatched = 0;
  for (const pref of preferred) {
    const w = Number(pref.importance) || 1;
    prefWeightTotal += w;
    const hit = confirmedBySkillId.get(pref.skill_id);
    if (hit) {
      prefWeightMatched += w;
      preferredMatched.push({
        skill_id: pref.skill_id,
        skill_name: pref.skill_name,
        external_id: pref.external_id,
        evidence: hit.evidence_text || `Confirmed in profile (${hit.evidence_status})`,
      });
    } else {
      preferredMissing.push({
        skill_id: pref.skill_id,
        skill_name: pref.skill_name,
        external_id: pref.external_id,
      });
    }
  }

  const reqCov = reqWeightTotal > 0 ? reqWeightMatched / reqWeightTotal : 1;
  const prefCov = prefWeightTotal > 0 ? prefWeightMatched / prefWeightTotal : 1;
  const reqWeight = 0.75;
  const prefWeight = 0.25;
  const score = Math.round((reqCov * reqWeight + prefCov * prefWeight) * 10000) / 100;

  return {
    score,
    model_version: 'ts-rule-fallback-v1',
    explanation: `Matched ${matchedRequired.length}/${required.length} required skills (75% weight) and ${preferredMatched.length}/${preferred.length} preferred skills (25% weight).`,
    formula_details: {
      required_weight: reqWeight,
      preferred_weight: prefWeight,
      required_coverage: Math.round(reqCov * 1000) / 1000,
      preferred_coverage: Math.round(prefCov * 1000) / 1000,
      semantic_similarity: Math.round(reqCov * 1000) / 1000,
    },
    matched_required: matchedRequired,
    missing_required: missingRequired,
    preferred_matched: preferredMatched,
    preferred_missing: preferredMissing,
    uncertain_mappings: uncertainPhrases.map((u) => ({ ...u, status: 'review_required' })),
    recommended_next_steps: [
      ...(uncertainPhrases.length > 0
        ? [`Review ${uncertainPhrases.length} pending extracted skill mapping(s) in My Skills.`]
        : []),
      ...(missingRequired.length > 0
        ? [`Add supporting evidence or complete learning resources for: ${missingRequired.map((m) => m.skill_name).join(', ')}.`]
        : ['All required O*NET skills have supporting evidence in your profile.']),
    ],
  };
}

export async function extractSkillsWithAI(
  text: string,
  taxonomy: CanonicalSkillInput[],
): Promise<ExtractSkillsResponse> {
  try {
    const res = await fetch(`${config.aiServiceUrl}/extract-skills`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, taxonomy }),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) throw new Error(`AI service HTTP ${res.status}`);
    return (await res.json()) as ExtractSkillsResponse;
  } catch {
    return deterministicFallbackExtract(text, taxonomy);
  }
}

export async function analyzeMatchWithAI(payload: {
  studentText: string;
  jobText: string;
  studentSkills: StudentSkillForMatch[];
  jobSkills: JobSkillForMatch[];
  uncertainMappings: Array<{
    skill_id: string;
    skill_name: string;
    source_phrase: string;
    confidence: number;
  }>;
}): Promise<AnalyzeMatchResponse> {
  try {
    const res = await fetch(`${config.aiServiceUrl}/analyze-match`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        student_text: payload.studentText,
        job_text: payload.jobText,
        student_skills: payload.studentSkills,
        job_skills: payload.jobSkills,
        uncertain_mappings: payload.uncertainMappings,
      }),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) throw new Error(`AI service HTTP ${res.status}`);
    return (await res.json()) as AnalyzeMatchResponse;
  } catch {
    return deterministicFallbackMatch(
      payload.studentSkills,
      payload.jobSkills,
      payload.uncertainMappings,
    );
  }
}

export interface LearningPathStep {
  id: string;
  skill_id: string;
  skill_name: string;
  external_id: string;
  title: string;
  provider: string;
  url: string;
  resource_type: string;
  difficulty: 'beginner' | 'intermediate' | 'advanced';
  estimated_hours: number | null;
  progress_status: 'not_started' | 'in_progress' | 'completed';
  step_number: number;
  priority_score: number;
  why_recommended: string;
}

export async function recommendLearningPathWithAI(payload: {
  studentGoals: string;
  missingSkills: Array<{
    skill_id: string;
    skill_name: string;
    external_id: string;
    demand_count: number;
    target_roles: string[];
  }>;
  resources: Array<{
    id: string;
    skill_id: string;
    skill_name: string;
    external_id: string;
    title: string;
    provider: string;
    url: string;
    resource_type: string;
    difficulty: 'beginner' | 'intermediate' | 'advanced';
    estimated_hours: number | null;
    progress_status: 'not_started' | 'in_progress' | 'completed';
  }>;
}): Promise<{ model_version: string; steps: LearningPathStep[] }> {
  try {
    const res = await fetch(`${config.aiServiceUrl}/recommend-learning-path`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        student_goals: payload.studentGoals,
        missing_skills: payload.missingSkills,
        resources: payload.resources,
      }),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) throw new Error(`AI service HTTP ${res.status}`);
    return (await res.json()) as { model_version: string; steps: LearningPathStep[] };
  } catch {
    const rank: Record<string, number> = { beginner: 1, intermediate: 2, advanced: 3 };
    const demandMap = new Map(payload.missingSkills.map((m) => [m.skill_id, m]));
    const steps: LearningPathStep[] = payload.resources
      .map((r) => {
        const meta = demandMap.get(r.skill_id);
        return {
          ...r,
          step_number: 0,
          priority_score: meta ? meta.demand_count : 1,
          why_recommended: meta?.target_roles.length
            ? `Addresses gap for ${meta.target_roles.slice(0, 2).join(', ')}`
            : `Builds ${r.skill_name} proficiency (${r.difficulty})`,
        };
      })
      .sort((a, b) => (rank[a.difficulty] ?? 2) - (rank[b.difficulty] ?? 2) || b.priority_score - a.priority_score)
      .map((s, idx) => ({ ...s, step_number: idx + 1 }));
    return { model_version: 'ts-roadmap-fallback-v1', steps };
  }
}

export async function extractDocumentTextWithAI(
  filename: string,
  buffer: Buffer,
): Promise<string | null> {
  try {
    const res = await fetch(`${config.aiServiceUrl}/extract-document-text`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        filename,
        content_base64: buffer.toString('base64'),
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { text?: string };
    return data.text?.trim() ? data.text : null;
  } catch {
    return null;
  }
}

export interface RelatedSkillSuggestion {
  skill_id: string;
  external_id: string;
  name: string;
  similarity: number;
  reason: string;
}

export async function suggestRelatedSkillsWithAI(
  skillId: string,
  existingSkillIds: string[],
  taxonomy: CanonicalSkillInput[],
): Promise<RelatedSkillSuggestion[]> {
  try {
    const res = await fetch(`${config.aiServiceUrl}/suggest-related-skills`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        skill_id: skillId,
        existing_skill_ids: existingSkillIds,
        taxonomy,
        limit: 4,
      }),
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) throw new Error('AI suggestion error');
    const data = (await res.json()) as { suggestions?: RelatedSkillSuggestion[] };
    return data.suggestions ?? [];
  } catch {
    const excluded = new Set([...existingSkillIds, skillId]);
    return taxonomy
      .filter((t) => !excluded.has(t.id))
      .slice(0, 3)
      .map((t) => ({
        skill_id: t.id,
        external_id: t.external_id,
        name: t.name,
        similarity: 0.5,
        reason: 'Suggested O*NET taxonomy skill',
      }));
  }
}
