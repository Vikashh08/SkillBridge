import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Edit3,
  Link2,
  Plus,
  Search,
  Sparkles,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiRequest } from '../../api/client';
import { DashboardLayout } from '../../components/DashboardLayout';
import { SlideDrawer } from '../../components/student/SlideDrawer';
import {
  PROFICIENCY_META,
  ProficiencyBadge,
  VerificationTierBadge,
} from '../../components/student/SkillBadges';
import {
  SkillCategorySelector,
  resolveSkillGroup,
} from '../../components/SkillCategoryPicker';
import type { OnetSkill } from '../../types';

interface SkillEvidenceItem {
  id: string;
  evidence_type: string;
  reference_title: string;
}

interface StudentSkillRow {
  id: string;
  skill_id: string;
  skill_name: string;
  external_id: string;
  category: string;
  skill_group?: string;
  proficiency: string;
  experience_months: number;
  evidence_status: string;
  evidence_text?: string;
  created_at?: string;
  evidenceItems?: SkillEvidenceItem[];
}

interface PendingExtraction {
  id: string;
  source_text: string;
  skill_name: string;
  confidence: number;
}

interface RelatedSuggestion {
  skill_id: string;
  name: string;
}

interface ProjectOption {
  id: string;
  title: string;
}

const CATEGORIES = ['All', 'technical', 'tool', 'domain', 'soft'] as const;

