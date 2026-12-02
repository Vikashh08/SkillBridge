import React, { useCallback, useEffect, useState } from 'react';
import { Award, BadgeCheck, FileCheck, Plus, Trash2, Upload } from 'lucide-react';
import { API_BASE, apiRequest } from '../../api/client';
import { DashboardLayout } from '../../components/DashboardLayout';
import type { OnetSkill } from '../../types';

interface NormalizedProject {
  id: string;
  title: string;
  category: string;
  description: string;
  github_url?: string;
  live_url?: string;
  individual_contribution?: string;
  outcome?: string;
  skills: Array<{ skillId: string; skillName: string; externalId: string }>;
}

interface CertificationRow {
  id: string;
  title: string;
  issuing_organization: string;
  issue_date?: string;
  credential_id?: string;
  credential_url?: string;
  verification_status: string;
}

interface AchievementRow {
  id: string;
  title: string;
  category: string;
  organizer?: string;
  achieved_date?: string;
  description?: string;
}

interface DocumentRow {
  id: string;
  document_type: string;
  original_filename: string;
  verification_status: string;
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
}

export function StudentPortfolioPage() {
  const [projects, setProjects] = useState<NormalizedProject[]>([]);
  const [certifications, setCertifications] = useState<CertificationRow[]>([]);
  const [achievements, setAchievements] = useState<AchievementRow[]>([]);
  const [documents, setDocuments] = useState<DocumentRow[]>([]);
  const [syncedCredentials, setSyncedCredentials] = useState<SyncedCredential[]>([]);
  const [taxonomy, setTaxonomy] = useState<OnetSkill[]>([]);

  // Upload
  const [docType, setDocType] = useState<'resume' | 'certificate' | 'project_report'>('resume');
  const [file, setFile] = useState<File | null>(null);
  const [uploadMsg, setUploadMsg] = useState<string | null>(null);

  // New project form
  const [projTitle, setProjTitle] = useState('');
  const [projCategory, setProjCategory] = useState('Full-Stack Web');
  const [projDesc, setProjDesc] = useState('');
  const [projRepo, setProjRepo] = useState('');
  const [projLive, setProjLive] = useState('');
  const [projContrib, setProjContrib] = useState('');
  const [projSkillIds, setProjSkillIds] = useState<string[]>([]);

  // New cert form
  const [certTitle, setCertTitle] = useState('');
  const [certOrg, setCertOrg] = useState('');
  const [certId, setCertId] = useState('');
  const [certUrl, setCertUrl] = useState('');
  const [certSkillId, setCertSkillId] = useState('');

  // New achievement form
  const [achTitle, setAchTitle] = useState('');
  const [achCat, setAchCat] = useState<'hackathon' | 'competition' | 'award' | 'publication'>('hackathon');
  const [achOrg, setAchOrg] = useState('');
  const [achDesc, setAchDesc] = useState('');

  const loadAll = useCallback(async () => {
    const [portRes, intgRes, projRes, certRes, achRes, taxRes] = await Promise.all([
      apiRequest<{ documents: DocumentRow[] }>('/api/portfolios/me'),
      apiRequest<{ syncedCredentials: SyncedCredential[] }>('/api/integrations'),
      apiRequest<{ projects: NormalizedProject[] }>('/api/students/me/projects'),
      apiRequest<{ certifications: CertificationRow[] }>('/api/students/me/certifications'),
      apiRequest<{ achievements: AchievementRow[] }>('/api/students/me/achievements'),
      apiRequest<{ skills: OnetSkill[] }>('/api/onet/skills'),
    ]);
    setDocuments(portRes.documents);
    setSyncedCredentials(intgRes.syncedCredentials);
    setProjects(projRes.projects);
    setCertifications(certRes.certifications);
    setAchievements(achRes.achievements);
    setTaxonomy(taxRes.skills);
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) return;
    setUploadMsg(null);
    const formData = new FormData();
    formData.append('file', file);
    formData.append('documentType', docType);

    const res = await apiRequest<{ proposedSkills: Array<{ skill_name: string }> }>(
      '/api/portfolios/me/documents',
      { method: 'POST', body: formData },
    );
    setFile(null);
    setUploadMsg(
      res.proposedSkills.length > 0
        ? `Uploaded! Proposed ${res.proposedSkills.length} O*NET skill(s) for review in My Skills.`
        : 'Document validated and uploaded securely.',
    );
    await loadAll();
  };

  const handleDeleteDoc = async (id: string) => {
    await apiRequest(`/api/portfolios/me/documents/${id}`, { method: 'DELETE' });
    await loadAll();
  };

  const toggleProjSkill = (skillId: string) => {
    setProjSkillIds((prev) =>
      prev.includes(skillId) ? prev.filter((id) => id !== skillId) : [...prev, skillId],
    );
  };

  const handleAddProject = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest('/api/students/me/projects', {
      method: 'POST',
      body: JSON.stringify({
        title: projTitle,
        category: projCategory,
        description: projDesc,
        githubUrl: projRepo.trim() || undefined,
        liveUrl: projLive.trim() || undefined,
        individualContribution: projContrib.trim() || undefined,
        skillIds: projSkillIds,
      }),
    });
    setProjTitle('');
    setProjDesc('');
    setProjRepo('');
    setProjLive('');
    setProjContrib('');
    setProjSkillIds([]);
    await loadAll();
  };

  const handleDeleteProject = async (id: string) => {
    await apiRequest(`/api/students/me/projects/${id}`, { method: 'DELETE' });
    await loadAll();
  };

  const handleAddCert = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest('/api/students/me/certifications', {
      method: 'POST',
      body: JSON.stringify({
        title: certTitle,
        issuingOrganization: certOrg,
        credentialId: certId || undefined,
        credentialUrl: certUrl || undefined,
        skillId: certSkillId || undefined,
      }),
    });
    setCertTitle('');
    setCertOrg('');
    setCertId('');
    setCertUrl('');
    await loadAll();
  };

  const handleAddAchievement = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest('/api/students/me/achievements', {
      method: 'POST',
      body: JSON.stringify({
        title: achTitle,
        category: achCat,
        organizer: achOrg || undefined,
        description: achDesc || undefined,
      }),
    });
    setAchTitle('');
    setAchOrg('');
    setAchDesc('');
    await loadAll();
  };

  return (
    <DashboardLayout
      title="Resume, Projects, Certifications & Achievements"
      subtitle="Upload PDF/DOCX/TXT resumes, link O*NET skills to project evidence, and manage verified credentials"
    >
      <div className="grid lg:grid-cols-12 gap-6 mb-6">
        {/* Upload & Documents */}
        <div className="lg:col-span-5 space-y-6">
          <form
            onSubmit={handleUpload}
            className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4"
          >
            <h2 className="font-bold text-[#12203A] flex items-center gap-2">
              <Upload className="h-4 w-4 text-[#2767B5]" /> Upload Resume or Document
            </h2>
            {uploadMsg && (
              <div className="rounded-lg bg-[#1AA097]/15 border border-[#1AA097]/30 p-3 text-xs text-[#12203A] font-medium">
                {uploadMsg}
              </div>
            )}
            <select
              value={docType}
              onChange={(e) => setDocType(e.target.value as typeof docType)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="resume">Resume (PDF / DOCX / TXT / MD — triggers AI skill proposal)</option>
              <option value="certificate">Certificate</option>
              <option value="project_report">Project Report</option>
            </select>
            <input
              type="file"
              accept=".pdf,.docx,.txt,.md"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              className="w-full text-sm text-slate-600 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:bg-[#F1F5F9] file:font-semibold file:text-[#12203A]"
            />
            <button
              type="submit"
              disabled={!file}
              className="w-full rounded-lg bg-[#2767B5] hover:bg-blue-600 disabled:opacity-50 px-4 py-2 text-sm font-semibold text-white"
            >
              Validate &amp; Upload Document
            </button>
          </form>

          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
            <h3 className="font-bold text-[#12203A] mb-3">Uploaded Files ({documents.length})</h3>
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
                      {doc.document_type.replace('_', ' ')} · {doc.verification_status}
                    </div>
                    {doc.sha256_digest && (
                      <div className="text-[10px] font-mono text-slate-400 truncate">
                        SHA-256: {doc.sha256_digest.slice(0, 18)}...
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <a
                      href={`${API_BASE}/api/portfolios/documents/${doc.id}/download`}
                      className="text-xs font-semibold text-[#2767B5] hover:underline"
                    >
                      Download
                    </a>
                    <button
                      onClick={() => void handleDeleteDoc(doc.id)}
                      className="text-slate-400 hover:text-red-600 p-1"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
            <h3 className="font-bold text-[#12203A] mb-3">
              Synced External LMS Credentials ({syncedCredentials.length})
            </h3>
            <div className="space-y-2">
              {syncedCredentials.map((sc) => (
                <div key={sc.id} className="p-3 rounded-lg bg-[#F1F5F9] border border-slate-200 text-xs">
                  <div className="font-semibold text-[#12203A]">{sc.external_course_title}</div>
                  <div className="text-slate-600 mt-0.5">
                    {sc.provider_name} · Code: {sc.credential_code}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Projects (Normalized + Skill Evidence) */}
        <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-5">
          <h2 className="font-bold text-[#12203A] flex items-center gap-2">
            <FileCheck className="h-4 w-4 text-[#1AA097]" /> Portfolio Projects ({projects.length})
          </h2>
          <div className="space-y-3">
            {projects.map((p) => (
              <div key={p.id} className="p-4 rounded-lg bg-[#F1F5F9] border border-slate-200">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold text-[#12203A]">{p.title}</div>
                    <div className="text-[11px] text-[#2767B5] font-medium">{p.category}</div>
                  </div>
                  <button
                    onClick={() => void handleDeleteProject(p.id)}
                    className="text-slate-400 hover:text-red-600 p-1"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                <p className="text-sm text-slate-600 mt-1.5">{p.description}</p>
                {p.individual_contribution && (
                  <p className="text-xs text-slate-500 mt-1">Contribution: {p.individual_contribution}</p>
                )}
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {p.skills.map((s) => (
                    <span
                      key={s.skillId}
                      className="rounded-full bg-[#1AA097]/15 text-[#1AA097] px-2.5 py-0.5 text-[11px] font-medium"
                    >
                      {s.skillName}
                    </span>
                  ))}
                </div>
                <div className="mt-2 flex gap-4 text-xs">
                  {p.github_url && (
                    <a href={p.github_url} target="_blank" rel="noreferrer" className="text-[#2767B5] hover:underline">
                      GitHub Repo →
                    </a>
                  )}
                  {p.live_url && (
                    <a href={p.live_url} target="_blank" rel="noreferrer" className="text-[#1AA097] hover:underline">
                      Live Demo →
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>

          <form onSubmit={handleAddProject} className="pt-4 border-t border-slate-200 space-y-3">
            <div className="text-sm font-semibold text-[#12203A]">Add Project &amp; Link Skill Evidence</div>
            <div className="grid sm:grid-cols-2 gap-3">
              <input
                required
                value={projTitle}
                onChange={(e) => setProjTitle(e.target.value)}
                placeholder="Project title"
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                value={projCategory}
                onChange={(e) => setProjCategory(e.target.value)}
                placeholder="Category (Full-Stack Web)"
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <textarea
              required
              rows={2}
              value={projDesc}
              onChange={(e) => setProjDesc(e.target.value)}
              placeholder="Project description & outcomes..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <div className="grid sm:grid-cols-2 gap-3">
              <input
                value={projRepo}
                onChange={(e) => setProjRepo(e.target.value)}
                placeholder="GitHub URL"
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                value={projLive}
                onChange={(e) => setProjLive(e.target.value)}
                placeholder="Live Deployment URL"
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <input
              value={projContrib}
              onChange={(e) => setProjContrib(e.target.value)}
              placeholder="Your individual contribution..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <div>
              <div className="text-xs font-medium text-slate-600 mb-1.5">
                Link O*NET Skills Demonstrated (creates Skill Evidence):
              </div>
              <div className="flex flex-wrap gap-1.5">
                {taxonomy.slice(0, 10).map((sk) => {
                  const active = projSkillIds.includes(sk.id);
                  return (
                    <button
                      key={sk.id}
                      type="button"
                      onClick={() => toggleProjSkill(sk.id)}
                      className={`rounded-full px-2.5 py-1 text-[11px] font-medium border ${
                        active
                          ? 'bg-[#12203A] text-white border-[#12203A]'
                          : 'bg-[#F1F5F9] text-slate-700 border-slate-200'
                      }`}
                    >
                      {sk.name}
                    </button>
                  );
                })}
              </div>
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#12203A] hover:bg-[#1B2E52] px-4 py-2 text-sm font-semibold text-white"
            >
              <Plus className="h-4 w-4" /> Save Project Evidence
            </button>
          </form>
        </div>
      </div>

      {/* Certifications & Achievements */}
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
          <h2 className="font-bold text-[#12203A] flex items-center gap-2">
            <BadgeCheck className="h-4 w-4 text-[#2767B5]" /> Certifications ({certifications.length})
          </h2>
          <div className="space-y-2">
            {certifications.map((c) => (
              <div key={c.id} className="p-3 rounded-lg bg-[#F1F5F9] border border-slate-200 text-xs">
                <div className="font-semibold text-[#12203A]">{c.title}</div>
                <div className="text-slate-600">
                  {c.issuing_organization} {c.credential_id ? `· ID: ${c.credential_id}` : ''} ·{' '}
                  <span className="capitalize text-[#1AA097] font-medium">{c.verification_status}</span>
                </div>
              </div>
            ))}
          </div>
          <form onSubmit={handleAddCert} className="pt-3 border-t border-slate-200 space-y-2">
            <input
              required
              value={certTitle}
              onChange={(e) => setCertTitle(e.target.value)}
              placeholder="Certificate Title"
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                required
                value={certOrg}
                onChange={(e) => setCertOrg(e.target.value)}
                placeholder="Issuing Organization"
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
              />
              <input
                value={certId}
                onChange={(e) => setCertId(e.target.value)}
                placeholder="Credential ID"
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                value={certUrl}
                onChange={(e) => setCertUrl(e.target.value)}
                placeholder="Verification URL"
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
              />
              <select
                value={certSkillId}
                onChange={(e) => setCertSkillId(e.target.value)}
                className="rounded-lg border border-slate-300 px-2 py-1.5 text-xs bg-white"
              >
                <option value="">Link to O*NET Skill (Optional)</option>
                {taxonomy.map((t) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
            </div>
            <button type="submit" className="rounded-lg bg-[#2767B5] text-white px-4 py-1.5 text-xs font-semibold">
              Add Certification
            </button>
          </form>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
          <h2 className="font-bold text-[#12203A] flex items-center gap-2">
            <Award className="h-4 w-4 text-[#1AA097]" /> Achievements &amp; Competitions ({achievements.length})
          </h2>
          <div className="space-y-2">
            {achievements.map((a) => (
              <div key={a.id} className="p-3 rounded-lg bg-[#F1F5F9] border border-slate-200 text-xs">
                <div className="font-semibold text-[#12203A]">{a.title}</div>
                <div className="text-slate-600 capitalize">
                  {a.category} {a.organizer ? `· ${a.organizer}` : ''}
                </div>
                {a.description && <div className="text-slate-500 mt-0.5">{a.description}</div>}
              </div>
            ))}
          </div>
          <form onSubmit={handleAddAchievement} className="pt-3 border-t border-slate-200 space-y-2">
            <input
              required
              value={achTitle}
              onChange={(e) => setAchTitle(e.target.value)}
              placeholder="Achievement / Hackathon / Award"
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={achCat}
                onChange={(e) => setAchCat(e.target.value as typeof achCat)}
                className="rounded-lg border border-slate-300 px-2 py-1.5 text-xs bg-white"
              >
                <option value="hackathon">Hackathon</option>
                <option value="competition">Competition</option>
                <option value="award">Award</option>
                <option value="publication">Publication</option>
              </select>
              <input
                value={achOrg}
                onChange={(e) => setAchOrg(e.target.value)}
                placeholder="Organizer"
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
              />
            </div>
            <input
              value={achDesc}
              onChange={(e) => setAchDesc(e.target.value)}
              placeholder="Short description..."
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
            />
            <button type="submit" className="rounded-lg bg-[#1AA097] text-white px-4 py-1.5 text-xs font-semibold">
              Add Achievement
            </button>
          </form>
        </div>
      </div>
    </DashboardLayout>
  );
}
