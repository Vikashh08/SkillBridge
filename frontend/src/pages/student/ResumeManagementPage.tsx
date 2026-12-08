import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  Download,
  Eye,
  FileText,
  Plus,
  Sparkles,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { API_BASE, apiRequest } from '../../api/client';
import { DashboardLayout } from '../../components/DashboardLayout';
import { SlideDrawer } from '../../components/student/SlideDrawer';
import { StudentHubTabs } from '../../components/student/StudentHubTabs';
import type { JobPosting } from '../../types';

interface ResumeRow {
  id: string;
  original_filename: string;
  file_size_bytes: number;
  version_label?: string | null;
  target_role?: string | null;
  is_primary?: boolean;
  extracted_text?: string | null;
  created_at: string;
}

interface ParsedSections {
  technicalSkills: string[];
  softSkills: string[];
  education: string[];
  projects: string[];
  workExperience: string[];
  certifications: string[];
}

interface ExtractionRow {
  id: string;
  source_text: string;
  skill_name: string;
  review_status: 'pending_review' | 'confirmed' | 'corrected' | 'rejected';
}

interface ResumeAnalysisResponse {
  resumeId: string;
  extractions: ExtractionRow[];
  parsedSections: ParsedSections;
  missingProfileInfo: string[];
  jobComparison: {
    jobId: string;
    jobTitle: string;
    matchedSkills: string[];
    missingSkills: string[];
    readinessPct: number;
  } | null;
}

