import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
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
import {
  PROFICIENCY_META,
  ProficiencyBadge,
  VerificationTierBadge,
} from '../../components/student/SkillBadges';
import type { OnetSkill } from '../../types';

interface SkillEvidenceItem {
  id: string;
  evidence_type: string;
  reference_title: string;
  reference_url: string | null;
  verified_status: string;
}

interface StudentSkillRow {
  id: string;
  skill_id: string;
  skill_name: string;
  external_id: string;
  category: string;
  proficiency: string;
  experience_months: number;
  evidence_status: string;
  source_phrase?: string;
  evidence_text?: string;
  created_at?: string;
  evidenceItems?: SkillEvidenceItem[];
}

interface PendingExtraction {
  id: string;
  source_text: string;
  evidence_span: string;
  skill_id: string;
  skill_name: string;
  external_id: string;
  confidence: number;
}

interface RelatedSuggestion {
  skill_id: string;
  external_id: string;
  name: string;
}

interface ProjectOption {
  id: string;
  title: string;
}

const TRACKS = ['All', 'technical', 'tool', 'domain', 'soft'] as const;

export function StudentSkillsPage() {
  const [skills, setSkills] = useState<StudentSkillRow[]>([]);
  const [extractions, setExtractions] = useState<PendingExtraction[]>([]);
  const [taxonomy, setTaxonomy] = useState<OnetSkill[]>([]);
  const [projects, setProjects] = useState<ProjectOption[]>([]);

  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<(typeof TRACKS)[number]>('All');

  const [selectedSkillId, setSelectedSkillId] = useState('');
  const [proficiency, setProficiency] = useState('intermediate');
  const [experienceMonths, setExperienceMonths] = useState(6);
  const [evidenceStatus, setEvidenceStatus] = useState('self_reported');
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

  const filteredTaxonomy = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return taxonomy.filter((t) => {
      const catMatch = categoryFilter === 'All' || t.category === categoryFilter;
      const textMatch =
        !q ||
        t.name.toLowerCase().includes(q) ||
        t.external_id.toLowerCase().includes(q) ||
        (t.aliases ?? []).some((a) => a.toLowerCase().includes(q));
      return catMatch && textMatch;
    });
  }, [taxonomy, searchQuery, categoryFilter]);

  const timelineData = useMemo(() => {
    const sorted = [...skills].sort(
      (a, b) => new Date(a.created_at ?? 0).getTime() - new Date(b.created_at ?? 0).getTime(),
    );
    return sorted.map((s, idx) => ({
      step: idx + 1,
      skill: s.skill_name,
      total: idx + 1,
    }));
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
          evidenceStatus: projectId ? 'project_evidenced' : evidenceStatus,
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

  const filteredSkills = skills.filter((s) =>
    categoryFilter === 'All' ? true : s.category === categoryFilter,
  );

  return (
    <DashboardLayout
      title="Skills Management"
      subtitle="Search O*NET taxonomy, record student-reported proficiency (5 levels), attach project evidence, and track skill growth"
    >
      {/* Pending AI Extractions */}
      {extractions.length > 0 && (
        <div className="mb-6 bg-amber-50 border border-amber-200 rounded-2xl p-5 shadow-sm">
          <h2 className="text-base font-bold text-[#12203A]">
            Pending AI Resume Skill Proposals ({extractions.length})
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            AI suggestions require explicit student approval before being added to your profile.
          </p>
          <div className="mt-3 space-y-2.5">
            {extractions.map((ex) => (
              <div
                key={ex.id}
                className="bg-white rounded-xl p-3.5 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-[#12203A]">{ex.skill_name}</span>
                    <span className="text-xs text-slate-500">O*NET {ex.external_id}</span>
                    <span className="rounded bg-[#1AA097]/15 text-[#1AA097] px-2 py-0.5 text-xs font-medium">
                      {Math.round(Number(ex.confidence) * 100)}% match
                    </span>
                  </div>
                  <div className="text-xs text-slate-600 mt-0.5">
                    Matched &ldquo;{ex.source_text}&rdquo; {ex.evidence_span && `· ${ex.evidence_span}`}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => void handleReview(ex.id, 'confirm')}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#1AA097] hover:bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    <Check className="h-3.5 w-3.5" /> Confirm
                  </button>
                  <button
                    onClick={() => void handleReview(ex.id, 'reject')}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 hover:bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700"
                  >
                    <X className="h-3.5 w-3.5" /> Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Category Filter Pills */}
      <div className="flex flex-wrap items-center gap-2 mb-6">
        {TRACKS.map((cat) => (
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

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Left: Add Skill + Related Suggestions */}
        <div className="lg:col-span-5 space-y-5">
          <form
            onSubmit={handleAddSkill}
            className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm space-y-4"
          >
            <h2 className="font-bold text-[#12203A]">Search &amp; Add O*NET Skill</h2>
            <div className="relative">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search React, Java, DBMS, Docker..."
                className="w-full rounded-xl border border-slate-300 pl-9 pr-3 py-2 text-sm"
              />
            </div>

            <select
              value={selectedSkillId}
              onChange={(e) => setSelectedSkillId(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              {filteredTaxonomy.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} [{t.category}] — {t.external_id}
                </option>
              ))}
            </select>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Student-Reported Level
                </label>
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
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Experience (Months)
                </label>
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

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Attach Project Evidence (Optional)
              </label>
              <select
                value={projectId}
                onChange={(e) => {
                  setProjectId(e.target.value);
                  if (e.target.value) setEvidenceStatus('project_evidenced');
                }}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="">None — mark as self-reported for now</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    Project: {p.title}
                  </option>
                ))}
              </select>
            </div>

            <textarea
              rows={2}
              value={evidenceText}
              onChange={(e) => setEvidenceText(e.target.value)}
              placeholder="Context note (e.g. Built REST API in Semester 6 project)"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#2767B5] hover:bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white"
            >
              <Plus className="h-4 w-4" /> Save Confirmed Skill
            </button>
          </form>

          {suggestions.length > 0 && (
            <div className="bg-white rounded-2xl border border-[#1AA097]/40 p-5 shadow-sm space-y-2.5">
              <div className="font-bold text-sm text-[#12203A] flex items-center gap-1.5">
                <Sparkles className="h-4 w-4 text-[#1AA097]" /> Related Skill Suggestions
              </div>
              <p className="text-[11px] text-slate-500">
                Suggested from taxonomy co-occurrence. Optional — nothing is auto-added.
              </p>
              {suggestions.map((sg) => (
                <div
                  key={sg.skill_id}
                  className="p-2.5 rounded-xl bg-[#F1F5F9] flex items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <div className="font-semibold text-[#12203A]">{sg.name}</div>
                    <div className="text-[11px] text-slate-500">O*NET {sg.external_id}</div>
                  </div>
                  <button
                    onClick={() => void addSkillById(sg.skill_id)}
                    className="rounded-lg bg-[#1AA097] text-white px-2.5 py-1 text-[11px] font-semibold"
                  >
                    + Add
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right: Skills Timeline + Confirmed Skills List */}
        <div className="lg:col-span-7 space-y-6">
          {timelineData.length > 1 && (
            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
              <h2 className="font-bold text-[#12203A] flex items-center gap-2 text-sm mb-3">
                <TrendingUp className="h-4 w-4 text-[#2767B5]" /> Skill Development Over Time
              </h2>
              <div className="h-36 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={timelineData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="skill" tick={{ fontSize: 10 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Area type="monotone" dataKey="total" name="Cumulative Skills" stroke="#2767B5" fill="#2767B5" fillOpacity={0.15} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
            <h2 className="font-bold text-[#12203A] mb-4">
              Confirmed Skills &amp; Evidence ({filteredSkills.length})
            </h2>
            <div className="space-y-3">
              {filteredSkills.map((s) => (
                <div
                  key={s.id}
                  className="p-4 rounded-xl bg-[#F1F5F9] border border-slate-200/80 space-y-2"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-[#12203A]">{s.skill_name}</span>
                        <span className="text-[11px] text-slate-500 capitalize">
                          {s.category} · O*NET {s.external_id}
                        </span>
                        <ProficiencyBadge level={s.proficiency} />
                        <VerificationTierBadge tier={s.evidence_status} />
                        {s.experience_months > 0 && (
                          <span className="text-[11px] font-medium text-slate-600">
                            {s.experience_months} mo ({(s.experience_months / 12).toFixed(1)} yrs)
                          </span>
                        )}
                      </div>
                      {s.evidence_text && <p className="text-xs text-slate-600">{s.evidence_text}</p>}
                      {s.evidenceItems && s.evidenceItems.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {s.evidenceItems.map((ev) => (
                            <span
                              key={ev.id}
                              className="inline-flex items-center gap-1 rounded-lg bg-white border border-slate-200 px-2 py-0.5 text-[11px] text-slate-700"
                            >
                              <Link2 className="h-3 w-3 text-[#1AA097]" />
                              {ev.evidence_type}: {ev.reference_title}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={() => {
                          setEditingSkill(s.id);
                          setEditProf(s.proficiency);
                          setEditMonths(s.experience_months ?? 0);
                        }}
                        className="p-1.5 text-slate-400 hover:text-[#2767B5]"
                        title="Edit proficiency"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => void handleDelete(s.id)}
                        className="p-1.5 text-slate-400 hover:text-red-600"
                        title="Remove skill"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {editingSkill === s.id && (
                    <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center gap-2">
                      <select
                        value={editProf}
                        onChange={(e) => setEditProf(e.target.value)}
                        className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs bg-white"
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
                        className="w-20 rounded-lg border border-slate-300 px-2.5 py-1 text-xs"
                        placeholder="Months"
                      />
                      <button
                        onClick={() => void handleSaveEdit(s.id)}
                        className="rounded-lg bg-[#1AA097] text-white px-3 py-1 text-xs font-semibold"
                      >
                        Save
                      </button>
                      <button
                        onClick={() => setEditingSkill(null)}
                        className="text-xs text-slate-500 px-2"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
