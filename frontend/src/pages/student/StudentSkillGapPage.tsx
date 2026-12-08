import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  BookOpen,
  Briefcase,
  CheckCircle2,
  Compass,
  ExternalLink,
  GraduationCap,
  HelpCircle,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Send,
  Sliders,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiRequest } from '../../api/client';
import { DashboardLayout } from '../../components/DashboardLayout';
import type { JobPosting, OnetOccupation } from '../../types';

interface MatchAnalysisResponse {
  matchId: string | null;
  targetTitle: string;
  targetMeta?: {
    id: string;
    organization_name?: string;
    location?: string;
    work_mode?: string;
    opportunity_type?: string;
    duration?: string | null;
    applicationStatus?: string | null;
    soc_code?: string;
    description?: string;
  } | null;
  skillGroups?: Record<string, { skillGroup: string; category: string }>;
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
    skill_id: string;
    title: string;
    provider: string;
    url: string;
    difficulty: string;
    estimated_hours?: number | null;
    skill_name: string;
    skill_group?: string;
    progress_status?: 'not_started' | 'in_progress' | 'completed';
  }>;
  relevantCourses?: Array<{
    course_id: string;
    course_code: string;
    course_name: string;
    department: string;
    semester?: string | null;
    outcome_code: string;
    skill_id: string;
    skill_name: string;
    coverage_level: string;
  }>;
  scoreHistory?: Array<{ score: number; createdAt: string }>;
}

interface BenchmarkRole {
  id: string;
  title: string;
  organization_name: string;
  matchScore: number;
  missingSkills: Array<{ skill_id: string; skill_name: string }>;
  matchedCount?: number;
}

type MatrixTab = 'gaps' | 'matched' | 'preferred' | 'review';

function getReadinessLabel(score: number): { label: string; cls: string; stroke: string } {
  if (score >= 80) {
    return {
      label: 'Job-Ready Match',
      cls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      stroke: '#10B981',
    };
  }
  if (score >= 60) {
    return {
      label: 'Strong Contender',
      cls: 'bg-teal-50 text-[#0F766E] border-teal-200',
      stroke: '#16A6A1',
    };
  }
  return {
    label: 'Building Foundations',
    cls: 'bg-amber-50 text-amber-800 border-amber-200',
    stroke: '#F59E0B',
  };
}

