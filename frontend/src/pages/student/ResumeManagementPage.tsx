import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  Download,
  Eye,
  FileText,
  Sparkles,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { API_BASE, apiRequest } from '../../api/client';
import { DashboardLayout } from '../../components/DashboardLayout';
import type { JobPosting } from '../../types';

interface ResumeRow {
  id: string;
  original_filename: string;
  mime_type: string;
  file_size_bytes: number;
  sha256_digest?: string;
  version_label?: string | null;
  target_role?: string | null;
  is_primary?: boolean;
  extracted_text?: string | null;
  parsed_sections?: ParsedSections | null;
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
  evidence_span?: string;
  skill_id: string;
  skill_name: string;
  external_id: string;
  confidence: number;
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

  // Upload state
  const [file, setFile] = useState<File | null>(null);
  const [versionLabel, setVersionLabel] = useState('v1.0');
  const [targetRole, setTargetRole] = useState('');
  const [isPrimary, setIsPrimary] = useState(true);
  const [uploadMsg, setUploadMsg] = useState<string | null>(null);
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
    setUploadMsg(null);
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
    setSelectedResumeId(res.document.id);
    setUploadMsg(
      `Uploaded "${res.document.original_filename}". Extracted ${res.proposedSkills.length} O*NET skill proposal(s) for review.`,
    );
    await loadAll();
    await loadAnalysis(res.document.id, compareJobId);
  };

  const handleReanalyze = async (resumeId: string) => {
    await apiRequest(`/api/ai/resume-analysis/${resumeId}`, { method: 'POST' });
    await loadAnalysis(resumeId, compareJobId);
    setUploadMsg('AI resume extraction refreshed.');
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
      title="Resume Management & AI Analysis"
      subtitle="Upload PDF/DOCX/TXT versions, inspect parsed education/projects/experience, compare against target roles, and review AI skill suggestions"
    >
      {uploadMsg && (
        <div className="mb-5 rounded-xl bg-[#1AA097]/15 border border-[#1AA097]/30 px-4 py-3 text-sm font-medium text-[#12203A]">
          {uploadMsg}
        </div>
      )}

      {previewText !== null && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[80vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="bg-[#12203A] text-white px-5 py-3 flex items-center justify-between">
              <span className="font-semibold text-sm">Extracted Resume Text Preview</span>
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

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Left: Upload & Versions */}
        <div className="lg:col-span-5 space-y-6">
          <form
            onSubmit={handleUpload}
            className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm space-y-4"
          >
            <h2 className="font-bold text-[#12203A] flex items-center gap-2">
              <Upload className="h-4 w-4 text-[#2767B5]" /> Upload New Resume Version
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <input
                value={versionLabel}
                onChange={(e) => setVersionLabel(e.target.value)}
                placeholder="Version (e.g. v2.0)"
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
              <input
                value={targetRole}
                onChange={(e) => setTargetRole(e.target.value)}
                placeholder="Target Role (Full Stack)"
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            <label className="block border-2 border-dashed border-slate-300 hover:border-[#2767B5] rounded-xl p-4 text-center cursor-pointer bg-[#F1F5F9]/60">
              <FileText className="h-6 w-6 text-[#2767B5] mx-auto mb-1" />
              <div className="text-xs font-semibold text-[#12203A]">
                {file ? file.name : 'Choose PDF, DOCX, TXT, or Markdown'}
              </div>
              <input
                type="file"
                accept=".pdf,.docx,.txt,.md"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                className="hidden"
              />
            </label>
            <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={isPrimary}
                onChange={(e) => setIsPrimary(e.target.checked)}
              />
              Set as Primary Active Resume
            </label>
            <button
              type="submit"
              disabled={!file}
              className="w-full rounded-xl bg-[#2767B5] hover:bg-blue-600 disabled:opacity-50 px-4 py-2.5 text-sm font-semibold text-white"
            >
              Upload &amp; Run AI Skill Extraction
            </button>
          </form>

          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm space-y-3">
            <h3 className="font-bold text-[#12203A]">Resume Versions ({resumes.length})</h3>
            {resumes.length === 0 ? (
              <p className="text-xs text-slate-500">Upload a resume above to unlock AI extraction.</p>
            ) : (
              resumes.map((r) => (
                <div
                  key={r.id}
                  onClick={() => {
                    setSelectedResumeId(r.id);
                    void loadAnalysis(r.id, compareJobId);
                  }}
                  className={`p-3.5 rounded-xl border cursor-pointer transition-all ${
                    selectedResumeId === r.id
                      ? 'bg-[#2767B5]/5 border-[#2767B5]'
                      : 'bg-[#F1F5F9] border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold text-sm text-[#12203A] truncate">
                          {r.original_filename}
                        </span>
                        {r.is_primary && (
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-[#1AA097]/15 text-[#0F766E] px-2 py-0.5 text-[10px] font-bold">
                            <Star className="h-2.5 w-2.5 fill-current" /> Primary
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {r.version_label ?? 'Standard'} {r.target_role ? `· ${r.target_role}` : ''} ·{' '}
                        {Math.round(r.file_size_bytes / 1024)} KB
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                      <button
                        onClick={() => setPreviewText(r.extracted_text ?? '')}
                        className="p-1.5 text-slate-500 hover:text-[#12203A]"
                        title="View Resume Text"
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </button>
                      <a
                        href={`${API_BASE}/api/portfolios/documents/${r.id}/download`}
                        className="p-1.5 text-[#2767B5] hover:text-blue-800"
                        title="Download"
                      >
                        <Download className="h-3.5 w-3.5" />
                      </a>
                      <button
                        onClick={() => void handleDelete(r.id)}
                        className="p-1.5 text-slate-400 hover:text-red-600"
                        title="Delete"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2 text-[11px]" onClick={(e) => e.stopPropagation()}>
                    <button
                      onClick={() => void handleReanalyze(r.id)}
                      className="text-[#2767B5] font-semibold hover:underline"
                    >
                      Re-Analyze AI
                    </button>
                    {!r.is_primary && (
                      <button
                        onClick={() => void handleSetPrimary(r.id)}
                        className="text-[#1AA097] font-semibold hover:underline"
                      >
                        Set as Primary
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Right: Structured AI Analysis + Target Job Comparison */}
        <div className="lg:col-span-7 space-y-6">
          {analysis ? (
            <>
              {/* Parsed Sections */}
              <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm space-y-4">
                <h2 className="font-bold text-[#12203A] flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-[#1AA097]" /> AI Structured Resume Extraction
                </h2>
                <div className="grid sm:grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded-xl bg-[#F1F5F9]">
                    <div className="font-bold text-[#12203A] mb-1">Technical Skills Detected</div>
                    <div className="flex flex-wrap gap-1">
                      {(analysis.parsedSections?.technicalSkills ?? []).map((s) => (
                        <span key={s} className="rounded bg-white px-2 py-0.5 border border-slate-200 font-medium">
                          {s}
                        </span>
                      ))}
                      {(analysis.parsedSections?.technicalSkills ?? []).length === 0 && (
                        <span className="text-slate-400">None parsed yet</span>
                      )}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-[#F1F5F9]">
                    <div className="font-bold text-[#12203A] mb-1">Soft Skills Detected</div>
                    <div className="flex flex-wrap gap-1">
                      {(analysis.parsedSections?.softSkills ?? []).map((s) => (
                        <span key={s} className="rounded bg-white px-2 py-0.5 border border-slate-200 font-medium">
                          {s}
                        </span>
                      ))}
                      {(analysis.parsedSections?.softSkills ?? []).length === 0 && (
                        <span className="text-slate-400">None detected</span>
                      )}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-[#F1F5F9]">
                    <div className="font-bold text-[#12203A] mb-1">Identified Education</div>
                    <ul className="space-y-1 text-slate-600 list-disc list-inside">
                      {(analysis.parsedSections?.education ?? []).map((e, i) => <li key={i}>{e}</li>)}
                    </ul>
                  </div>
                  <div className="p-3 rounded-xl bg-[#F1F5F9]">
                    <div className="font-bold text-[#12203A] mb-1">Identified Projects &amp; Experience</div>
                    <ul className="space-y-1 text-slate-600 list-disc list-inside">
                      {[...(analysis.parsedSections?.projects ?? []), ...(analysis.parsedSections?.workExperience ?? [])]
                        .slice(0, 4)
                        .map((item, i) => <li key={i}>{item}</li>)}
                    </ul>
                  </div>
                </div>
              </div>

              {/* O*NET Skill Review */}
              <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm space-y-3">
                <h3 className="font-bold text-[#12203A]">
                  O*NET Mapped Skills Review ({analysis.extractions.length})
                </h3>
                <p className="text-xs text-slate-500">
                  Extracted resume skills are proposals and never become verified competence automatically.
                </p>
                <div className="space-y-2">
                  {analysis.extractions.map((ex) => (
                    <div
                      key={ex.id}
                      className="p-3 rounded-xl bg-[#F1F5F9] border border-slate-200 flex items-center justify-between gap-3 text-xs"
                    >
                      <div>
                        <span className="font-semibold text-[#12203A]">{ex.skill_name}</span>{' '}
                        <span className="text-slate-500">({ex.external_id})</span> ·{' '}
                        <span className="capitalize font-medium text-[#2767B5]">
                          {ex.review_status.replace('_', ' ')}
                        </span>
                      </div>
                      {ex.review_status === 'pending_review' && (
                        <div className="flex gap-1.5">
                          <button
                            onClick={() => void handleReviewSkill(ex.id, 'confirm')}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#1AA097] text-white px-2.5 py-1 font-semibold"
                          >
                            <Check className="h-3 w-3" /> Approve
                          </button>
                          <button
                            onClick={() => void handleReviewSkill(ex.id, 'reject')}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-semibold text-slate-700"
                          >
                            <X className="h-3 w-3" /> Reject
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Target Job Comparison & Missing Profile Info */}
              <div className="grid sm:grid-cols-2 gap-6">
                <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm space-y-3">
                  <h3 className="font-bold text-[#12203A] text-sm">Compare Resume vs Target Job</h3>
                  <select
                    value={compareJobId}
                    onChange={(e) => {
                      setCompareJobId(e.target.value);
                      if (selectedResumeId) void loadAnalysis(selectedResumeId, e.target.value);
                    }}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white"
                  >
                    <option value="">Select published opportunity...</option>
                    {jobs.map((j) => (
                      <option key={j.id} value={j.id}>
                        {j.title} ({j.organization_name})
                      </option>
                    ))}
                  </select>
                  {analysis.jobComparison && (
                    <div className="space-y-2 text-xs pt-1">
                      <div className="font-bold text-[#2767B5]">
                        Resume Alignment: {analysis.jobComparison.readinessPct}%
                      </div>
                      <div>
                        <span className="font-semibold text-emerald-700">Matched:</span>{' '}
                        {analysis.jobComparison.matchedSkills.join(', ') || 'None yet'}
                      </div>
                      <div>
                        <span className="font-semibold text-rose-700">Missing:</span>{' '}
                        {analysis.jobComparison.missingSkills.join(', ') || 'None'}
                      </div>
                    </div>
                  )}
                </div>

                <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm space-y-2.5">
                  <h3 className="font-bold text-[#12203A] text-sm flex items-center gap-1.5">
                    <AlertCircle className="h-4 w-4 text-amber-500" /> Profile Completeness Hints
                  </h3>
                  {analysis.missingProfileInfo.length === 0 ? (
                    <p className="text-xs text-[#1AA097] font-medium">
                      Your structured profile covers all key resume sections!
                    </p>
                  ) : (
                    <ul className="space-y-1.5 text-xs text-slate-600 list-disc list-inside">
                      {analysis.missingProfileInfo.map((hint, idx) => (
                        <li key={idx}>{hint}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200/80 p-10 text-center text-slate-500 text-sm">
              Select or upload a resume on the left to inspect AI extractions, missing profile info, and target role fit.
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
