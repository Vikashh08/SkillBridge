import React, { useCallback, useEffect, useState } from 'react';
import { BookmarkPlus, Plus, ShieldCheck, Sparkles, Trash2 } from 'lucide-react';
import { apiRequest } from '../../api/client';
import { DashboardLayout } from '../../components/DashboardLayout';
import type { JobPosting, OnetSkill } from '../../types';

interface CandidateMatch {
  studentId: string;
  fullName: string;
  education?: string;
  graduationYear?: number;
  applicationStatus?: string;
  portfolioAccessible: boolean;
  matchScore: number;
  explanation: string;
  matchedSkills: Array<{ skill_name: string }>;
  potentialGaps: Array<{ skill_name: string }>;
}

interface ApplicationItem {
  id: string;
  student_id: string;
  student_name: string;
  status: 'submitted' | 'shortlisted' | 'rejected' | 'selected';
  match_score: number;
  feedback_note?: string;
}

interface ShortlistItem {
  id: string;
  student_id: string;
  student_name: string;
  student_email: string;
  job_id: string;
  job_title: string;
  decision: 'shortlisted' | 'interviewing' | 'offer' | 'archived';
  notes?: string;
}

export function IndustryJobsPage() {
  const [jobs, setJobs] = useState<JobPosting[]>([]);
  const [skills, setSkills] = useState<OnetSkill[]>([]);
  const [shortlists, setShortlists] = useState<ShortlistItem[]>([]);
  const [selectedJobId, setSelectedJobId] = useState<string>('');
  const [candidates, setCandidates] = useState<CandidateMatch[]>([]);
  const [applications, setApplications] = useState<ApplicationItem[]>([]);
  const [feedbackDrafts, setFeedbackDrafts] = useState<Record<string, string>>({});
  const [portfolioPreview, setPortfolioPreview] = useState<{
    student: { full_name: string; headline?: string };
    portfolio?: { summary?: string; projects_json?: Array<{ title: string; description: string }> };
  } | null>(null);
  const [portfolioError, setPortfolioError] = useState<string | null>(null);

  // Create job form
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [opportunityType, setOpportunityType] = useState<
    'full_time' | 'internship' | 'sponsored_project' | 'guest_lecture'
  >('full_time');
  const [reqSkillId, setReqSkillId] = useState('');
  const [prefSkillId, setPrefSkillId] = useState('');
  const [aiExtractNote, setAiExtractNote] = useState<string | null>(null);

  const loadJobs = useCallback(async () => {
    const [jRes, sRes, shRes] = await Promise.all([
      apiRequest<{ jobs: JobPosting[] }>('/api/jobs/mine'),
      apiRequest<{ skills: OnetSkill[] }>('/api/onet/skills'),
      apiRequest<{ shortlists: ShortlistItem[] }>('/api/jobs/shortlists/mine'),
    ]);
    setJobs(jRes.jobs);
    setSkills(sRes.skills);
    setShortlists(shRes.shortlists);
    if (!selectedJobId && jRes.jobs[0]) setSelectedJobId(jRes.jobs[0].id);
    if (!reqSkillId && sRes.skills[0]) setReqSkillId(sRes.skills[0].id);
    if (!prefSkillId && sRes.skills[1]) setPrefSkillId(sRes.skills[1].id);
  }, [selectedJobId, reqSkillId, prefSkillId]);

  const loadJobDetails = useCallback(async (jobId: string) => {
    if (!jobId) return;
    const [cRes, aRes] = await Promise.all([
      apiRequest<{ candidates: CandidateMatch[] }>(`/api/jobs/${jobId}/candidates`),
      apiRequest<{ applications: ApplicationItem[] }>(`/api/jobs/${jobId}/applications`),
    ]);
    setCandidates(cRes.candidates);
    setApplications(aRes.applications);
  }, []);

  useEffect(() => {
    void loadJobs();
  }, [loadJobs]);

  useEffect(() => {
    if (selectedJobId) void loadJobDetails(selectedJobId);
  }, [selectedJobId, loadJobDetails]);

  const handleExtractJobSkills = async () => {
    setAiExtractNote(null);
    if (description.trim().length < 10) return;
    const res = await apiRequest<{
      extractions: Array<{ skill_id: string; skill_name: string; confidence: number }>;
    }>('/api/jobs/extract-skills', {
      method: 'POST',
      body: JSON.stringify({ description }),
    });
    if (res.extractions[0]) setReqSkillId(res.extractions[0].skill_id);
    if (res.extractions[1]) setPrefSkillId(res.extractions[1].skill_id);
    setAiExtractNote(
      res.extractions.length > 0
        ? `AI suggested: ${res.extractions.slice(0, 3).map((e) => e.skill_name).join(', ')}`
        : 'No O*NET skill phrases detected automatically; choose manually below.',
    );
  };

  const handleCreateJob = async (e: React.FormEvent) => {
    e.preventDefault();
    const skillPayload = [{ skillId: reqSkillId, requirementType: 'required', importance: 1.0 }];
    if (prefSkillId && prefSkillId !== reqSkillId) {
      skillPayload.push({ skillId: prefSkillId, requirementType: 'preferred', importance: 0.7 });
    }
    await apiRequest('/api/jobs', {
      method: 'POST',
      body: JSON.stringify({
        title,
        description,
        opportunityType,
        skills: skillPayload,
      }),
    });
    setTitle('');
    setDescription('');
    setAiExtractNote(null);
    await loadJobs();
  };

  const handleAppStatus = async (appId: string, status: ApplicationItem['status']) => {
    await apiRequest(`/api/jobs/applications/${appId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, feedbackNote: feedbackDrafts[appId] || undefined }),
    });
    await loadJobDetails(selectedJobId);
  };

  const handleShortlist = async (studentId: string, decision: ShortlistItem['decision'] = 'shortlisted') => {
    if (!selectedJobId) return;
    await apiRequest('/api/jobs/shortlists', {
      method: 'POST',
      body: JSON.stringify({
        jobId: selectedJobId,
        studentId,
        decision,
        notes: 'Saved from SkillBridge candidate ranking',
      }),
    });
    await loadJobs();
  };

  const handleRemoveShortlist = async (shortlistId: string) => {
    await apiRequest(`/api/jobs/shortlists/${shortlistId}`, { method: 'DELETE' });
    await loadJobs();
  };

  const viewPortfolio = async (studentId: string) => {
    setPortfolioError(null);
    setPortfolioPreview(null);
    try {
      const data = await apiRequest<typeof portfolioPreview>(`/api/portfolios/students/${studentId}`);
      setPortfolioPreview(data);
    } catch (err) {
      setPortfolioError(err instanceof Error ? err.message : 'Access denied');
    }
  };

  return (
    <DashboardLayout
      title="Opportunities, Candidate Matching & Shortlists"
      subtitle="Skill-only ranking without protected attributes; portfolio access respects student privacy boundaries"
    >
      <div className="grid lg:grid-cols-12 gap-6">
        {/* Left: Post Job + Job List + Shortlists */}
        <div className="lg:col-span-5 space-y-6">
          <form
            onSubmit={handleCreateJob}
            className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-3"
          >
            <h2 className="font-bold text-[#12203A] flex items-center gap-2">
              <Plus className="h-4 w-4 text-[#2767B5]" /> Post New Opportunity
            </h2>
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Role Title (e.g., Backend Software Engineer)"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <select
              value={opportunityType}
              onChange={(e) => setOpportunityType(e.target.value as typeof opportunityType)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="full_time">Full-Time Job</option>
              <option value="internship">Internship</option>
              <option value="sponsored_project">Industry-Sponsored Project</option>
              <option value="guest_lecture">Guest Lecture / Workshop</option>
            </select>
            <textarea
              required
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe technical responsibilities and deliverables..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => void handleExtractJobSkills()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#12203A] px-3 py-1.5 text-xs font-semibold text-white"
              >
                <Sparkles className="h-3.5 w-3.5 text-[#1AA097]" /> AI Extract O*NET Skills
              </button>
              {aiExtractNote && <span className="text-[11px] text-[#1AA097]">{aiExtractNote}</span>}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Required O*NET Skill</label>
                <select
                  value={reqSkillId}
                  onChange={(e) => setReqSkillId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs bg-white"
                >
                  {skills.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Preferred O*NET Skill</label>
                <select
                  value={prefSkillId}
                  onChange={(e) => setPrefSkillId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs bg-white"
                >
                  {skills.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
              </div>
            </div>
            <button
              type="submit"
              className="w-full rounded-lg bg-[#2767B5] hover:bg-blue-600 px-4 py-2 text-sm font-semibold text-white"
            >
              Publish Opportunity
            </button>
          </form>

          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-2">
            <h3 className="font-bold text-[#12203A] mb-2">Select Job to Review</h3>
            {jobs.map((j) => (
              <button
                key={j.id}
                onClick={() => setSelectedJobId(j.id)}
                className={`w-full text-left p-3 rounded-lg border transition-colors ${
                  selectedJobId === j.id
                    ? 'bg-[#12203A] text-white border-[#12203A]'
                    : 'bg-[#F1F5F9] text-[#12203A] border-slate-200'
                }`}
              >
                <div className="font-semibold text-sm">{j.title}</div>
                <div className="text-xs opacity-80">{j.applicant_count ?? 0} applicant(s)</div>
              </button>
            ))}
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
            <h3 className="font-bold text-[#12203A] mb-3">Saved Shortlists ({shortlists.length})</h3>
            <div className="space-y-2">
              {shortlists.map((sh) => (
                <div
                  key={sh.id}
                  className="p-3 rounded-lg bg-[#F1F5F9] border border-slate-200 flex items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <div className="font-semibold text-[#12203A]">{sh.student_name}</div>
                    <div className="text-slate-600">
                      {sh.job_title} · <span className="capitalize font-medium text-[#1AA097]">{sh.decision}</span>
                    </div>
                  </div>
                  <button
                    onClick={() => void handleRemoveShortlist(sh.id)}
                    className="text-slate-400 hover:text-red-600 p-1"
                    title="Remove from shortlist"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
              {shortlists.length === 0 && (
                <p className="text-xs text-slate-500">No candidates shortlisted yet.</p>
              )}
            </div>
          </div>
        </div>

        {/* Right: Ranked Candidates & Applications */}
        <div className="lg:col-span-7 space-y-6">
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
            <h2 className="font-bold text-[#12203A] mb-1">Skill-Ranked Eligible Candidates</h2>
            <p className="text-xs text-slate-500 mb-4 flex items-center gap-1">
              <ShieldCheck className="h-3.5 w-3.5 text-[#1AA097]" />
              Ranked strictly on confirmed O*NET skills and evidence; no personal attributes used.
            </p>
            <div className="space-y-3">
              {candidates.map((c) => (
                <div key={c.studentId} className="p-4 rounded-lg bg-[#F1F5F9] border border-slate-200">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="font-semibold text-[#12203A]">{c.fullName}</div>
                      <div className="text-xs text-slate-600">
                        {c.education ?? 'Student'} {c.graduationYear ? `· Class of ${c.graduationYear}` : ''}
                      </div>
                    </div>
                    <div className="text-right">
                      <span className="rounded-full bg-[#1AA097]/15 text-[#1AA097] px-3 py-1 text-xs font-bold">
                        {Math.round(c.matchScore)}% Match
                      </span>
                    </div>
                  </div>
                  <p className="text-xs text-slate-600 mt-2">{c.explanation}</p>
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs text-slate-500">
                      Matched: {c.matchedSkills.map((m) => m.skill_name).join(', ') || 'None'}
                    </div>
                    <div className="flex items-center gap-3">
                      <button
                        onClick={() => void handleShortlist(c.studentId, 'shortlisted')}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#1AA097] hover:underline"
                      >
                        <BookmarkPlus className="h-3.5 w-3.5" /> Shortlist
                      </button>
                      <button
                        onClick={() => void viewPortfolio(c.studentId)}
                        className="text-xs font-semibold text-[#2767B5] hover:underline"
                      >
                        Inspect Portfolio
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Applications Status & Feedback */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
            <h2 className="font-bold text-[#12203A] mb-3">Applicants &amp; Structured Feedback ({applications.length})</h2>
            <div className="space-y-3">
              {applications.map((a) => (
                <div key={a.id} className="p-3.5 rounded-lg bg-[#F1F5F9] border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="font-semibold text-sm text-[#12203A]">{a.student_name}</div>
                      <div className="text-xs text-slate-500">Match Score: {Math.round(Number(a.match_score))}%</div>
                    </div>
                    <select
                      value={a.status}
                      onChange={(e) => void handleAppStatus(a.id, e.target.value as ApplicationItem['status'])}
                      className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
                    >
                      <option value="submitted">Submitted</option>
                      <option value="shortlisted">Shortlisted</option>
                      <option value="selected">Selected</option>
                      <option value="rejected">Rejected</option>
                    </select>
                  </div>
                  <div className="flex gap-2">
                    <input
                      value={feedbackDrafts[a.id] ?? a.feedback_note ?? ''}
                      onChange={(e) => setFeedbackDrafts({ ...feedbackDrafts, [a.id]: e.target.value })}
                      placeholder="Add structured interview or skill feedback for the applicant..."
                      className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
                    />
                    <button
                      type="button"
                      onClick={() => void handleAppStatus(a.id, a.status)}
                      className="rounded-lg bg-[#12203A] px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      Save Note
                    </button>
                  </div>
                </div>
              ))}
              {applications.length === 0 && (
                <p className="text-xs text-slate-500">No applications submitted for this posting yet.</p>
              )}
            </div>
          </div>

          {portfolioError && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-sm text-amber-800">
              {portfolioError}
            </div>
          )}

          {portfolioPreview && (
            <div className="bg-white rounded-xl border border-[#1AA097] p-5 shadow-sm">
              <div className="font-bold text-[#12203A]">
                Portfolio Preview: {portfolioPreview.student.full_name}
              </div>
              <p className="text-xs text-slate-600 mt-1">{portfolioPreview.portfolio?.summary}</p>
              <div className="mt-3 space-y-2">
                {portfolioPreview.portfolio?.projects_json?.map((p, idx) => (
                  <div key={idx} className="p-3 rounded bg-[#F1F5F9] text-xs">
                    <div className="font-semibold text-[#12203A]">{p.title}</div>
                    <div className="text-slate-600 mt-0.5">{p.description}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
