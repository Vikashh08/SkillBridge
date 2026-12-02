import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  FolderGit2,
  GitBranch,
  Pencil,
  Plus,
  Printer,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { apiRequest } from '../../api/client';
import { DashboardLayout } from '../../components/DashboardLayout';
import type { OnetSkill } from '../../types';

interface ProjectRow {
  id: string;
  title: string;
  category: string;
  description: string;
  github_url?: string;
  live_url?: string;
  screenshots?: string[];
  custom_tags?: string[];
  github_stars?: number | null;
  start_date?: string | null;
  end_date?: string | null;
  team_members?: string | null;
  individual_contribution?: string | null;
  outcome?: string | null;
  visibility: 'private' | 'applied_recruiters' | 'recruiters';
  verification_status: 'self_reported' | 'pending_verification' | 'faculty_verified';
  skills: Array<{ skillId: string; skillName: string; externalId: string }>;
}

export function ProjectPortfolioPage() {
  const [projects, setProjects] = useState<ProjectRow[]>([]);
  const [taxonomy, setTaxonomy] = useState<OnetSkill[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  // GitHub quick import
  const [ghInput, setGhInput] = useState('');
  const [importingGh, setImportingGh] = useState(false);

  // Project fields
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Full-Stack Web');
  const [description, setDescription] = useState('');
  const [githubUrl, setGithubUrl] = useState('');
  const [liveUrl, setLiveUrl] = useState('');
  const [screenshotsInput, setScreenshotsInput] = useState('');
  const [tagsInput, setTagsInput] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [teamMembers, setTeamMembers] = useState('');
  const [contribution, setContribution] = useState('');
  const [outcome, setOutcome] = useState('');
  const [visibility, setVisibility] = useState<ProjectRow['visibility']>('recruiters');
  const [skillIds, setSkillIds] = useState<string[]>([]);

  const loadAll = useCallback(async () => {
    const [pRes, tRes] = await Promise.all([
      apiRequest<{ projects: ProjectRow[] }>('/api/students/me/projects'),
      apiRequest<{ skills: OnetSkill[] }>('/api/onet/skills'),
    ]);
    setProjects(pRes.projects);
    setTaxonomy(tRes.skills);
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setCategory('Full-Stack Web');
    setDescription('');
    setGithubUrl('');
    setLiveUrl('');
    setScreenshotsInput('');
    setTagsInput('');
    setStartDate('');
    setEndDate('');
    setTeamMembers('');
    setContribution('');
    setOutcome('');
    setVisibility('recruiters');
    setSkillIds([]);
  };

  const startEdit = (p: ProjectRow) => {
    setEditingId(p.id);
    setTitle(p.title);
    setCategory(p.category);
    setDescription(p.description);
    setGithubUrl(p.github_url ?? '');
    setLiveUrl(p.live_url ?? '');
    setScreenshotsInput((p.screenshots ?? []).join(', '));
    setTagsInput((p.custom_tags ?? []).join(', '));
    setStartDate(p.start_date ? p.start_date.slice(0, 10) : '');
    setEndDate(p.end_date ? p.end_date.slice(0, 10) : '');
    setTeamMembers(p.team_members ?? '');
    setContribution(p.individual_contribution ?? '');
    setOutcome(p.outcome ?? '');
    setVisibility(p.visibility ?? 'recruiters');
    setSkillIds((p.skills ?? []).map((s) => s.skillId));
  };

  const handleGithubImport = async () => {
    if (!ghInput.trim()) return;
    setImportingGh(true);
    setMsg(null);
    try {
      const res = await apiRequest<{
        repository: {
          title: string;
          githubUrl: string;
          liveUrl: string;
          description: string;
          stars: number;
          primaryLanguage: string;
          topics: string[];
          suggestedSkillIds: string[];
          source: string;
        };
      }>('/api/students/me/projects/github-import', {
        method: 'POST',
        body: JSON.stringify({ repoUrl: ghInput }),
      });
      const r = res.repository;
      setTitle(r.title);
      setDescription(r.description);
      if (r.githubUrl) setGithubUrl(r.githubUrl);
      if (r.liveUrl) setLiveUrl(r.liveUrl);
      const combinedTags = [r.primaryLanguage, ...r.topics].filter(Boolean);
      if (combinedTags.length > 0) setTagsInput(combinedTags.join(', '));
      if (r.suggestedSkillIds.length > 0) setSkillIds(r.suggestedSkillIds);
      setMsg(
        `Repository metadata imported (${r.source === 'github_api' ? `GitHub API · ★ ${r.stars}` : 'URL parsed'}). Review & save below.`,
      );
    } finally {
      setImportingGh(false);
    }
  };

  const handleAiPolish = async () => {
    const selectedNames = taxonomy.filter((t) => skillIds.includes(t.id)).map((t) => t.name);
    const res = await apiRequest<{
      suggestedDescription: string;
      suggestedContribution: string;
      suggestedOutcome: string;
    }>('/api/students/me/projects/ai-description', {
      method: 'POST',
      body: JSON.stringify({ title, category, technologies: selectedNames }),
    });
    setDescription(res.suggestedDescription);
    if (!contribution) setContribution(res.suggestedContribution);
    if (!outcome) setOutcome(res.suggestedOutcome);
    setMsg('AI drafted a structured description, contribution summary, and outcome.');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      title,
      category,
      description,
      githubUrl: githubUrl.trim() || undefined,
      liveUrl: liveUrl.trim() || undefined,
      screenshots: screenshotsInput.split(',').map((s) => s.trim()).filter(Boolean),
      customTags: tagsInput.split(',').map((s) => s.trim()).filter(Boolean),
      startDate: startDate || null,
      endDate: endDate || null,
      teamMembers: teamMembers.trim() || undefined,
      individualContribution: contribution.trim() || undefined,
      outcome: outcome.trim() || undefined,
      visibility,
      skillIds,
    };

    if (editingId) {
      await apiRequest(`/api/students/me/projects/${editingId}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      setMsg('Project updated cleanly.');
    } else {
      await apiRequest('/api/students/me/projects', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setMsg('Project added & O*NET skill evidence linked!');
    }
    resetForm();
    await loadAll();
  };

  const handleRequestVerification = async (id: string) => {
    await apiRequest(`/api/students/me/projects/${id}/request-verification`, { method: 'POST' });
    setMsg('Faculty verification requested.');
    await loadAll();
  };

  const handleDelete = async (id: string) => {
    await apiRequest(`/api/students/me/projects/${id}`, { method: 'DELETE' });
    await loadAll();
  };

  return (
    <DashboardLayout
      title="Project Portfolio"
      subtitle="Import GitHub repositories, map technologies to O*NET skills, document team vs individual contributions, and export your portfolio PDF"
      actions={
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 rounded-xl bg-[#12203A] hover:bg-[#1B2E52] px-4 py-2 text-xs font-semibold text-white"
        >
          <Printer className="h-4 w-4" /> Export Portfolio PDF
        </button>
      }
    >
      {msg && (
        <div className="mb-5 rounded-xl bg-[#1AA097]/15 border border-[#1AA097]/30 px-4 py-3 text-sm font-medium text-[#12203A] no-print">
          {msg}
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Form */}
        <div className="lg:col-span-5 space-y-5 no-print">
          {/* GitHub Quick Import */}
          <div className="bg-[#12203A] text-white rounded-2xl p-5 shadow-sm space-y-3">
            <div className="text-xs font-bold uppercase tracking-wider text-[#1AA097] flex items-center gap-1.5">
              <GitBranch className="h-3.5 w-3.5" /> GitHub Repository Auto-Import
            </div>
            <p className="text-xs text-slate-300">
              Paste a GitHub repo URL or <code className="text-white">owner/repo</code> to pre-fill metadata and detect O*NET technologies.
            </p>
            <div className="flex gap-2">
              <input
                value={ghInput}
                onChange={(e) => setGhInput(e.target.value)}
                placeholder="https://github.com/owner/repo"
                className="flex-1 rounded-xl bg-white/10 border border-white/20 px-3 py-2 text-xs text-white placeholder:text-slate-400"
              />
              <button
                type="button"
                disabled={importingGh}
                onClick={() => void handleGithubImport()}
                className="rounded-xl bg-[#1AA097] hover:bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white shrink-0"
              >
                {importingGh ? 'Importing...' : 'Import'}
              </button>
            </div>
          </div>

          <form
            onSubmit={handleSubmit}
            className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm space-y-3.5"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-[#12203A] flex items-center gap-2">
                <FolderGit2 className="h-4 w-4 text-[#2767B5]" />
                {editingId ? 'Edit Project' : 'Add Portfolio Project'}
              </h2>
              {editingId && (
                <button type="button" onClick={resetForm} className="text-xs text-slate-500 hover:underline">
                  Cancel
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Project Title"
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="Category"
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-600">Description</label>
                <button
                  type="button"
                  onClick={() => void handleAiPolish()}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1AA097] hover:underline"
                >
                  <Sparkles className="h-3 w-3" /> AI Suggest Description
                </button>
              </div>
              <textarea
                required
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="What problem does it solve and how is it engineered?"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <input
                value={githubUrl}
                onChange={(e) => setGithubUrl(e.target.value)}
                placeholder="GitHub Repo URL"
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
              <input
                value={liveUrl}
                onChange={(e) => setLiveUrl(e.target.value)}
                placeholder="Live Deployment URL"
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] text-slate-500 mb-0.5">Start Date</label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-0.5">Completion Date</label>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-2.5 py-1.5 text-xs"
                />
              </div>
            </div>

            <input
              value={teamMembers}
              onChange={(e) => setTeamMembers(e.target.value)}
              placeholder="Team Members (e.g. Solo or Rahul, Ananya)"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
            <input
              value={contribution}
              onChange={(e) => setContribution(e.target.value)}
              placeholder="Your Individual Contribution"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
            <input
              value={outcome}
              onChange={(e) => setOutcome(e.target.value)}
              placeholder="Key Outcomes / Metrics"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
            <input
              value={tagsInput}
              onChange={(e) => setTagsInput(e.target.value)}
              placeholder="Technology Tags (React, Node.js, Tailwind, JWT)"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
            <input
              value={screenshotsInput}
              onChange={(e) => setScreenshotsInput(e.target.value)}
              placeholder="Screenshot Image URLs (comma-separated)"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />

            <select
              value={visibility}
              onChange={(e) => setVisibility(e.target.value as ProjectRow['visibility'])}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white"
            >
              <option value="recruiters">Visibility: All Verified Recruiters</option>
              <option value="applied_recruiters">Visibility: Applied Recruiters Only</option>
              <option value="private">Visibility: Private</option>
            </select>

            <div>
              <div className="text-xs font-semibold text-slate-600 mb-1.5">
                Map O*NET Skills (Many-to-Many Evidence)
              </div>
              <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                {taxonomy.slice(0, 14).map((sk) => {
                  const active = skillIds.includes(sk.id);
                  return (
                    <button
                      key={sk.id}
                      type="button"
                      onClick={() =>
                        setSkillIds((prev) =>
                          prev.includes(sk.id) ? prev.filter((i) => i !== sk.id) : [...prev, sk.id],
                        )
                      }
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
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#2767B5] hover:bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white"
            >
              <Plus className="h-4 w-4" /> {editingId ? 'Update Project' : 'Save Project Evidence'}
            </button>
          </form>
        </div>

        {/* Project Cards */}
        <div className="lg:col-span-7 space-y-4">
          {projects.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
              No projects showcased yet. Import from GitHub or add a capstone project!
            </div>
          ) : (
            projects.map((p) => (
              <div
                key={p.id}
                className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-bold text-[#12203A] text-base">{p.title}</h3>
                      <span className="rounded-full bg-[#2767B5]/10 text-[#2767B5] px-2.5 py-0.5 text-[11px] font-semibold">
                        {p.category}
                      </span>
                      {p.verification_status === 'faculty_verified' ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 text-emerald-800 px-2.5 py-0.5 text-[11px] font-semibold">
                          <CheckCircle2 className="h-3 w-3" /> Faculty Verified
                        </span>
                      ) : (
                        <span className="rounded-full bg-slate-100 text-slate-600 px-2.5 py-0.5 text-[11px] font-medium capitalize">
                          {p.verification_status.replace('_', ' ')}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Visibility: {p.visibility.replace('_', ' ')}
                      {p.start_date ? ` · ${p.start_date.slice(0, 10)} → ${p.end_date?.slice(0, 10) ?? 'Present'}` : ''}
                      {p.team_members ? ` · Team: ${p.team_members}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 no-print shrink-0">
                    <button
                      onClick={() => startEdit(p)}
                      className="p-1.5 text-slate-400 hover:text-[#2767B5]"
                      title="Edit"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => void handleDelete(p.id)}
                      className="p-1.5 text-slate-400 hover:text-red-600"
                      title="Delete"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <p className="text-sm text-slate-700 leading-relaxed">{p.description}</p>
                {p.individual_contribution && (
                  <div className="text-xs text-slate-600 bg-[#F1F5F9] rounded-lg px-3 py-2">
                    <span className="font-semibold text-[#12203A]">Individual Contribution:</span>{' '}
                    {p.individual_contribution}
                  </div>
                )}
                {p.outcome && (
                  <div className="text-xs text-slate-600">
                    <span className="font-semibold text-[#12203A]">Outcome:</span> {p.outcome}
                  </div>
                )}

                {p.screenshots && p.screenshots.length > 0 && (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1">
                    {p.screenshots.map((url, idx) => (
                      <img
                        key={idx}
                        src={url}
                        alt={`${p.title} screenshot ${idx + 1}`}
                        className="h-24 w-full object-cover rounded-lg border border-slate-200"
                      />
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap gap-1.5">
                  {p.skills.map((s) => (
                    <span
                      key={s.skillId}
                      className="rounded-full bg-[#1AA097]/15 text-[#0F766E] px-2.5 py-0.5 text-[11px] font-semibold"
                    >
                      O*NET: {s.skillName}
                    </span>
                  ))}
                  {(p.custom_tags ?? []).map((tag) => (
                    <span
                      key={tag}
                      className="rounded-full bg-slate-100 text-slate-700 px-2.5 py-0.5 text-[11px]"
                    >
                      {tag}
                    </span>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 text-xs">
                  <div className="flex gap-4">
                    {p.github_url && (
                      <a href={p.github_url} target="_blank" rel="noreferrer" className="text-[#2767B5] inline-flex items-center gap-1 hover:underline font-medium">
                        GitHub Repo <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                    {p.live_url && (
                      <a href={p.live_url} target="_blank" rel="noreferrer" className="text-[#1AA097] inline-flex items-center gap-1 hover:underline font-medium">
                        Live Demo <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                  {p.verification_status === 'self_reported' && (
                    <button
                      onClick={() => void handleRequestVerification(p.id)}
                      className="inline-flex items-center gap-1 font-semibold text-[#2767B5] hover:underline no-print"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" /> Request Faculty Verification
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
