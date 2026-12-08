import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  Briefcase,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  GraduationCap,
  MapPin,
  Sparkles,
  Target,
} from 'lucide-react';
import { apiRequest } from '../../api/client';
import type { JobPosting } from '../../types';
import { SlideDrawer } from './SlideDrawer';

export interface JobRequirementSkill {
  skillId: string;
  skillName: string;
  externalId: string;
  requirementType: 'required' | 'preferred';
  importance: number;
  expectedProficiency: string;
  sourcePhrase?: string | null;
}

export interface JobDetailModel {
  id: string;
  title: string;
  description: string;
  opportunity_type: string;
  location: string;
  work_mode: string;
  duration?: string | null;
  eligibility?: string | null;
  deadline?: string | null;
  organization_name: string;
  industry?: string | null;
  soc_code?: string | null;
  occupation_title?: string | null;
  skills: JobRequirementSkill[];
}

interface LiveMatchPreview {
  score: number;
  explanation: string;
  matchedRequiredIds: Set<string>;
  missingRequiredIds: Set<string>;
}

/** Formats enum keys like full_time or sponsored_project into readable labels. */
export function formatOpportunityType(type: string): string {
  return type
    .split('_')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

/**
 * Full Job Description & Requirements slide-over drawer shared across
 * Job Opportunities and Learning Roadmap opportunity recommendations.
 */
export function JobDetailsDrawer({
  job,
  onClose,
  alreadyApplied = false,
  applicationStatus,
  onApply,
}: {
  job: JobDetailModel | JobPosting | null;
  onClose: () => void;
  alreadyApplied?: boolean;
  applicationStatus?: string;
  onApply?: (jobId: string, coverNote: string) => Promise<void>;
}) {
  const [matchPreview, setMatchPreview] = useState<LiveMatchPreview | null>(null);
  const [loadingMatch, setLoadingMatch] = useState(false);
  const [coverNote, setCoverNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!job) {
      setMatchPreview(null);
      return;
    }
    let cancelled = false;
    setLoadingMatch(true);
    setCoverNote('');
    apiRequest<{
      analysis?: {
        score: number;
        explanation: string;
        matched_required?: Array<{ skill_id: string }>;
        missing_required?: Array<{ skill_id: string }>;
      };
    }>('/api/matches/analyze', {
      method: 'POST',
      body: JSON.stringify({ jobId: job.id }),
    })
      .then((res) => {
        if (cancelled || !res.analysis) return;
        setMatchPreview({
          score: Math.round(res.analysis.score),
          explanation: res.analysis.explanation,
          matchedRequiredIds: new Set((res.analysis.matched_required ?? []).map((m) => m.skill_id)),
          missingRequiredIds: new Set((res.analysis.missing_required ?? []).map((m) => m.skill_id)),
        });
      })
      .catch(() => {
        if (!cancelled) setMatchPreview(null);
      })
      .finally(() => {
        if (!cancelled) setLoadingMatch(false);
      });

    return () => {
      cancelled = true;
    };
  }, [job]);

  const requiredSkills = (job?.skills ?? []).filter((s) => s.requirementType === 'required');
  const preferredSkills = (job?.skills ?? []).filter((s) => s.requirementType === 'preferred');

  const handleApplyClick = async () => {
    if (!job || !onApply || submitting) return;
    setSubmitting(true);
    try {
      await onApply(job.id, coverNote.trim() || 'Submitted via SkillBridge Student Portal');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SlideDrawer
      open={Boolean(job)}
      onClose={onClose}
      size="lg"
      title={job?.title ?? 'Job Description'}
      subtitle={
        job
          ? `${job.organization_name} · ${job.location} (${formatOpportunityType(job.work_mode)})`
          : undefined
      }
    >
      {job && (
        <div className="space-y-6">
          {/* Role Meta Banner */}
          <div className="rounded-2xl border border-slate-200 bg-gradient-to-br from-[#F2F5F8] to-white p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="h-10 w-10 rounded-xl bg-[#10243A] text-white font-bold flex items-center justify-center text-sm">
                  {job.organization_name.slice(0, 2).toUpperCase()}
                </div>
                <div>
                  <div className="text-sm font-bold text-[#10243A] flex items-center gap-1.5">
                    <Building2 className="h-3.5 w-3.5 text-[#176B87]" />
                    {job.organization_name}
                  </div>
                  <div className="text-xs text-slate-500">
                    {job.industry || 'Industry Partner'}
                    {job.soc_code && job.occupation_title
                      ? ` · O*NET ${job.soc_code} (${job.occupation_title})`
                      : ''}
                  </div>
                </div>
              </div>
              <span className="rounded-full bg-[#176B87]/10 text-[#176B87] px-3 py-1 text-xs font-semibold">
                {formatOpportunityType(job.opportunity_type)}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2 border-t border-slate-200/80 text-xs">
              <div className="rounded-xl bg-white border border-slate-200/80 p-2.5">
                <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold flex items-center gap-1">
                  <MapPin className="h-3 w-3" /> Mode & Place
                </div>
                <div className="font-semibold text-[#10243A] mt-0.5 capitalize">
                  {job.work_mode} · {job.location}
                </div>
              </div>
              <div className="rounded-xl bg-white border border-slate-200/80 p-2.5">
                <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold flex items-center gap-1">
                  <Clock className="h-3 w-3" /> Duration
                </div>
                <div className="font-semibold text-[#10243A] mt-0.5">
                  {job.duration || 'Permanent / Standard'}
                </div>
              </div>
              <div className="rounded-xl bg-white border border-slate-200/80 p-2.5">
                <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold flex items-center gap-1">
                  <Calendar className="h-3 w-3" /> Deadline
                </div>
                <div className="font-semibold text-[#10243A] mt-0.5">
                  {job.deadline ? new Date(job.deadline).toLocaleDateString() : 'Rolling Review'}
                </div>
              </div>
              <div className="rounded-xl bg-white border border-slate-200/80 p-2.5">
                <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold flex items-center gap-1">
                  <Briefcase className="h-3 w-3" /> Fit Summary
                </div>
                <div className="font-semibold text-[#16A6A1] mt-0.5">
                  {loadingMatch
                    ? 'Calculating...'
                    : matchPreview
                      ? `${matchPreview.score}% Skill Match`
                      : `${job.skills.length} Key Skills`}
                </div>
              </div>
            </div>
          </div>

          {/* Live AI Match Assessment */}
          {matchPreview && (
            <div className="rounded-2xl border border-[#16A6A1]/30 bg-teal-50/60 p-4 flex items-start gap-3">
              <Sparkles className="h-5 w-5 text-[#176B87] shrink-0 mt-0.5" />
              <div className="text-xs space-y-1">
                <div className="font-bold text-[#10243A]">
                  Your Readiness Score: {matchPreview.score}%
                </div>
                <p className="text-slate-600 leading-relaxed">{matchPreview.explanation}</p>
              </div>
            </div>
          )}

          {/* Full Role Description */}
          <div>
            <h3 className="text-sm font-bold text-[#10243A] mb-2">Role Overview & Responsibilities</h3>
            <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line bg-slate-50/70 rounded-xl border border-slate-200/80 p-4">
              {job.description}
            </p>
          </div>

          {/* Eligibility */}
          {job.eligibility && (
            <div className="rounded-xl border border-slate-200 p-3.5 flex items-start gap-2.5 bg-white">
              <GraduationCap className="h-4 w-4 text-[#176B87] shrink-0 mt-0.5" />
              <div className="text-xs">
                <span className="font-bold text-[#10243A]">Eligibility Criteria: </span>
                <span className="text-slate-600">{job.eligibility}</span>
              </div>
            </div>
          )}

          {/* Required Skills Breakdown */}
          <div>
            <div className="flex items-center justify-between mb-2.5">
              <h3 className="text-sm font-bold text-[#10243A] flex items-center gap-1.5">
                <Target className="h-4 w-4 text-[#176B87]" />
                Required Skills & Qualifications ({requiredSkills.length})
              </h3>
              <span className="text-[11px] text-slate-500">Must-have competencies</span>
            </div>
            {requiredSkills.length === 0 ? (
              <p className="text-xs text-slate-500">No mandatory skills specified.</p>
            ) : (
              <div className="space-y-2.5">
                {requiredSkills.map((sk) => {
                  const hasMatch = matchPreview?.matchedRequiredIds.has(sk.skillId);
                  const isMissing = matchPreview?.missingRequiredIds.has(sk.skillId);
                  const weightPct = Math.round((sk.importance ?? 0.8) * 100);
                  return (
                    <div
                      key={sk.skillId}
                      className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-sm text-[#10243A]">
                            {sk.skillName}
                          </span>
                          <span className="text-[11px] text-slate-400">{sk.externalId}</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-700 capitalize">
                            Target: {sk.expectedProficiency}
                          </span>
                          {hasMatch && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                              <CheckCircle2 className="h-3 w-3" /> Matched
                            </span>
                          )}
                          {isMissing && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[11px] font-semibold text-amber-700">
                              <AlertCircle className="h-3 w-3" /> Gap
                            </span>
                          )}
                        </div>
                      </div>
                      {sk.sourcePhrase && (
                        <div className="text-xs text-slate-600">
                          Role requirement: <span className="font-medium text-slate-800">{sk.sourcePhrase}</span>
                        </div>
                      )}
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#176B87]"
                            style={{ width: `${Math.min(100, Math.max(15, weightPct))}%` }}
                          />
                        </div>
                        <span className="text-[11px] font-medium text-slate-500">
                          {weightPct}% priority
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Preferred Skills Breakdown */}
          {preferredSkills.length > 0 && (
            <div>
              <h3 className="text-sm font-bold text-[#10243A] mb-2.5">
                Preferred / Bonus Skills ({preferredSkills.length})
              </h3>
              <div className="grid sm:grid-cols-2 gap-2.5">
                {preferredSkills.map((sk) => (
                  <div
                    key={sk.skillId}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#10243A]">{sk.skillName}</span>
                      <span className="capitalize text-slate-500">{sk.expectedProficiency}</span>
                    </div>
                    {sk.sourcePhrase && <p className="text-slate-600">{sk.sourcePhrase}</p>}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Action Footer */}
          <div className="pt-4 border-t border-slate-200 space-y-3">
            {onApply && !alreadyApplied && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Quick Note to Recruiter (Optional)
                </label>
                <textarea
                  rows={2}
                  value={coverNote}
                  onChange={(e) => setCoverNote(e.target.value)}
                  placeholder="Highlight relevant projects, coursework, or availability..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <Link
                to={`/student/skill-gap?jobId=${job.id}`}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-4 py-2.5 text-xs font-semibold text-[#10243A] hover:bg-slate-50"
              >
                Open Full Skill Gap Breakdown
              </Link>

              {onApply && (
                <button
                  type="button"
                  disabled={alreadyApplied || submitting}
                  onClick={() => void handleApplyClick()}
                  className="inline-flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-xs font-semibold text-white transition-colors disabled:bg-slate-300"
                  style={{
                    backgroundColor: alreadyApplied ? undefined : 'var(--sb-primary)',
                  }}
                >
                  {alreadyApplied
                    ? `Applied${applicationStatus ? ` (${applicationStatus})` : ''}`
                    : submitting
                      ? 'Submitting...'
                      : 'Submit Application'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </SlideDrawer>
  );
}