export function StudentSkillsPage() {
  const [skills, setSkills] = useState<StudentSkillRow[]>([]);
  const [extractions, setExtractions] = useState<PendingExtraction[]>([]);
  const [taxonomy, setTaxonomy] = useState<OnetSkill[]>([]);
  const [projects, setProjects] = useState<ProjectOption[]>([]);

  const [categoryFilter, setCategoryFilter] = useState<(typeof CATEGORIES)[number]>('All');
  const [groupFilter, setGroupFilter] = useState<string>('All');
  const [skillFilterText, setSkillFilterText] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [showGrowth, setShowGrowth] = useState(false);

  // Add Drawer states
  const [selectedSkillId, setSelectedSkillId] = useState('');
  const [proficiency, setProficiency] = useState('intermediate');
  const [experienceMonths, setExperienceMonths] = useState(6);
  const [projectId, setProjectId] = useState('');
  const [evidenceText, setEvidenceText] = useState('');
  const [suggestions, setSuggestions] = useState<RelatedSuggestion[]>([]);

  // Inline edit state
  const [editingSkill, setEditingSkill] = useState<string | null>(null);
  const [editProf, setEditProf] = useState('intermediate');
  const [editMonths, setEditMonths] = useState(6);

  const loadAll = useCallback(async () => {
    const [sk, ex, tax, proj] = await Promise.all([
      apiRequest<{ skills: StudentSkillRow[] }>('/api/students/me/skills'),
      apiRequest<{ extractions: PendingExtraction[] }>('/api/students/me/skill-extractions'),
      apiRequest<{ skills: OnetSkill[] }>('/api/onet/skills'),
      apiRequest<{ projects: ProjectOption[] }>('/api/students/me/projects'),
    ]);
    setSkills(sk.skills);
    setExtractions(ex.extractions);
    setTaxonomy(tax.skills);
    setProjects(proj.projects);
    if (tax.skills.length > 0 && !selectedSkillId) {
      setSelectedSkillId(tax.skills[0].id);
    }
  }, [selectedSkillId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const availableGroups = useMemo(() => {
    const groups = new Set<string>();
    for (const s of skills) {
      groups.add(resolveSkillGroup({ category: s.category as OnetSkill['category'], skill_group: s.skill_group }));
    }
    return Array.from(groups).sort((a, b) => a.localeCompare(b));
  }, [skills]);

  const timelineData = useMemo(() => {
    const sorted = [...skills].sort(
      (a, b) => new Date(a.created_at ?? 0).getTime() - new Date(b.created_at ?? 0).getTime(),
    );
    return sorted.map((s, idx) => ({ skill: s.skill_name, total: idx + 1 }));
  }, [skills]);

  const handleReview = async (id: string, action: 'confirm' | 'reject') => {
    await apiRequest(`/api/students/me/skill-extractions/${id}/review`, {
      method: 'POST',
      body: JSON.stringify({ action, proficiency: 'intermediate' }),
    });
    await loadAll();
  };

  const addSkillById = async (skillId: string) => {
    const res = await apiRequest<{ relatedSuggestions?: RelatedSuggestion[] }>(
      '/api/students/me/skills',
      {
        method: 'POST',
        body: JSON.stringify({
          skillId,
          proficiency,
          experienceMonths: Number(experienceMonths),
          evidenceStatus: projectId ? 'project_evidenced' : 'self_reported',
          projectId: projectId || null,
          evidenceText: evidenceText || undefined,
        }),
      },
    );
    setSuggestions(res.relatedSuggestions ?? []);
    setEvidenceText('');
    setProjectId('');
    await loadAll();
  };

  const handleAddSkill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSkillId) return;
    await addSkillById(selectedSkillId);
  };

  const handleSaveEdit = async (id: string) => {
    await apiRequest(`/api/students/me/skills/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ proficiency: editProf, experienceMonths: Number(editMonths) }),
    });
    setEditingSkill(null);
    await loadAll();
  };

  const handleDelete = async (id: string) => {
    await apiRequest(`/api/students/me/skills/${id}`, { method: 'DELETE' });
    await loadAll();
  };

  const filteredSkills = skills.filter((s) => {
    const catOk = categoryFilter === 'All' || s.category === categoryFilter;
    const grp = resolveSkillGroup({ category: s.category as OnetSkill['category'], skill_group: s.skill_group });
    const grpOk = groupFilter === 'All' || grp === groupFilter;
    const textOk =
      !skillFilterText.trim() ||
      s.skill_name.toLowerCase().includes(skillFilterText.toLowerCase()) ||
      grp.toLowerCase().includes(skillFilterText.toLowerCase());
    return catOk && grpOk && textOk;
  });

  return (
    <DashboardLayout
      title="My Skills"
      subtitle="Add your technical and soft skills, review AI suggestions, and back them with proof."
      actions={
        <button
          type="button"
          onClick={() => {
            setSuggestions([]);
            setDrawerOpen(true);
          }}
          className="inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold text-white shadow-sm"
          style={{ backgroundColor: 'var(--sb-primary)' }}
        >
          <Plus className="h-4 w-4" /> Add Skill
        </button>
      }
    >

      {/* Pending Resume Suggestions Banner */}
      {extractions.length > 0 && (
        <div className="mb-6 bg-amber-50 border border-amber-200 rounded-2xl p-5 shadow-sm">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div>
              <h2 className="text-sm font-bold text-[#12203A]">
                Skills Found in Your Resume ({extractions.length})
              </h2>
              <p className="text-xs text-slate-600">
                Approve skills you actually know to add them to your profile.
              </p>
            </div>
          </div>
          <div className="grid sm:grid-cols-2 gap-2.5">
            {extractions.map((ex) => (
              <div
                key={ex.id}
                className="bg-white rounded-xl p-3 border border-amber-200 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-sm text-[#12203A] truncate">{ex.skill_name}</div>
                  <div className="text-xs text-slate-500">From &ldquo;{ex.source_text}&rdquo;</div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={() => void handleReview(ex.id, 'confirm')}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#1AA097] text-white px-2.5 py-1 text-xs font-semibold"
                  >
                    <Check className="h-3 w-3" /> Add
                  </button>
                  <button
                    onClick={() => void handleReview(ex.id, 'reject')}
                    className="rounded-lg border border-slate-200 hover:bg-slate-50 p-1 text-slate-500"
                    title="Dismiss"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Search + Category Pills + Growth Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              value={skillFilterText}
              onChange={(e) => setSkillFilterText(e.target.value)}
              placeholder="Search skills..."
              className="pl-8 pr-3 py-1.5 rounded-full border border-slate-200 bg-white text-xs w-44"
            />
          </div>
          {availableGroups.length > 0 && (
            <select
              value={groupFilter}
              onChange={(e) => setGroupFilter(e.target.value)}
              className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
            >
              <option value="All">All Skill Groups</option>
              {availableGroups.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          )}
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              onClick={() => setCategoryFilter(cat)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold capitalize transition-colors ${
                categoryFilter === cat
                  ? 'bg-[#12203A] text-white'
                  : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              {cat} ({cat === 'All' ? skills.length : skills.filter((s) => s.category === cat).length})
            </button>
          ))}
        </div>

        {timelineData.length > 1 && (
          <button
            type="button"
            onClick={() => setShowGrowth((v) => !v)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2767B5] hover:underline"
          >
            <TrendingUp className="h-3.5 w-3.5" />
            {showGrowth ? 'Hide Growth Chart' : 'Show Skill Growth'}
            {showGrowth ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>
        )}
      </div>

      {showGrowth && timelineData.length > 1 && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm mb-6">
          <div className="h-40 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={timelineData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="skill" tick={{ fontSize: 10 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Area type="monotone" dataKey="total" name="Skills Added" stroke="#2767B5" fill="#2767B5" fillOpacity={0.15} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Skills Grid */}
      {filteredSkills.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-3 shadow-sm">
          <Sparkles className="h-10 w-10 text-[#2767B5] mx-auto" />
          <h3 className="text-base font-bold text-[#12203A]">No skills added yet</h3>
          <p className="text-sm text-slate-500 max-w-md mx-auto">
            Add programming languages, tools, and soft skills you know so we can match you to jobs.
          </p>
          <button
            onClick={() => setDrawerOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-[#2767B5] hover:bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white"
          >
            <Plus className="h-4 w-4" /> Add Your First Skill
          </button>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
          {filteredSkills.map((s) => (
            <div
              key={s.id}
              className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between gap-3"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-bold text-[#12203A] text-base">{s.skill_name}</h3>
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 mt-0.5">
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                        {s.skill_group || s.category}
                      </span>
                      <span className="capitalize text-slate-400">· {s.category}</span>
                      {s.experience_months > 0 && (
                        <span className="text-slate-400">· {s.experience_months} mos</span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => {
                        setEditingSkill(s.id);
                        setEditProf(s.proficiency);
                        setEditMonths(s.experience_months ?? 0);
                      }}
                      className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-[#2767B5]"
                      title="Edit level"
                    >
                      <Edit3 className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => void handleDelete(s.id)}
                      className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-red-600"
                      title="Remove skill"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 mt-3">
                  <ProficiencyBadge level={s.proficiency} />
                  <VerificationTierBadge tier={s.evidence_status} />
                </div>

                {s.evidence_text && (
                  <p className="text-xs text-slate-600 mt-2.5 bg-slate-50 rounded-lg px-3 py-2">{s.evidence_text}</p>
                )}

                {s.evidenceItems && s.evidenceItems.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-2.5">
                    {s.evidenceItems.map((ev) => (
                      <span
                        key={ev.id}
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-50 border border-slate-200 px-2.5 py-0.5 text-xs text-slate-700"
                      >
                        <Link2 className="h-3 w-3 text-[#1AA097]" />
                        {ev.reference_title}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {editingSkill === s.id && (
                <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2">
                  <select
                    value={editProf}
                    onChange={(e) => setEditProf(e.target.value)}
                    className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
                  >
                    {Object.entries(PROFICIENCY_META).map(([k, m]) => (
                      <option key={k} value={k}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    value={editMonths}
                    onChange={(e) => setEditMonths(Number(e.target.value))}
                    className="w-24 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                    placeholder="Months"
                  />
                  <button
                    onClick={() => void handleSaveEdit(s.id)}
                    className="rounded-lg bg-[#1AA097] text-white px-3 py-1.5 text-xs font-semibold"
                  >
                    Save
                  </button>
                  <button onClick={() => setEditingSkill(null)} className="text-xs text-slate-500 px-2">
                    Cancel
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <SlideDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title="Add a Skill"
        subtitle="Select a category (e.g. Programming Languages, Cloud, Business) and pick your skill."
      >
        <form onSubmit={handleAddSkill} className="space-y-4">
          <SkillCategorySelector
            taxonomy={taxonomy}
            selectedSkillId={selectedSkillId}
            onSelectSkillId={setSelectedSkillId}
            existingSkillIds={skills.map((s) => s.skill_id)}
          />

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Your Level</label>
              <select
                value={proficiency}
                onChange={(e) => setProficiency(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                {Object.entries(PROFICIENCY_META).map(([key, meta]) => (
                  <option key={key} value={key}>
                    {meta.label} — {meta.description}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Months Used</label>
              <input
                type="number"
                min={0}
                max={600}
                value={experienceMonths}
                onChange={(e) => setExperienceMonths(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          {projects.length > 0 && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Link a Project as Proof (Optional)
              </label>
              <select
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="">Skip for now</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Short Note (Optional)</label>
            <textarea
              rows={2}
              value={evidenceText}
              onChange={(e) => setEvidenceText(e.target.value)}
              placeholder="Where have you used this skill?"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <button
            type="submit"
            className="w-full rounded-xl bg-[#2767B5] hover:bg-blue-600 py-2.5 text-sm font-semibold text-white"
          >
            Save Skill
          </button>
        </form>

        {suggestions.length > 0 && (
          <div className="mt-6 pt-5 border-t border-slate-200 space-y-2.5">
            <div className="text-xs font-bold text-[#12203A] flex items-center gap-1.5">
              <Sparkles className="h-4 w-4 text-[#1AA097]" /> Related Skills You Might Also Know
            </div>
            <div className="flex flex-wrap gap-2">
              {suggestions.map((sg) => (
                <button
                  key={sg.skill_id}
                  type="button"
                  onClick={() => void addSkillById(sg.skill_id)}
                  className="inline-flex items-center gap-1 rounded-full bg-teal-50 border border-teal-200 text-[#0F766E] hover:bg-teal-100 px-3 py-1 text-xs font-semibold"
                >
                  + {sg.name}
                </button>
              ))}
            </div>
          </div>
        )}
      </SlideDrawer>
    </DashboardLayout>
  );
}