export function ResumeManagementPage() {
  const [resumes, setResumes] = useState<ResumeRow[]>([]);
  const [selectedResumeId, setSelectedResumeId] = useState<string>('');
  const [analysis, setAnalysis] = useState<ResumeAnalysisResponse | null>(null);
  const [jobs, setJobs] = useState<JobPosting[]>([]);
  const [compareJobId, setCompareJobId] = useState('');
  const [activeTab, setActiveTab] = useState<'skills' | 'highlights' | 'compare'>('skills');

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [versionLabel, setVersionLabel] = useState('v1.0');
  const [targetRole, setTargetRole] = useState('');
  const [isPrimary, setIsPrimary] = useState(true);
  const [msg, setMsg] = useState<string | null>(null);
  const [previewText, setPreviewText] = useState<string | null>(null);

  const loadAnalysis = useCallback(async (resumeId: string, jobId?: string) => {
    if (!resumeId) return;
    const qs = jobId ? `?jobId=${encodeURIComponent(jobId)}` : '';
    const res = await apiRequest<ResumeAnalysisResponse>(`/api/ai/resume-analysis/${resumeId}${qs}`);
    setAnalysis(res);
  }, []);

  const loadAll = useCallback(async () => {
    const [resList, jobsRes] = await Promise.all([
      apiRequest<{ resumes: ResumeRow[] }>('/api/students/me/resumes'),
      apiRequest<{ jobs: JobPosting[] }>('/api/jobs'),
    ]);
    setResumes(resList.resumes);
    setJobs(jobsRes.jobs);
    const activeId = selectedResumeId || resList.resumes[0]?.id || '';
    if (activeId) {
      setSelectedResumeId(activeId);
      await loadAnalysis(activeId, compareJobId);
    }
  }, [selectedResumeId, compareJobId, loadAnalysis]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) return;
    setMsg(null);
    const fd = new FormData();
    fd.append('file', file);
    fd.append('versionLabel', versionLabel);
    if (targetRole.trim()) fd.append('targetRole', targetRole.trim());
    fd.append('isPrimary', String(isPrimary));

    const res = await apiRequest<{ document: ResumeRow; proposedSkills: unknown[] }>(
      '/api/students/me/resumes',
      { method: 'POST', body: fd },
    );
    setFile(null);
    setDrawerOpen(false);
    setSelectedResumeId(res.document.id);
    setMsg(
      `Uploaded "${res.document.original_filename}". Found ${res.proposedSkills.length} skill suggestion(s) to review.`,
    );
    await loadAll();
    await loadAnalysis(res.document.id, compareJobId);
  };

  const handleSetPrimary = async (resumeId: string) => {
    await apiRequest(`/api/students/me/resumes/${resumeId}`, {
      method: 'PATCH',
      body: JSON.stringify({ isPrimary: true }),
    });
    await loadAll();
  };

  const handleDelete = async (resumeId: string) => {
    await apiRequest(`/api/students/me/resumes/${resumeId}`, { method: 'DELETE' });
    if (selectedResumeId === resumeId) {
      setSelectedResumeId('');
      setAnalysis(null);
    }
    await loadAll();
  };

  const handleReviewSkill = async (mappingId: string, action: 'confirm' | 'reject') => {
    await apiRequest(`/api/students/me/skill-extractions/${mappingId}/review`, {
      method: 'POST',
      body: JSON.stringify({ action, proficiency: 'intermediate' }),
    });
    if (selectedResumeId) await loadAnalysis(selectedResumeId, compareJobId);
  };

  return (
    <DashboardLayout
      title="Portfolio"
      subtitle="Upload resume versions, review AI-suggested skills, and compare against jobs."
      actions={
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          className="inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold text-white"
          style={{ backgroundColor: 'var(--sb-primary)' }}
        >
          <Plus className="h-4 w-4" /> Upload Resume
        </button>
      }
    >
      <StudentHubTabs hub="portfolio" />

      {msg && (
        <div className="mb-5 rounded-xl bg-teal-50 border border-teal-200 px-4 py-3 text-sm font-medium text-[#0F766E]">
          {msg}
        </div>
      )}

      {previewText !== null && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[80vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="bg-[#12203A] text-white px-5 py-3 flex items-center justify-between">
              <span className="font-semibold text-sm">Resume Text Preview</span>
              <button onClick={() => setPreviewText(null)}>
                <X className="h-5 w-5" />
              </button>
            </div>
            <pre className="p-5 text-xs text-slate-700 whitespace-pre-wrap overflow-y-auto font-mono">
              {previewText || 'No readable text extracted from this document.'}
            </pre>
          </div>
        </div>
      )}

      {resumes.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-3 shadow-sm">
          <FileText className="h-10 w-10 text-[#2767B5] mx-auto" />
          <h3 className="text-base font-bold text-[#12203A]">No resume uploaded yet</h3>
          <p className="text-sm text-slate-500 max-w-md mx-auto">
            Upload your resume in PDF, DOCX, or TXT format to automatically detect your skills and fill gaps faster.
          </p>
          <button
            onClick={() => setDrawerOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-[#2767B5] hover:bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white"
          >
            <Plus className="h-4 w-4" /> Upload Your First Resume
          </button>
        </div>
      ) : (
        <div className="grid lg:grid-cols-12 gap-6">
          {/* Left: Compact Versions List */}
          <div className="lg:col-span-4 space-y-3">
            <h2 className="text-sm font-bold text-[#12203A]">Your Resume Versions ({resumes.length})</h2>
            {resumes.map((r) => (
              <div
                key={r.id}
                onClick={() => {
                  setSelectedResumeId(r.id);
                  void loadAnalysis(r.id, compareJobId);
                }}
                className={`p-4 rounded-2xl border cursor-pointer transition-all bg-white shadow-sm ${
                  selectedResumeId === r.id ? 'border-[#2767B5] ring-2 ring-[#2767B5]/10' : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-bold text-sm text-[#12203A] truncate">
                        {r.original_filename}
                      </span>
                      {r.is_primary && (
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-teal-50 text-[#0F766E] border border-teal-200 px-2 py-0.5 text-[10px] font-bold">
                          <Star className="h-2.5 w-2.5 fill-current" /> Primary
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {r.version_label ?? 'Standard'} {r.target_role ? `· ${r.target_role}` : ''} ·{' '}
                      {Math.round(r.file_size_bytes / 1024)} KB
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                    <button
                      onClick={() => setPreviewText(r.extracted_text ?? '')}
                      className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500"
                      title="Preview text"
                    >
                      <Eye className="h-4 w-4" />
                    </button>
                    <a
                      href={`${API_BASE}/api/portfolios/documents/${r.id}/download`}
                      className="p-1.5 rounded-lg hover:bg-slate-100 text-[#2767B5]"
                      title="Download"
                    >
                      <Download className="h-4 w-4" />
                    </a>
                    <button
                      onClick={() => void handleDelete(r.id)}
                      className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-red-600"
                      title="Delete"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
                {!r.is_primary && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      void handleSetPrimary(r.id);
                    }}
                    className="mt-2 text-xs font-semibold text-[#1AA097] hover:underline"
                  >
                    Make Primary Resume
                  </button>
                )}
              </div>
            ))}
          </div>

          {/* Right: Tabbed AI Insights Panel */}
          <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
            {analysis ? (
              <>
                <div className="flex flex-wrap gap-2 mb-5 pb-4 border-b border-slate-100">
                  <button
                    onClick={() => setActiveTab('skills')}
                    className={`px-4 py-2 rounded-xl text-xs font-semibold ${
                      activeTab === 'skills' ? 'bg-[#12203A] text-white' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    Detected Skills ({analysis.extractions.length})
                  </button>
                  <button
                    onClick={() => setActiveTab('highlights')}
                    className={`px-4 py-2 rounded-xl text-xs font-semibold ${
                      activeTab === 'highlights' ? 'bg-[#12203A] text-white' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    Resume Highlights
                  </button>
                  <button
                    onClick={() => setActiveTab('compare')}
                    className={`px-4 py-2 rounded-xl text-xs font-semibold ${
                      activeTab === 'compare' ? 'bg-[#12203A] text-white' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    Compare With Job
                  </button>
                </div>

                {activeTab === 'skills' && (
                  <div className="space-y-3">
                    <p className="text-xs text-slate-500">
                      Review the skills our AI spotted in your resume and approve the ones you want on your profile.
                    </p>
                    {analysis.extractions.length === 0 ? (
                      <p className="text-sm text-slate-500 py-4">No skill matches detected in this file.</p>
                    ) : (
                      analysis.extractions.map((ex) => (
                        <div
                          key={ex.id}
                          className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3 text-sm"
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-[#10243A]">{ex.skill_name}</span>
                            {ex.review_status === 'pending_review' ? (
                              <>
                                <span className="rounded-full bg-blue-50 text-[#176B87] border border-blue-200 px-2 py-0.5 text-[11px] font-semibold">
                                  AI suggested
                                </span>
                                <span className="rounded-full bg-amber-50 text-amber-700 border border-amber-200 px-2 py-0.5 text-[11px] font-semibold">
                                  Needs review
                                </span>
                              </>
                            ) : ex.review_status === 'confirmed' || ex.review_status === 'corrected' ? (
                              <span className="rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 text-[11px] font-semibold">
                                Student approved
                              </span>
                            ) : (
                              <span className="rounded-full bg-slate-100 text-slate-500 px-2 py-0.5 text-[11px]">
                                Rejected
                              </span>
                            )}
                          </div>
                          {ex.review_status === 'pending_review' && (
                            <div className="flex gap-2">
                              <button
                                onClick={() => void handleReviewSkill(ex.id, 'confirm')}
                                className="inline-flex items-center gap-1 rounded-lg bg-[#16A6A1] text-white px-3 py-1 text-xs font-semibold"
                              >
                                <Check className="h-3.5 w-3.5" /> Approve
                              </button>
                              <button
                                onClick={() => void handleReviewSkill(ex.id, 'reject')}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-700"
                              >
                                <X className="h-3.5 w-3.5" /> Skip
                              </button>
                            </div>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                )}

                {activeTab === 'highlights' && (
                  <div className="space-y-4">
                    <div className="grid sm:grid-cols-2 gap-4 text-xs">
                      <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                        <div className="font-bold text-[#12203A] mb-1.5">Technical Skills Mentioned</div>
                        <div className="flex flex-wrap gap-1.5">
                          {(analysis.parsedSections?.technicalSkills ?? []).map((s) => (
                            <span key={s} className="rounded bg-white px-2 py-0.5 border border-slate-200 font-medium">
                              {s}
                            </span>
                          ))}
                        </div>
                      </div>
                      <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                        <div className="font-bold text-[#12203A] mb-1.5">Education Lines Found</div>
                        <ul className="space-y-1 text-slate-600 list-disc list-inside">
                          {(analysis.parsedSections?.education ?? []).map((e, i) => <li key={i}>{e}</li>)}
                          {(analysis.parsedSections?.education ?? []).length === 0 && <li>None spotted</li>}
                        </ul>
                      </div>
                      <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 sm:col-span-2">
                        <div className="font-bold text-[#12203A] mb-1.5">Projects &amp; Experience Lines Found</div>
                        <ul className="space-y-1 text-slate-600 list-disc list-inside">
                          {[...(analysis.parsedSections?.projects ?? []), ...(analysis.parsedSections?.workExperience ?? [])]
                            .slice(0, 5)
                            .map((item, i) => <li key={i}>{item}</li>)}
                        </ul>
                      </div>
                    </div>

                    {analysis.missingProfileInfo.length > 0 && (
                      <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs space-y-1.5">
                        <div className="font-bold text-amber-900 flex items-center gap-1.5">
                          <AlertCircle className="h-4 w-4" /> Profile Suggestions
                        </div>
                        <ul className="list-disc list-inside text-amber-800 space-y-1">
                          {analysis.missingProfileInfo.map((hint, idx) => <li key={idx}>{hint}</li>)}
                        </ul>
                      </div>
                    )}
                  </div>
                )}

                {activeTab === 'compare' && (
                  <div className="space-y-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Pick a Job to Compare Against This Resume
                      </label>
                      <select
                        value={compareJobId}
                        onChange={(e) => {
                          setCompareJobId(e.target.value);
                          if (selectedResumeId) void loadAnalysis(selectedResumeId, e.target.value);
                        }}
                        className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white"
                      >
                        <option value="">Choose a job opportunity...</option>
                        {jobs.map((j) => (
                          <option key={j.id} value={j.id}>
                            {j.title} ({j.organization_name})
                          </option>
                        ))}
                      </select>
                    </div>
                    {analysis.jobComparison && (
                      <div className="p-5 rounded-xl bg-slate-50 border border-slate-200 space-y-3 text-sm">
                        <div className="font-bold text-[#2767B5] text-base">
                          Match Score: {analysis.jobComparison.readinessPct}%
                        </div>
                        <div>
                          <span className="font-semibold text-emerald-700">Covered on Resume: </span>
                          {analysis.jobComparison.matchedSkills.join(', ') || 'None yet'}
                        </div>
                        <div>
                          <span className="font-semibold text-rose-700">Missing from Resume: </span>
                          {analysis.jobComparison.missingSkills.join(', ') || 'None!'}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </>
            ) : (
              <div className="py-12 text-center text-sm text-slate-500">
                Select a resume on the left to inspect its AI insights.
              </div>
            )}
          </div>
        </div>
      )}

      <SlideDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title="Upload Resume"
        subtitle="Supported formats: PDF, DOCX, TXT, and Markdown."
      >
        <form onSubmit={handleUpload} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Version Label</label>
              <input
                value={versionLabel}
                onChange={(e) => setVersionLabel(e.target.value)}
                placeholder="e.g. v2.0"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Target Role</label>
              <input
                value={targetRole}
                onChange={(e) => setTargetRole(e.target.value)}
                placeholder="e.g. Full-Stack Dev"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <label className="block border-2 border-dashed border-slate-300 hover:border-[#2767B5] rounded-2xl p-6 text-center cursor-pointer bg-slate-50">
            <Sparkles className="h-7 w-7 text-[#2767B5] mx-auto mb-2" />
            <div className="text-sm font-semibold text-[#12203A]">
              {file ? file.name : 'Click to choose your resume file'}
            </div>
            <div className="text-xs text-slate-500 mt-1">PDF, DOCX, TXT, or MD (max 10 MB)</div>
            <input
              type="file"
              accept=".pdf,.docx,.txt,.md"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              className="hidden"
            />
          </label>

          <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={isPrimary}
              onChange={(e) => setIsPrimary(e.target.checked)}
            />
            Use this as my primary active resume
          </label>

          <button
            type="submit"
            disabled={!file}
            className="w-full rounded-xl bg-[#2767B5] hover:bg-blue-600 disabled:opacity-50 py-2.5 text-sm font-semibold text-white"
          >
            Upload &amp; Analyze
          </button>
        </form>
      </SlideDrawer>
    </DashboardLayout>
  );
}
