import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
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
import { SlideDrawer } from '../../components/student/SlideDrawer';
import { StudentHubTabs } from '../../components/student/StudentHubTabs';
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
  start_date?: string | null;
  end_date?: string | null;
  team_members?: string | null;
  individual_contribution?: string | null;
  outcome?: string | null;
  visibility: 'private' | 'applied_recruiters' | 'recruiters';
  verification_status: 'self_reported' | 'pending_verification' | 'faculty_verified';
  skills: Array<{ skillId: string; skillName: string }>;
}

export function ProjectPortfolioPage() {
  const [projects, setProjects] = useState<ProjectRow[]>([]);
  const [taxonomy, setTaxonomy] = useState<OnetSkill[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showExtra, setShowExtra] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const [ghInput, setGhInput] = useState('');
  const [importingGh, setImportingGh] = useState(false);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Web Application');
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

  const openCreate = () => {
    setEditingId(null);
    setGhInput('');
    setTitle('');
    setCategory('Web Application');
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
    setShowExtra(false);
    setDrawerOpen(true);
  };

  const openEdit = (p: ProjectRow) => {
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
    setShowExtra(true);
    setDrawerOpen(true);
  };

  const handleGithubImport = async () => {
    if (!ghInput.trim()) return;
    setImportingGh(true);
    try {
      const res = await apiRequest<{
        repository: {
          title: string;
          githubUrl: string;
          liveUrl: string;
          description: string;
          primaryLanguage: string;
          topics: string[];
          suggestedSkillIds: string[];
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
      setMsg('Project updated.');
    } else {
      await apiRequest('/api/students/me/projects', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setMsg('Project added to your portfolio.');
    }
    setDrawerOpen(false);
    await loadAll();
  };

  const handleRequestVerification = async (id: string) => {
    await apiRequest(`/api/students/me/projects/${id}/request-verification`, { method: 'POST' });
    setMsg('Verification request sent to faculty.');
    await loadAll();
  };

  const handleDelete = async (id: string) => {
    await apiRequest(`/api/students/me/projects/${id}`, { method: 'DELETE' });
    await loadAll();
  };

  return (
    <DashboardLayout
      title="Resume & Portfolio"
      subtitle="Showcase real projects you built, link the skills you used, and export a clean portfolio PDF."
      actions={
        <>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-4 py-2 text-xs font-semibold text-[#12203A]"
          >
            <Printer className="h-4 w-4" /> Save Portfolio PDF
          </button>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 rounded-xl bg-[#2767B5] hover:bg-blue-600 px-4 py-2 text-xs font-semibold text-white"
          >
            <Plus className="h-4 w-4" /> Add Project
          </button>
        </>
      }
    >
      <StudentHubTabs hub="portfolio" />

      {msg && (
        <div className="mb-5 rounded-xl bg-teal-50 border border-teal-200 px-4 py-3 text-sm font-medium text-[#0F766E] no-print">
          {msg}
        </div>
      )}

      {projects.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-3 shadow-sm">
          <FolderGit2 className="h-10 w-10 text-[#2767B5] mx-auto" />
          <h3 className="text-base font-bold text-[#12203A]">No projects added yet</h3>
          <p className="text-sm text-slate-500 max-w-md mx-auto">
            Add projects you have built or import one straight from GitHub in seconds.
          </p>
          <button
            onClick={openCreate}
            className="inline-flex items-center gap-2 rounded-xl bg-[#2767B5] hover:bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white"
          >
            <Plus className="h-4 w-4" /> Add Your First Project
          </button>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-5">
          {projects.map((p) => (
            <div key={p.id} className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-blue-50 text-[#2767B5] px-2.5 py-0.5 text-xs font-semibold">
                        {p.category}
                      </span>
                      {p.verification_status === 'faculty_verified' && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-0.5 text-xs font-semibold">
                          <CheckCircle2 className="h-3 w-3" /> Faculty Verified
                        </span>
                      )}
                      {p.verification_status === 'pending_verification' && (
                        <span className="rounded-full bg-amber-50 text-amber-700 px-2.5 py-0.5 text-xs font-semibold">
                          Pending Review
                        </span>
                      )}
                    </div>
                    <h3 className="text-lg font-bold text-[#12203A] mt-2">{p.title}</h3>
                  </div>

                  <div className="flex items-center gap-1 shrink-0 no-print">
                    <button onClick={() => openEdit(p)} className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-[#2767B5]" title="Edit">
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button onClick={() => void handleDelete(p.id)} className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-red-600" title="Delete">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {p.screenshots && p.screenshots.length > 0 && (
                  <img
                    src={p.screenshots[0]}
                    alt={p.title}
                    className="h-36 w-full object-cover rounded-xl border border-slate-200"
                  />
                )}

                <p className="text-sm text-slate-600 leading-relaxed">{p.description}</p>

                {p.individual_contribution && (
                  <div className="text-xs text-slate-600 bg-slate-50 rounded-xl px-3.5 py-2.5">
                    <span className="font-semibold text-[#12203A]">My Contribution: </span>
                    {p.individual_contribution}
                  </div>
                )}

                <div className="flex flex-wrap gap-1.5">
                  {p.skills.map((s) => (
                    <span key={s.skillId} className="rounded-full bg-teal-50 text-[#0F766E] border border-teal-200 px-2.5 py-0.5 text-xs font-medium">
                      {s.skillName}
                    </span>
                  ))}
                  {(p.custom_tags ?? []).map((tag) => (
                    <span key={tag} className="rounded-full bg-slate-100 text-slate-700 px-2.5 py-0.5 text-xs">
                      {tag}
                    </span>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 text-xs">
                <div className="flex gap-4">
                  {p.github_url && (
                    <a href={p.github_url} target="_blank" rel="noreferrer" className="text-[#2767B5] inline-flex items-center gap-1 hover:underline font-semibold">
                      GitHub <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                  {p.live_url && (
                    <a href={p.live_url} target="_blank" rel="noreferrer" className="text-[#1AA097] inline-flex items-center gap-1 hover:underline font-semibold">
                      Live Demo <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
                {p.verification_status === 'self_reported' && (
                  <button
                    onClick={() => void handleRequestVerification(p.id)}
                    className="inline-flex items-center gap-1 font-semibold text-[#2767B5] hover:underline no-print"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" /> Ask Faculty to Verify
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <SlideDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={editingId ? 'Edit Project' : 'Add Project'}
        subtitle="Import from GitHub or enter your project details below."
      >
        <div className="space-y-4">
          {/* Quick GitHub Import */}
          <div className="p-3.5 rounded-xl bg-[#12203A] text-white space-y-2">
            <div className="text-xs font-semibold text-[#1AA097] flex items-center gap-1.5">
              <GitBranch className="h-3.5 w-3.5" /> Quick Import from GitHub
            </div>
            <div className="flex gap-2">
              <input
                value={ghInput}
                onChange={(e) => setGhInput(e.target.value)}
                placeholder="https://github.com/owner/repo"
                className="flex-1 rounded-lg bg-white/10 border border-white/20 px-3 py-1.5 text-xs text-white placeholder:text-slate-400"
              />
              <button
                type="button"
                disabled={importingGh}
                onClick={() => void handleGithubImport()}
                className="rounded-lg bg-[#1AA097] hover:bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white shrink-0"
              >
                {importingGh ? '...' : 'Auto-Fill'}
              </button>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Project Title *</label>
                <input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Category</label>
                <input
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-slate-700">What did you build? *</label>
                <button
                  type="button"
                  onClick={() => void handleAiPolish()}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#1AA097] hover:underline"
                >
                  <Sparkles className="h-3 w-3" /> Help me write this
                </button>
              </div>
              <textarea
                required
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">GitHub URL</label>
                <input
                  value={githubUrl}
                  onChange={(e) => setGithubUrl(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Live Demo URL</label>
                <input
                  value={liveUrl}
                  onChange={(e) => setLiveUrl(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Skills Used</label>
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
                      className={`rounded-full px-2.5 py-0.5 text-xs font-medium border ${
                        active
                          ? 'bg-[#12203A] text-white border-[#12203A]'
                          : 'bg-slate-50 text-slate-700 border-slate-200'
                      }`}
                    >
                      {sk.name}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowExtra((v) => !v)}
              className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-[#12203A]"
            >
              <span>More Details (Dates, Team, Screenshots, Privacy)</span>
              {showExtra ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </button>

            {showExtra && (
              <div className="space-y-3 p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-slate-600 font-semibold mb-1">Start Date</label>
                    <input
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 font-semibold mb-1">End Date</label>
                    <input
                      type="date"
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 bg-white"
                    />
                  </div>
                </div>
                <input
                  value={teamMembers}
                  onChange={(e) => setTeamMembers(e.target.value)}
                  placeholder="Team Members"
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 bg-white"
                />
                <input
                  value={contribution}
                  onChange={(e) => setContribution(e.target.value)}
                  placeholder="Your Individual Contribution"
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 bg-white"
                />
                <input
                  value={outcome}
                  onChange={(e) => setOutcome(e.target.value)}
                  placeholder="Outcome / Impact"
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 bg-white"
                />
                <input
                  value={tagsInput}
                  onChange={(e) => setTagsInput(e.target.value)}
                  placeholder="Extra tech tags (React, JWT, Tailwind)"
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 bg-white"
                />
                <input
                  value={screenshotsInput}
                  onChange={(e) => setScreenshotsInput(e.target.value)}
                  placeholder="Screenshot Image URLs (comma separated)"
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 bg-white"
                />
                <select
                  value={visibility}
                  onChange={(e) => setVisibility(e.target.value as ProjectRow['visibility'])}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 bg-white"
                >
                  <option value="recruiters">Visible to All Recruiters</option>
                  <option value="applied_recruiters">Visible Only Where I Apply</option>
                  <option value="private">Private</option>
                </select>
              </div>
            )}

            <button
              type="submit"
              className="w-full rounded-xl bg-[#2767B5] hover:bg-blue-600 py-2.5 text-sm font-semibold text-white"
            >
              {editingId ? 'Save Changes' : 'Save Project'}
            </button>
          </form>
        </div>
      </SlideDrawer>
    </DashboardLayout>
  );
}