export function StudentSkillGapPage() {
  const [searchParams] = useSearchParams();
  const [jobs, setJobs] = useState<JobPosting[]>([]);
  const [occupations, setOccupations] = useState<OnetOccupation[]>([]);
  const [benchmarks, setBenchmarks] = useState<BenchmarkRole[]>([]);
  const [targetType, setTargetType] = useState<'job' | 'occupation'>('job');
  const [selectedId, setSelectedId] = useState<string>(searchParams.get('jobId') ?? '');
  const [result, setResult] = useState<MatchAnalysisResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<MatrixTab>('gaps');
  const [simulatedSkillIds, setSimulatedSkillIds] = useState<Set<string>>(new Set());
  const [addingSkillId, setAddingSkillId] = useState<string | null>(null);

  const loadMetadata = useCallback(async () => {
    const [j, o, r] = await Promise.all([
      apiRequest<{ jobs: JobPosting[] }>('/api/jobs'),
      apiRequest<{ occupations: OnetOccupation[] }>('/api/onet/occupations'),
      apiRequest<{ recommendedJobs: BenchmarkRole[] }>('/api/recommendations/me').catch(() => ({
        recommendedJobs: [],
      })),
    ]);
    setJobs(j.jobs);
    setOccupations(o.occupations);
    setBenchmarks(r.recommendedJobs);
    if (!selectedId && j.jobs.length > 0) {
      setSelectedId(j.jobs[0].id);
    }
  }, [selectedId]);

  useEffect(() => {
    void loadMetadata();
  }, [loadMetadata]);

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
      setSimulatedSkillIds(new Set());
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
  const skillGroups = result?.skillGroups ?? {};

  // Live What-If Simulator Score Calculation
  const simulatorStats = useMemo(() => {
    if (!a) return { baseScore: 0, projectedScore: 0, delta: 0, reqCov: 0, prefCov: 0 };
    const reqTotal = a.matched_required.length + a.missing_required.length;
    const prefTotal = a.preferred_matched.length + a.preferred_missing.length;

    const simReqMatched =
      a.matched_required.length +
      a.missing_required.filter((m) => simulatedSkillIds.has(m.skill_id)).length;
    const simPrefMatched =
      a.preferred_matched.length +
      a.preferred_missing.filter((m) => simulatedSkillIds.has(m.skill_id)).length;

    const reqCov = reqTotal > 0 ? simReqMatched / reqTotal : a.formula_details.required_coverage;
    const prefCov = prefTotal > 0 ? simPrefMatched / prefTotal : a.formula_details.preferred_coverage;

    const baseStructured =
      a.formula_details.required_weight * a.formula_details.required_coverage +
      a.formula_details.preferred_weight * a.formula_details.preferred_coverage;
    const simStructured =
      a.formula_details.required_weight * reqCov +
      a.formula_details.preferred_weight * prefCov;

    const baseScore = Math.round(a.score);
    const gainPoints = Math.round((simStructured - baseStructured) * 85);
    const projectedScore =
      simulatedSkillIds.size === 0 ? baseScore : Math.min(100, Math.max(baseScore, baseScore + gainPoints));

    return {
      baseScore,
      projectedScore,
      delta: projectedScore - baseScore,
      reqCov: Math.round(reqCov * 100),
      prefCov: Math.round(prefCov * 100),
    };
  }, [a, simulatedSkillIds]);

  // Category Readiness Chart Data
  const categoryChartData = useMemo(() => {
    if (!a) return [];
    const map = new Map<string, { category: string; matched: number; missing: number }>();
    const bump = (skillId: string, field: 'matched' | 'missing') => {
      const grp = skillGroups[skillId]?.skillGroup || 'General';
      const cur = map.get(grp) ?? { category: grp, matched: 0, missing: 0 };
      cur[field] += 1;
      map.set(grp, cur);
    };
    a.matched_required.forEach((s) => bump(s.skill_id, 'matched'));
    a.preferred_matched.forEach((s) => bump(s.skill_id, 'matched'));
    a.missing_required.forEach((s) => bump(s.skill_id, 'missing'));
    a.preferred_missing.forEach((s) => bump(s.skill_id, 'missing'));
    return Array.from(map.values());
  }, [a, skillGroups]);

  // Cross-Role Benchmark Chart Data
  const roleBenchmarkChartData = useMemo(
    () =>
      benchmarks.slice(0, 5).map((b) => ({
        name: b.title.length > 22 ? `${b.title.slice(0, 20)}...` : b.title,
        score: Math.round(b.matchScore),
      })),
    [benchmarks],
  );

  const toggleSimulatedSkill = (skillId: string) => {
    setSimulatedSkillIds((prev) => {
      const next = new Set(prev);
      if (next.has(skillId)) next.delete(skillId);
      else next.add(skillId);
      return next;
    });
  };

  const handleQuickAddSkill = async (skillId: string, skillName: string) => {
    setAddingSkillId(skillId);
    setNotice(null);
    try {
      await apiRequest('/api/students/me/skills', {
        method: 'POST',
        body: JSON.stringify({
          skillId,
          proficiency: 'intermediate',
          experienceMonths: 3,
          evidenceStatus: 'self_reported',
        }),
      });
      setNotice(`Added "${skillName}" to your profile. Readiness analysis refreshed.`);
      await Promise.all([runAnalysis(), loadMetadata()]);
    } finally {
      setAddingSkillId(null);
    }
  };

  const handleApplyCurrentJob = async () => {
    if (targetType !== 'job' || !selectedId) return;
    await apiRequest(`/api/jobs/${selectedId}/applications`, {
      method: 'POST',
      body: JSON.stringify({ coverNote: 'Submitted from SkillBridge Skill Gap Analysis' }),
    });
    setNotice(`Application submitted for ${result?.targetTitle ?? 'this role'}.`);
    await runAnalysis();
  };

  const handleResourceProgress = async (
    resourceId: string,
    status: 'not_started' | 'in_progress' | 'completed',
  ) => {
    await apiRequest(`/api/recommendations/progress/${resourceId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    await runAnalysis();
  };

  const displayedScore = simulatorStats.projectedScore;
  const readiness = getReadinessLabel(displayedScore);
  const circleRadius = 42;
  const circleCircumference = 2 * Math.PI * circleRadius;
  const strokeOffset =
    circleCircumference - (Math.min(100, Math.max(0, displayedScore)) / 100) * circleCircumference;

  return (
    <DashboardLayout
      title="Skill Gap Studio"
      subtitle="Analyze role readiness, simulate skill gains with What-If modeling, and close gaps with targeted resources and coursework."
      actions={
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white hover:bg-slate-50 px-3.5 py-1.5 text-xs font-semibold text-[#10243A] no-print"
        >
          <Printer className="h-3.5 w-3.5" /> Export Report
        </button>
      }
    >
      {notice && (
        <div className="mb-5 rounded-2xl bg-[#16A6A1]/15 border border-[#16A6A1]/30 px-4 py-3 text-sm font-medium text-[#10243A] flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-[#16A6A1] shrink-0" />
          {notice}
        </div>
      )}

      {/* Target Selector + Quick Benchmark Pills */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-sm mb-6 space-y-4">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Compare Against</label>
            <div className="inline-flex rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => {
                  setTargetType('job');
                  if (jobs[0]) setSelectedId(jobs[0].id);
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  targetType === 'job' ? 'bg-[#10243A] text-white shadow-xs' : 'text-slate-600'
                }`}
              >
                Job / Internship
              </button>
              <button
                type="button"
                onClick={() => {
                  setTargetType('occupation');
                  if (occupations[0]) setSelectedId(occupations[0].id);
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  targetType === 'occupation'
                    ? 'bg-[#10243A] text-white shadow-xs'
                    : 'text-slate-600'
                }`}
              >
                O*NET Occupation
              </button>
            </div>
          </div>

          <div className="flex-1 min-w-[260px]">
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              {targetType === 'job' ? 'Target Opportunity' : 'Target O*NET Occupation'}
            </label>
            <select
              value={selectedId}
              onChange={(e) => setSelectedId(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white font-medium text-[#10243A]"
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

          <div className="flex items-center gap-2 no-print">
            <button
              type="button"
              onClick={() => void runAnalysis()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-semibold text-[#10243A]"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            {targetType === 'job' && result?.targetMeta && (
              <button
                type="button"
                disabled={Boolean(result.targetMeta.applicationStatus)}
                onClick={() => void handleApplyCurrentJob()}
                className="inline-flex items-center gap-1.5 rounded-xl disabled:bg-emerald-600/90 px-4 py-2 text-xs font-semibold text-white"
                style={
                  result.targetMeta.applicationStatus
                    ? undefined
                    : { backgroundColor: 'var(--sb-primary)' }
                }
              >
                <Send className="h-3.5 w-3.5" />
                {result.targetMeta.applicationStatus
                  ? `Applied (${result.targetMeta.applicationStatus})`
                  : 'Apply Now'}
              </button>
            )}
          </div>
        </div>

        {/* Benchmark Quick Switch Strip */}
        {benchmarks.length > 0 && (
          <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1 mr-1">
              <Compass className="h-3.5 w-3.5 text-[#176B87]" /> Role Readiness Switcher:
            </span>
            {benchmarks.slice(0, 4).map((b) => {
              const active = targetType === 'job' && selectedId === b.id;
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => {
                    setTargetType('job');
                    setSelectedId(b.id);
                  }}
                  className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-medium border transition-colors ${
                    active
                      ? 'bg-[#10243A] text-white border-[#10243A]'
                      : 'bg-[#F2F5F8] text-slate-700 border-slate-200 hover:border-[#176B87]'
                  }`}
                >
                  <span className="truncate max-w-[170px]">{b.title}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                      active ? 'bg-[#16A6A1] text-white' : 'bg-white text-[#176B87]'
                    }`}
                  >
                    {Math.round(b.matchScore)}%
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {a && (
        <div className="space-y-6">
          {/* Hero Score Gauge + Dimension Breakdown + What-If Simulator */}
          <div className="grid lg:grid-cols-12 gap-6">
            {/* Hero Score Card */}
            <div className="lg:col-span-7 bg-[#10243A] text-white rounded-2xl p-6 shadow-sm flex flex-col justify-between gap-5">
              <div className="flex flex-col sm:flex-row sm:items-center gap-5">
                <div className="relative h-28 w-28 shrink-0 flex items-center justify-center">
                  <svg className="h-28 w-28 -rotate-90" viewBox="0 0 100 100">
                    <circle
                      cx="50"
                      cy="50"
                      r={circleRadius}
                      fill="none"
                      stroke="#1E3A5F"
                      strokeWidth="9"
                    />
                    <circle
                      cx="50"
                      cy="50"
                      r={circleRadius}
                      fill="none"
                      stroke={readiness.stroke}
                      strokeWidth="9"
                      strokeLinecap="round"
                      strokeDasharray={circleCircumference}
                      strokeDashoffset={strokeOffset}
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-2xl font-extrabold">{displayedScore}%</span>
                    <span className="text-[10px] text-slate-300">
                      {simulatorStats.delta > 0 ? `+${simulatorStats.delta}% Sim` : 'Match'}
                    </span>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${readiness.cls}`}
                    >
                      {readiness.label}
                    </span>
                    <span className="text-[11px] text-teal-300 font-medium">
                      {a.model_version}
                    </span>
                  </div>
                  <h2 className="text-lg font-bold text-white">{result?.targetTitle}</h2>
                  {result?.targetMeta?.organization_name && (
                    <div className="text-xs text-slate-300 flex items-center gap-1.5">
                      <Briefcase className="h-3.5 w-3.5 text-[#16A6A1]" />
                      {result.targetMeta.organization_name} · {result.targetMeta.location} (
                      {result.targetMeta.work_mode})
                    </div>
                  )}
                  <p className="text-xs text-slate-300 leading-relaxed pt-1">{a.explanation}</p>
                </div>
              </div>

              {/* 3 Weighted Coverage Bars */}
              <div className="grid sm:grid-cols-3 gap-3 pt-3 border-t border-white/10">
                <div className="bg-[#18314F] rounded-xl p-3.5 space-y-1.5">
                  <div className="flex justify-between text-[11px] text-slate-300">
                    <span>Required (75% wt)</span>
                    <span className="font-bold text-white">{simulatorStats.reqCov}%</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-white/15 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#16A6A1]"
                      style={{ width: `${simulatorStats.reqCov}%` }}
                    />
                  </div>
                </div>
                <div className="bg-[#18314F] rounded-xl p-3.5 space-y-1.5">
                  <div className="flex justify-between text-[11px] text-slate-300">
                    <span>Preferred (25% wt)</span>
                    <span className="font-bold text-white">{simulatorStats.prefCov}%</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-white/15 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-sky-400"
                      style={{ width: `${simulatorStats.prefCov}%` }}
                    />
                  </div>
                </div>
                <div className="bg-[#18314F] rounded-xl p-3.5 space-y-1.5">
                  <div className="flex justify-between text-[11px] text-slate-300">
                    <span>Semantic Fit</span>
                    <span className="font-bold text-[#16A6A1]">
                      {Math.round(a.formula_details.semantic_similarity * 100)}%
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-white/15 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-emerald-400"
                      style={{
                        width: `${Math.round(a.formula_details.semantic_similarity * 100)}%`,
                      }}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Interactive What-If Score Simulator */}
            <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/90 p-5 shadow-sm flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <h3 className="text-sm font-bold text-[#10243A] flex items-center gap-1.5">
                    <Sliders className="h-4 w-4 text-[#176B87]" />
                    What-If Readiness Simulator
                  </h3>
                  {simulatedSkillIds.size > 0 && (
                    <button
                      type="button"
                      onClick={() => setSimulatedSkillIds(new Set())}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#176B87] hover:underline"
                    >
                      <RotateCcw className="h-3 w-3" /> Reset
                    </button>
                  )}
                </div>
                <p className="text-xs text-slate-500 mb-3">
                  Toggle missing skills below to preview how learning them boosts your match score.
                </p>

                {a.missing_required.length === 0 && a.preferred_missing.length === 0 ? (
                  <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 text-xs font-medium text-emerald-700">
                    You already cover every required and preferred skill for this role!
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
                    {a.missing_required.map((sk) => {
                      const active = simulatedSkillIds.has(sk.skill_id);
                      return (
                        <button
                          key={sk.skill_id}
                          type="button"
                          onClick={() => toggleSimulatedSkill(sk.skill_id)}
                          className={`rounded-full px-2.5 py-1 text-xs font-medium border transition-colors ${
                            active
                              ? 'bg-[#16A6A1] text-white border-[#16A6A1]'
                              : 'bg-amber-50 text-amber-800 border-amber-200 hover:border-[#16A6A1]'
                          }`}
                        >
                          {active ? '✓ ' : '+ '}
                          {sk.skill_name} (Req)
                        </button>
                      );
                    })}
                    {a.preferred_missing.map((sk) => {
                      const active = simulatedSkillIds.has(sk.skill_id);
                      return (
                        <button
                          key={sk.skill_id}
                          type="button"
                          onClick={() => toggleSimulatedSkill(sk.skill_id)}
                          className={`rounded-full px-2.5 py-1 text-xs font-medium border transition-colors ${
                            active
                              ? 'bg-[#176B87] text-white border-[#176B87]'
                              : 'bg-slate-100 text-slate-700 border-slate-200 hover:border-[#176B87]'
                          }`}
                        >
                          {active ? '✓ ' : '+ '}
                          {sk.skill_name} (Bonus)
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="rounded-xl bg-[#F2F5F8] border border-slate-200 p-3 flex items-center justify-between text-xs">
                <span className="text-slate-600 font-medium">Projected Readiness Score</span>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-slate-500">{simulatorStats.baseScore}%</span>
                  <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
                  <span className="font-extrabold text-[#16A6A1] text-sm">
                    {simulatorStats.projectedScore}%
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Visual Analytics Charts Row */}
          {(categoryChartData.length > 0 || roleBenchmarkChartData.length > 0) && (
            <div className="grid lg:grid-cols-2 gap-6">
              {categoryChartData.length > 0 && (
                <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-sm">
                  <h3 className="text-sm font-bold text-[#10243A] mb-1">
                    Category Readiness Breakdown
                  </h3>
                  <p className="text-xs text-slate-500 mb-3">
                    Matched vs missing skills across each technical or domain category
                  </p>
                  <div className="h-56 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={categoryChartData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                        <XAxis dataKey="category" tick={{ fontSize: 10 }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Legend wrapperStyle={{ fontSize: 11 }} />
                        <Bar dataKey="matched" name="Matched" stackId="a" fill="#16A6A1" radius={[0, 0, 0, 0]} />
                        <Bar dataKey="missing" name="Missing Gap" stackId="a" fill="#F59E0B" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}

              {roleBenchmarkChartData.length > 0 && (
                <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-sm">
                  <div className="flex items-center justify-between mb-1">
                    <h3 className="text-sm font-bold text-[#10243A] flex items-center gap-1.5">
                      <TrendingUp className="h-4 w-4 text-[#176B87]" />
                      Cross-Role Readiness Comparison
                    </h3>
                    {result?.scoreHistory && result.scoreHistory.length >= 2 && (
                      <span className="text-[11px] font-semibold text-[#16A6A1]">
                        Latest Trend: {result.scoreHistory[0].score}% →{' '}
                        {result.scoreHistory[result.scoreHistory.length - 1].score}%
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 mb-3">
                    How your current verified skill profile ranks across open roles
                  </p>
                  <div className="h-56 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={roleBenchmarkChartData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                        <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                        <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Bar dataKey="score" name="Match %" fill="#176B87" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Tabbed Interactive Skill Matrix */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
              <div className="flex flex-wrap gap-2">
                {[
                  {
                    id: 'gaps' as const,
                    label: `Required Gaps (${a.missing_required.length})`,
                  },
                  {
                    id: 'matched' as const,
                    label: `Matched Required (${a.matched_required.length})`,
                  },
                  {
                    id: 'preferred' as const,
                    label: `Preferred Bonus (${a.preferred_matched.length}/${
                      a.preferred_matched.length + a.preferred_missing.length
                    })`,
                  },
                  {
                    id: 'review' as const,
                    label: `Pending AI Review (${a.uncertain_mappings.length})`,
                  },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                      activeTab === tab.id
                        ? 'bg-[#10243A] text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <Link
                to="/student/verification"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#176B87] hover:underline no-print"
              >
                <Award className="h-3.5 w-3.5" /> Verify Skills with Proctored Quiz →
              </Link>
            </div>

            {activeTab === 'gaps' && (
              <div className="grid md:grid-cols-2 gap-3">
                {a.missing_required.length === 0 ? (
                  <div className="col-span-full p-6 rounded-xl bg-emerald-50 border border-emerald-200 text-sm font-medium text-emerald-700">
                    All required skills for this role are covered in your profile!
                  </div>
                ) : (
                  a.missing_required.map((sk) => (
                    <div
                      key={sk.skill_id}
                      className="p-4 rounded-xl bg-amber-50/70 border border-amber-200 flex flex-col justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="font-bold text-sm text-[#10243A]">{sk.skill_name}</div>
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              {skillGroups[sk.skill_id]?.skillGroup || 'Required'} · ID {sk.external_id}
                            </div>
                          </div>
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 text-amber-800 px-2.5 py-0.5 text-[11px] font-semibold">
                            <AlertTriangle className="h-3 w-3" /> Missing
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 mt-2">{sk.note}</p>
                      </div>
                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-amber-200/60 no-print">
                        <button
                          type="button"
                          disabled={addingSkillId === sk.skill_id}
                          onClick={() => void handleQuickAddSkill(sk.skill_id, sk.skill_name)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#10243A] hover:bg-[#1b3554] text-white px-3 py-1.5 text-xs font-semibold"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          {addingSkillId === sk.skill_id ? 'Adding...' : 'Add to My Skills'}
                        </button>
                        <Link
                          to="/student/verification"
                          className="text-xs font-semibold text-[#176B87] hover:underline"
                        >
                          Take Quiz
                        </Link>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {activeTab === 'matched' && (
              <div className="grid md:grid-cols-2 gap-3">
                {a.matched_required.length === 0 ? (
                  <p className="col-span-full text-sm text-slate-500 py-4">
                    No confirmed matches for required skills yet.
                  </p>
                ) : (
                  a.matched_required.map((sk) => (
                    <div
                      key={sk.skill_id}
                      className="p-4 rounded-xl bg-teal-50/70 border border-teal-200 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-sm text-[#10243A]">{sk.skill_name}</span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-white border border-teal-200 px-2.5 py-0.5 text-[11px] font-semibold text-[#0F766E] capitalize">
                          <CheckCircle2 className="h-3 w-3" /> {sk.proficiency}
                        </span>
                      </div>
                      <div className="text-xs text-slate-600">
                        {skillGroups[sk.skill_id]?.skillGroup || 'Matched'} · ID {sk.external_id}
                      </div>
                      <div className="text-xs text-slate-700">Evidence: {sk.evidence}</div>
                    </div>
                  ))
                )}
              </div>
            )}

            {activeTab === 'preferred' && (
              <div className="grid md:grid-cols-2 gap-3">
                {a.preferred_matched.map((sk) => (
                  <div
                    key={sk.skill_id}
                    className="p-4 rounded-xl bg-emerald-50/60 border border-emerald-200 space-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-sm text-[#10243A]">{sk.skill_name}</span>
                      <span className="text-xs font-semibold text-emerald-700">Bonus Matched ✓</span>
                    </div>
                    <div className="text-xs text-slate-600">Evidence: {sk.evidence}</div>
                  </div>
                ))}
                {a.preferred_missing.map((sk) => (
                  <div
                    key={sk.skill_id}
                    className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="font-bold text-sm text-[#10243A]">{sk.skill_name}</div>
                      <div className="text-xs text-slate-500">
                        {skillGroups[sk.skill_id]?.skillGroup || 'Bonus'} · Not in profile yet
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={addingSkillId === sk.skill_id}
                      onClick={() => void handleQuickAddSkill(sk.skill_id, sk.skill_name)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 px-3 py-1.5 text-xs font-semibold text-[#10243A] no-print"
                    >
                      <Plus className="h-3.5 w-3.5" /> Add
                    </button>
                  </div>
                ))}
                {a.preferred_matched.length === 0 && a.preferred_missing.length === 0 && (
                  <p className="col-span-full text-sm text-slate-500 py-4">
                    No preferred bonus skills specified for this target.
                  </p>
                )}
              </div>
            )}

            {activeTab === 'review' && (
              <div className="space-y-2.5">
                {a.uncertain_mappings.length === 0 ? (
                  <p className="text-sm text-slate-500 py-4">
                    No pending AI resume skill extractions awaiting review.
                  </p>
                ) : (
                  a.uncertain_mappings.map((u) => (
                    <div
                      key={u.skill_id}
                      className="p-4 rounded-xl bg-[#F2F5F8] border border-slate-200 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-center gap-2 font-bold text-sm text-[#10243A]">
                          <HelpCircle className="h-4 w-4 text-[#176B87]" />
                          {u.skill_name}
                          <span className="text-xs font-semibold text-[#176B87]">
                            ({Math.round(u.confidence * 100)}% confidence)
                          </span>
                        </div>
                        <div className="text-xs text-slate-600 mt-0.5">
                          Extracted phrase: &ldquo;{u.source_phrase}&rdquo;
                        </div>
                      </div>
                      <Link
                        to="/student/skills"
                        className="rounded-lg bg-[#176B87] text-white px-3.5 py-1.5 text-xs font-semibold"
                      >
                        Review in My Skills →
                      </Link>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>

          {/* Targeted Upskilling Resources + Aligned University Courses */}
          <div className="grid lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-bold text-[#10243A] text-sm flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-[#16A6A1]" />
                  Targeted Upskilling Resources ({result?.recommendedResources.length ?? 0})
                </h2>
                <Link to="/student/roadmap" className="text-xs font-semibold text-[#176B87] hover:underline">
                  Full Roadmap →
                </Link>
              </div>

              {a.recommended_next_steps.length > 0 && (
                <ul className="list-disc pl-5 text-xs text-slate-600 space-y-1 bg-slate-50 rounded-xl p-3 border border-slate-200/80">
                  {a.recommended_next_steps.map((step, i) => (
                    <li key={i}>{step}</li>
                  ))}
                </ul>
              )}

              <div className="space-y-2.5">
                {result?.recommendedResources.map((r) => (
                  <div
                    key={r.id}
                    className="p-3.5 rounded-xl bg-[#F2F5F8] border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <a
                        href={r.url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-sm font-bold text-[#176B87] hover:underline inline-flex items-center gap-1"
                      >
                        <BookOpen className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{r.title}</span>
                        <ExternalLink className="h-3 w-3 shrink-0" />
                      </a>
                      <div className="text-xs text-slate-600 mt-0.5">
                        Closes <strong>{r.skill_name}</strong> · {r.provider} ·{' '}
                        <span className="capitalize">{r.difficulty}</span>
                        {r.estimated_hours ? ` · ${r.estimated_hours}h` : ''}
                      </div>
                    </div>
                    <select
                      aria-label={`Progress for ${r.title}`}
                      value={r.progress_status ?? 'not_started'}
                      onChange={(e) =>
                        void handleResourceProgress(
                          r.id,
                          e.target.value as 'not_started' | 'in_progress' | 'completed',
                        )
                      }
                      className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white font-medium shrink-0"
                    >
                      <option value="not_started">Not Started</option>
                      <option value="in_progress">In Progress</option>
                      <option value="completed">Completed</option>
                    </select>
                  </div>
                ))}
              </div>
            </div>

            {/* University Courses Closing Gaps */}
            <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-sm space-y-3">
              <h2 className="font-bold text-[#10243A] text-sm flex items-center gap-2">
                <GraduationCap className="h-4 w-4 text-[#176B87]" />
                University Courses Teaching Missing Skills ({result?.relevantCourses?.length ?? 0})
              </h2>
              <p className="text-xs text-slate-500">
                Faculty-verified curriculum outcomes aligned with your unclosed gaps.
              </p>

              {!result?.relevantCourses || result.relevantCourses.length === 0 ? (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-xs text-slate-500">
                  No additional university course mappings needed for your current missing skills.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {result.relevantCourses.map((c, idx) => (
                    <div
                      key={`${c.course_id}-${c.skill_id}-${idx}`}
                      className="p-3.5 rounded-xl bg-white border border-slate-200 flex items-center justify-between gap-3"
                    >
                      <div>
                        <div className="text-sm font-bold text-[#10243A]">
                          {c.course_code}: {c.course_name}
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          {c.department} · Outcome {c.outcome_code}
                          {c.semester ? ` · ${c.semester}` : ''}
                        </div>
                      </div>
                      <span className="rounded-full bg-[#16A6A1]/15 text-[#0F766E] px-2.5 py-1 text-[11px] font-semibold shrink-0">
                        Teaches {c.skill_name}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
