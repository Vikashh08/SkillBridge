import React, { useCallback, useEffect, useState } from 'react';
import { FileCheck, Plus, Upload } from 'lucide-react';
import { API_BASE, apiRequest } from '../../api/client';
import { DashboardLayout } from '../../components/DashboardLayout';

interface PortfolioProject {
  id: string;
  title: string;
  description: string;
  technologies: string[];
  repositoryUrl?: string;
  outcome?: string;
}

interface DocumentRow {
  id: string;
  document_type: string;
  original_filename: string;
  verification_status: string;
  verification_method?: string;
  sha256_digest?: string;
  file_size_bytes: number;
  created_at: string;
}

interface SyncedCredential {
  id: string;
  external_course_title: string;
  provider_name: string;
  mapped_skill_name?: string;
  credential_code: string;
  completion_date: string;
}

export function StudentPortfolioPage() {
  const [title, setTitle] = useState('My Digital Portfolio');
  const [summary, setSummary] = useState('');
  const [visibility, setVisibility] = useState<'private' | 'applied_recruiters' | 'recruiters'>(
    'applied_recruiters',
  );
  const [projects, setProjects] = useState<PortfolioProject[]>([]);
  const [documents, setDocuments] = useState<DocumentRow[]>([]);
  const [syncedCredentials, setSyncedCredentials] = useState<SyncedCredential[]>([]);
  const [docType, setDocType] = useState<'resume' | 'certificate' | 'project_report'>('resume');
  const [file, setFile] = useState<File | null>(null);
  const [uploadMsg, setUploadMsg] = useState<string | null>(null);

  // New project form
  const [projTitle, setProjTitle] = useState('');
  const [projDesc, setProjDesc] = useState('');
  const [projTech, setProjTech] = useState('');
  const [projRepo, setProjRepo] = useState('');

  const loadPortfolio = useCallback(async () => {
    const [data, intg] = await Promise.all([
      apiRequest<{
        portfolio: {
          title: string;
          summary: string;
          visibility: 'private' | 'applied_recruiters' | 'recruiters';
          projects_json: PortfolioProject[];
        };
        documents: DocumentRow[];
      }>('/api/portfolios/me'),
      apiRequest<{ syncedCredentials: SyncedCredential[] }>('/api/integrations'),
    ]);
    setTitle(data.portfolio.title);
    setSummary(data.portfolio.summary ?? '');
    setVisibility(data.portfolio.visibility);
    setProjects(data.portfolio.projects_json ?? []);
    setDocuments(data.documents);
    setSyncedCredentials(intg.syncedCredentials);
  }, []);

  useEffect(() => {
    void loadPortfolio();
  }, [loadPortfolio]);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) return;
    setUploadMsg(null);
    const formData = new FormData();
    formData.append('file', file);
    formData.append('documentType', docType);

    const res = await apiRequest<{ proposedSkills: Array<{ skill_name: string }>; note: string }>(
      '/api/portfolios/me/documents',
      { method: 'POST', body: formData },
    );
    setFile(null);
    setUploadMsg(
      res.proposedSkills.length > 0
        ? `Uploaded! Proposed ${res.proposedSkills.length} O*NET skill(s) for review in My Skills.`
        : 'Document uploaded and validated securely.',
    );
    await loadPortfolio();
  };

  const handleAddProject = async (e: React.FormEvent) => {
    e.preventDefault();
    const updatedProjects: PortfolioProject[] = [
      ...projects,
      {
        id: `proj-${Date.now()}`,
        title: projTitle,
        description: projDesc,
        technologies: projTech.split(',').map((s) => s.trim()).filter(Boolean),
        repositoryUrl: projRepo.trim() || undefined,
      },
    ];
    await apiRequest('/api/portfolios/me', {
      method: 'PUT',
      body: JSON.stringify({ title, summary, visibility, projects: updatedProjects }),
    });
    setProjTitle('');
    setProjDesc('');
    setProjTech('');
    setProjRepo('');
    await loadPortfolio();
  };

  return (
    <DashboardLayout
      title="Resume, Projects & Digital Portfolio"
      subtitle="Files are validated for MIME/magic-bytes, stored separately from metadata, and governed by your privacy controls"
    >
      <div className="grid lg:grid-cols-12 gap-6">
        {/* Secure Upload */}
        <div className="lg:col-span-5 space-y-6">
          <form
            onSubmit={handleUpload}
            className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4"
          >
            <h2 className="font-bold text-[#12203A] flex items-center gap-2">
              <Upload className="h-4 w-4 text-[#2767B5]" /> Upload Resume or Certificate
            </h2>
            {uploadMsg && (
              <div className="rounded-lg bg-[#1AA097]/15 border border-[#1AA097]/30 p-3 text-xs text-[#12203A] font-medium">
                {uploadMsg}
              </div>
            )}
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Document Type</label>
              <select
                value={docType}
                onChange={(e) => setDocType(e.target.value as typeof docType)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="resume">Resume (PDF / TXT / MD — triggers AI skill proposal)</option>
                <option value="certificate">Certificate</option>
                <option value="project_report">Project Report</option>
              </select>
            </div>
            <div>
              <input
                type="file"
                accept=".pdf,.txt,.md"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                className="w-full text-sm text-slate-600 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:bg-[#F1F5F9] file:font-semibold file:text-[#12203A]"
              />
            </div>
            <button
              type="submit"
              disabled={!file}
              className="w-full rounded-lg bg-[#2767B5] hover:bg-blue-600 disabled:opacity-50 px-4 py-2 text-sm font-semibold text-white"
            >
              Validate &amp; Upload Document
            </button>
          </form>

          {/* Uploaded Documents */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
            <h3 className="font-bold text-[#12203A] mb-3">Documents ({documents.length})</h3>
            <div className="space-y-2.5">
              {documents.map((doc) => (
                <div
                  key={doc.id}
                  className="p-3 rounded-lg bg-[#F1F5F9] border border-slate-200 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-[#12203A] truncate">
                      {doc.original_filename}
                    </div>
                    <div className="text-xs text-slate-500 capitalize">
                      {doc.document_type.replace('_', ' ')} · Status: {doc.verification_status}
                    </div>
                    {doc.sha256_digest && (
                      <div className="text-[10px] font-mono text-slate-400 truncate">
                        SHA-256: {doc.sha256_digest.slice(0, 20)}...
                      </div>
                    )}
                  </div>
                  <a
                    href={`${API_BASE}/api/portfolios/documents/${doc.id}/download`}
                    className="text-xs font-semibold text-[#2767B5] hover:underline shrink-0"
                  >
                    Download
                  </a>
                </div>
              ))}
              {documents.length === 0 && (
                <p className="text-xs text-slate-500">No documents uploaded yet.</p>
              )}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
            <h3 className="font-bold text-[#12203A] mb-3">
              Synced External Learning Credentials ({syncedCredentials.length})
            </h3>
            <div className="space-y-2">
              {syncedCredentials.map((sc) => (
                <div key={sc.id} className="p-3 rounded-lg bg-[#F1F5F9] border border-slate-200 text-xs">
                  <div className="font-semibold text-[#12203A]">{sc.external_course_title}</div>
                  <div className="text-slate-600 mt-0.5">
                    {sc.provider_name} · Code: {sc.credential_code}
                    {sc.mapped_skill_name ? ` · O*NET: ${sc.mapped_skill_name}` : ''}
                  </div>
                </div>
              ))}
              {syncedCredentials.length === 0 && (
                <p className="text-xs text-slate-500">No synced LMS credentials yet.</p>
              )}
            </div>
          </div>
        </div>

        {/* Projects */}
        <div className="lg:col-span-7 space-y-6">
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
            <h2 className="font-bold text-[#12203A] mb-4 flex items-center gap-2">
              <FileCheck className="h-4 w-4 text-[#1AA097]" /> Portfolio Projects ({projects.length})
            </h2>
            <div className="space-y-3 mb-6">
              {projects.map((p) => (
                <div key={p.id} className="p-4 rounded-lg bg-[#F1F5F9] border border-slate-200">
                  <div className="font-semibold text-[#12203A]">{p.title}</div>
                  <p className="text-sm text-slate-600 mt-1">{p.description}</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {p.technologies.map((t) => (
                      <span
                        key={t}
                        className="rounded bg-white border border-slate-200 px-2 py-0.5 text-xs text-slate-700"
                      >
                        {t}
                      </span>
                    ))}
                  </div>
                  {p.repositoryUrl && (
                    <a
                      href={p.repositoryUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-block mt-2 text-xs font-medium text-[#2767B5] hover:underline"
                    >
                      Repository Link →
                    </a>
                  )}
                </div>
              ))}
            </div>

            <form onSubmit={handleAddProject} className="pt-4 border-t border-slate-200 space-y-3">
              <div className="text-sm font-semibold text-[#12203A]">Add Project Evidence</div>
              <input
                required
                value={projTitle}
                onChange={(e) => setProjTitle(e.target.value)}
                placeholder="Project title"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <textarea
                required
                rows={2}
                value={projDesc}
                onChange={(e) => setProjDesc(e.target.value)}
                placeholder="Describe architecture, problem solved, and measurable outcomes..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <div className="grid sm:grid-cols-2 gap-3">
                <input
                  value={projTech}
                  onChange={(e) => setProjTech(e.target.value)}
                  placeholder="Technologies (React, PostgreSQL...)"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  value={projRepo}
                  onChange={(e) => setProjRepo(e.target.value)}
                  placeholder="https://github.com/..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#12203A] hover:bg-[#1B2E52] px-4 py-2 text-sm font-semibold text-white"
              >
                <Plus className="h-4 w-4" /> Add Project to Portfolio
              </button>
            </form>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
