import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, HelpCircle, RefreshCw, Sparkles } from 'lucide-react';
import { apiRequest } from '../../api/client';
import { DashboardLayout } from '../../components/DashboardLayout';
import { StudentHubTabs } from '../../components/student/StudentHubTabs';
import type { JobPosting, OnetOccupation } from '../../types';

interface MatchAnalysisResponse {
  matchId: string | null;
  targetTitle: string;
  analysis: {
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
      status: string;
      evidence: string;
      proficiency: string;
    }>;
    missing_required: Array<{
      skill_id: string;
      skill_name: string;
      external_id: string;
      status: string;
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
      status: string;
    }>;
    recommended_next_steps: string[];
  };
  recommendedResources: Array<{
    id: string;
    title: string;
    provider: string;
    url: string;
    difficulty: string;
    skill_name: string;
  }>;
}

export function StudentSkillGapPage() {
  const [searchParams] = useSearchParams();
  const [jobs, setJobs] = useState<JobPosting[]>([]);
  const [occupations, setOccupations] = useState<OnetOccupation[]>([]);
  const [targetType, setTargetType] = useState<'job' | 'occupation'>('job');
  const [selectedId, setSelectedId] = useState<string>(searchParams.get('jobId') ?? '');
  const [result, setResult] = useState<MatchAnalysisResponse | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    Promise.all([
      apiRequest<{ jobs: JobPosting[] }>('/api/jobs'),
      apiRequest<{ occupations: OnetOccupation[] }>('/api/onet/occupations'),
    ]).then(([j, o]) => {
      setJobs(j.jobs);
      setOccupations(o.occupations);
      if (!selectedId && j.jobs.length > 0) {
        setSelectedId(j.jobs[0].id);
      }
    });
  }, [selectedId]);

  const runAnalysis = useCallback(async () => {
    if (!selectedId) return;
    setLoading(true);
    try {
      const payload =
        targetType === 'job' ? { jobId: selectedId } : { occupationId: selectedId };
      const res = await apiRequest<MatchAnalysisResponse>('/api/matches/analyze', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setResult(res);
    } finally {
      setLoading(false);
    }
  }, [selectedId, targetType]);

  useEffect(() => {
    if (selectedId) {
      void runAnalysis();
    }
  }, [selectedId, runAnalysis]);

  const a = result?.analysis;

  return (
    <DashboardLayout
      title="Jobs & Skill Gap"
      subtitle="Compare your confirmed skills against a target role to see exact strengths and missing skills."
    >
      <StudentHubTabs hub="career" />
      {/* Target Selector Bar */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm mb-6 flex flex-wrap items-end gap-4">
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">Compare Against</label>
          <select
            value={targetType}
            onChange={(e) => {
              const mode = e.target.value as 'job' | 'occupation';
              setTargetType(mode);
              if (mode === 'job' && jobs[0]) setSelectedId(jobs[0].id);
              if (mode === 'occupation' && occupations[0]) setSelectedId(occupations[0].id);
            }}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
          >
            <option value="job">Published Job / Internship</option>
            <option value="occupation">O*NET Target Occupation</option>
          </select>
        </div>

        <div className="flex-1 min-w-[260px]">
          <label className="block text-xs font-medium text-slate-600 mb-1">
            {targetType === 'job' ? 'Select Opportunity' : 'Select O*NET Occupation'}
          </label>
          <select
            value={selectedId}
            onChange={(e) => setSelectedId(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
          >
            {targetType === 'job'
              ? jobs.map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.title} — {j.organization_name}
                  </option>
                ))
              : occupations.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.title} ({o.soc_code})
                  </option>
                ))}
          </select>
        </div>

        <button
          onClick={() => void runAnalysis()}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-lg bg-[#2767B5] hover:bg-blue-600 px-4 py-2 text-sm font-semibold text-white"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh Analysis
        </button>
      </div>

      {a && (
        <div className="space-y-6">
          {/* Score & Formula Card */}
          <div className="bg-[#12203A] text-white rounded-xl p-6 shadow-sm grid lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-4 flex items-center gap-5">
              <div className="h-24 w-24 rounded-2xl bg-[#1B2E52] border border-[#1AA097]/40 flex flex-col items-center justify-center shrink-0">
                <div className="text-3xl font-extrabold text-[#1AA097]">{Math.round(a.score)}%</div>
                <div className="text-[11px] text-slate-300">Match Score</div>
              </div>
              <div>
                <div className="text-xs uppercase tracking-wider text-[#1AA097] font-semibold">
                  {result?.targetTitle}
                </div>
                <div className="text-sm text-slate-200 mt-1">{a.explanation}</div>
                <div className="text-[11px] text-slate-400 mt-2">
                  Model: {a.model_version}
                </div>
              </div>
            </div>

            <div className="lg:col-span-8 grid sm:grid-cols-3 gap-3">
              <div className="bg-[#1B2E52] rounded-lg p-3.5">
                <div className="text-xs text-slate-300">Required Coverage (75% wt)</div>
                <div className="text-xl font-bold mt-1">
                  {Math.round(a.formula_details.required_coverage * 100)}%
                </div>
              </div>
              <div className="bg-[#1B2E52] rounded-lg p-3.5">
                <div className="text-xs text-slate-300">Preferred Coverage (25% wt)</div>
                <div className="text-xl font-bold mt-1">
                  {Math.round(a.formula_details.preferred_coverage * 100)}%
                </div>
              </div>
              <div className="bg-[#1B2E52] rounded-lg p-3.5">
                <div className="text-xs text-slate-300">Cosine Vector Similarity</div>
                <div className="text-xl font-bold text-[#1AA097] mt-1">
                  {Math.round(a.formula_details.semantic_similarity * 100)}%
                </div>
              </div>
            </div>
          </div>

          {/* Structured Comparison Table */}
          <div className="grid lg:grid-cols-2 gap-6">
            {/* Matched Required Skills */}
            <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
              <h2 className="font-bold text-[#12203A] flex items-center gap-2 mb-3">
                <CheckCircle2 className="h-5 w-5 text-[#1AA097]" />
                Matched Required Skills ({a.matched_required.length})
              </h2>
              <div className="space-y-2.5">
                {a.matched_required.map((sk) => (
                  <div
                    key={sk.skill_id}
                    className="p-3.5 rounded-lg bg-[#1AA097]/10 border border-[#1AA097]/25"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[#12203A]">{sk.skill_name}</span>
                      <span className="text-xs font-semibold text-[#1AA097] capitalize">
                        Matched · {sk.proficiency}
                      </span>
                    </div>
                    <div className="text-xs text-slate-600 mt-1">
                      O*NET {sk.external_id} · Evidence: {sk.evidence}
                    </div>
                  </div>
                ))}
                {a.matched_required.length === 0 && (
                  <p className="text-sm text-slate-500">No confirmed matches for required skills yet.</p>
                )}
              </div>
            </div>

            {/* Potential Gaps (Not found in submitted profile) */}
            <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
              <h2 className="font-bold text-[#12203A] flex items-center gap-2 mb-3">
                <AlertTriangle className="h-5 w-5 text-amber-500" />
                Potential Gaps — Not Found in Submitted Profile ({a.missing_required.length})
              </h2>
              <div className="space-y-2.5">
                {a.missing_required.map((sk) => (
                  <div
                    key={sk.skill_id}
                    className="p-3.5 rounded-lg bg-amber-50 border border-amber-200"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[#12203A]">{sk.skill_name}</span>
                      <span className="text-xs font-semibold text-amber-800">
                        Not found in submitted profile
                      </span>
                    </div>
                    <div className="text-xs text-slate-600 mt-1">
                      O*NET {sk.external_id} · {sk.note}
                    </div>
                  </div>
                ))}
                {a.missing_required.length === 0 && (
                  <p className="text-sm text-[#1AA097] font-medium">
                    All required O*NET skills have supporting evidence in your profile.
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Review Required + Preferred Skills */}
          <div className="grid lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
              <div className="flex items-center justify-between mb-3">
                <h2 className="font-bold text-[#12203A] flex items-center gap-2">
                  <HelpCircle className="h-5 w-5 text-[#2767B5]" />
                  Uncertain Extractions Needing Review ({a.uncertain_mappings.length})
                </h2>
                {a.uncertain_mappings.length > 0 && (
                  <Link to="/student/skills" className="text-xs font-semibold text-[#2767B5] hover:underline">
                    Review in My Skills →
                  </Link>
                )}
              </div>
              {a.uncertain_mappings.map((u) => (
                <div key={u.skill_id} className="p-3 rounded-lg bg-[#F1F5F9] border border-slate-200 mb-2">
                  <div className="flex items-center justify-between text-sm font-semibold text-[#12203A]">
                    <span>{u.skill_name}</span>
                    <span className="text-xs text-[#2767B5]">
                      Review required ({Math.round(u.confidence * 100)}%)
                    </span>
                  </div>
                  <div className="text-xs text-slate-600 mt-0.5">Extracted phrase: &ldquo;{u.source_phrase}&rdquo;</div>
                </div>
              ))}
              {a.uncertain_mappings.length === 0 && (
                <p className="text-sm text-slate-500">No unreviewed skill extractions pending.</p>
              )}
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
              <h2 className="font-bold text-[#12203A] flex items-center gap-2 mb-3">
                <Sparkles className="h-5 w-5 text-[#1AA097]" />
                Recommended Next Steps &amp; Resources
              </h2>
              <ul className="list-disc pl-5 text-sm text-slate-700 space-y-1.5 mb-4">
                {a.recommended_next_steps.map((step, i) => (
                  <li key={i}>{step}</li>
                ))}
              </ul>
              {result?.recommendedResources.map((r) => (
                <a
                  key={r.id}
                  href={r.url}
                  target="_blank"
                  rel="noreferrer"
                  className="block p-3 rounded-lg bg-[#F1F5F9] hover:bg-slate-200/70 border border-slate-200 mb-2 transition-colors"
                >
                  <div className="text-sm font-semibold text-[#2767B5]">{r.title}</div>
                  <div className="text-xs text-slate-600">
                    Skill: {r.skill_name} · {r.provider} · {r.difficulty}
                  </div>
                </a>
              ))}
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
