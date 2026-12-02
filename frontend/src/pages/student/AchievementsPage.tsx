import React, { useCallback, useEffect, useState } from 'react';
import { Award, CheckCircle2, Link2, Pencil, Plus, ShieldCheck, Trash2, Trophy } from 'lucide-react';
import { apiRequest } from '../../api/client';
import { DashboardLayout } from '../../components/DashboardLayout';
import type { OnetSkill } from '../../types';

type AchievementCategory =
  | 'competition'
  | 'hackathon'
  | 'publication'
  | 'award'
  | 'sports'
  | 'leadership'
  | 'workshop'
  | 'volunteering';

interface AchievementRow {
  id: string;
  title: string;
  category: AchievementCategory;
  organizer?: string | null;
  achieved_date?: string | null;
  description?: string | null;
  endorsement_status: 'self_reported' | 'pending_endorsement' | 'faculty_endorsed';
  linked_skill_id?: string | null;
  linked_skill_name?: string | null;
}

const CATEGORIES: AchievementCategory[] = [
  'hackathon',
  'competition',
  'publication',
  'award',
  'sports',
  'leadership',
  'workshop',
  'volunteering',
];

export function AchievementsPage() {
  const [achievements, setAchievements] = useState<AchievementRow[]>([]);
  const [taxonomy, setTaxonomy] = useState<OnetSkill[]>([]);
  const [filterCat, setFilterCat] = useState<string>('all');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<AchievementCategory>('hackathon');
  const [organizer, setOrganizer] = useState('');
  const [achievedDate, setAchievedDate] = useState('');
  const [description, setDescription] = useState('');
  const [skillId, setSkillId] = useState('');

  const loadAll = useCallback(async () => {
    const [aRes, tRes] = await Promise.all([
      apiRequest<{ achievements: AchievementRow[] }>('/api/students/me/achievements'),
      apiRequest<{ skills: OnetSkill[] }>('/api/onet/skills'),
    ]);
    setAchievements(aRes.achievements);
    setTaxonomy(tRes.skills);
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setCategory('hackathon');
    setOrganizer('');
    setAchievedDate('');
    setDescription('');
    setSkillId('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    const payload = {
      title,
      category,
      organizer: organizer.trim() || null,
      achievedDate: achievedDate || null,
      description: description.trim() || null,
      skillId: skillId || null,
    };

    if (editingId) {
      await apiRequest(`/api/students/me/achievements/${editingId}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      setMsg('Achievement updated.');
    } else {
      await apiRequest('/api/students/me/achievements', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setMsg('Achievement added to timeline.');
    }
    resetForm();
    await loadAll();
  };

  const handleRequestEndorsement = async (id: string) => {
    await apiRequest(`/api/students/me/achievements/${id}/request-endorsement`, { method: 'POST' });
    setMsg('Faculty endorsement requested.');
    await loadAll();
  };

  const handleDelete = async (id: string) => {
    await apiRequest(`/api/students/me/achievements/${id}`, { method: 'DELETE' });
    await loadAll();
  };

  const visible =
    filterCat === 'all' ? achievements : achievements.filter((a) => a.category === filterCat);

  return (
    <DashboardLayout
      title="Achievements & Activities"
      subtitle="Document hackathons, coding competitions, publications, awards, sports, leadership, workshops, and volunteering on an interactive timeline"
    >
      {msg && (
        <div className="mb-5 rounded-xl bg-[#1AA097]/15 border border-[#1AA097]/30 px-4 py-3 text-sm font-medium text-[#12203A]">
          {msg}
        </div>
      )}

      <div className="flex flex-wrap gap-2 mb-6">
        <button
          onClick={() => setFilterCat('all')}
          className={`rounded-full px-3 py-1 text-xs font-semibold ${
            filterCat === 'all' ? 'bg-[#12203A] text-white' : 'bg-white border border-slate-200 text-slate-600'
          }`}
        >
          All ({achievements.length})
        </button>
        {CATEGORIES.map((c) => (
          <button
            key={c}
            onClick={() => setFilterCat(c)}
            className={`rounded-full px-3 py-1 text-xs font-semibold capitalize ${
              filterCat === c ? 'bg-[#12203A] text-white' : 'bg-white border border-slate-200 text-slate-600'
            }`}
          >
            {c}
          </button>
        ))}
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm space-y-3.5 h-fit"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-[#12203A] flex items-center gap-2">
              <Trophy className="h-4 w-4 text-[#1AA097]" />
              {editingId ? 'Edit Achievement' : 'Add Achievement'}
            </h2>
            {editingId && (
              <button type="button" onClick={resetForm} className="text-xs text-slate-500 hover:underline">
                Cancel
              </button>
            )}
          </div>

          <input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Title (e.g. Smart India Hackathon Finalist)"
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />

          <div className="grid grid-cols-2 gap-2.5">
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as AchievementCategory)}
              className="rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white capitalize"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c} className="capitalize">
                  {c}
                </option>
              ))}
            </select>
            <input
              type="date"
              value={achievedDate}
              onChange={(e) => setAchievedDate(e.target.value)}
              className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
          </div>

          <input
            value={organizer}
            onChange={(e) => setOrganizer(e.target.value)}
            placeholder="Organizer / Institution / Conference"
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />

          <select
            value={skillId}
            onChange={(e) => setSkillId(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white"
          >
            <option value="">Map Achievement to O*NET Skill (Optional)</option>
            {taxonomy.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} ({t.external_id})
              </option>
            ))}
          </select>

          <textarea
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Impact, ranking, or role description..."
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />

          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1AA097] hover:bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white"
          >
            <Plus className="h-4 w-4" /> {editingId ? 'Update Achievement' : 'Save Achievement'}
          </button>
        </form>

        {/* Timeline */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm">
          <h2 className="font-bold text-[#12203A] mb-5 flex items-center gap-2">
            <Award className="h-4 w-4 text-[#2767B5]" /> Achievement Timeline ({visible.length})
          </h2>
          {visible.length === 0 ? (
            <p className="text-sm text-slate-500">No achievements in this category yet.</p>
          ) : (
            <div className="relative pl-6 border-l-2 border-slate-200 space-y-5">
              {visible.map((a) => (
                <div key={a.id} className="relative">
                  <span className="absolute -left-[31px] top-1.5 h-3.5 w-3.5 rounded-full bg-[#1AA097] ring-4 ring-white" />
                  <div className="p-4 rounded-xl bg-[#F1F5F9] border border-slate-200 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-[#12203A] text-sm">{a.title}</span>
                          <span className="rounded-full bg-[#2767B5]/10 text-[#2767B5] px-2.5 py-0.5 text-[10px] font-bold uppercase">
                            {a.category}
                          </span>
                          {a.endorsement_status === 'faculty_endorsed' && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 text-emerald-800 px-2 py-0.5 text-[10px] font-bold">
                              <CheckCircle2 className="h-3 w-3" /> Faculty Endorsed
                            </span>
                          )}
                          {a.endorsement_status === 'pending_endorsement' && (
                            <span className="rounded-full bg-amber-100 text-amber-800 px-2 py-0.5 text-[10px] font-semibold">
                              Pending Endorsement
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          {a.organizer ?? 'Independent'} {a.achieved_date ? `· ${a.achieved_date.slice(0, 10)}` : ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          onClick={() => {
                            setEditingId(a.id);
                            setTitle(a.title);
                            setCategory(a.category);
                            setOrganizer(a.organizer ?? '');
                            setAchievedDate(a.achieved_date?.slice(0, 10) ?? '');
                            setDescription(a.description ?? '');
                            setSkillId(a.linked_skill_id ?? '');
                          }}
                          className="p-1 text-slate-400 hover:text-[#2767B5]"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => void handleDelete(a.id)}
                          className="p-1 text-slate-400 hover:text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    {a.description && <p className="text-xs text-slate-700">{a.description}</p>}
                    <div className="flex items-center justify-between text-xs pt-1">
                      {a.linked_skill_name ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#1AA097]/15 text-[#0F766E] px-2.5 py-0.5 text-[11px] font-medium">
                          <Link2 className="h-3 w-3" /> Skill: {a.linked_skill_name}
                        </span>
                      ) : (
                        <span />
                      )}
                      {a.endorsement_status === 'self_reported' && (
                        <button
                          onClick={() => void handleRequestEndorsement(a.id)}
                          className="inline-flex items-center gap-1 font-semibold text-[#2767B5] hover:underline"
                        >
                          <ShieldCheck className="h-3.5 w-3.5" /> Request Faculty Endorsement
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
