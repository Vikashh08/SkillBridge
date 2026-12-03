import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Link2, Pencil, Plus, ShieldCheck, Trash2, Trophy } from 'lucide-react';
import { apiRequest } from '../../api/client';
import { DashboardLayout } from '../../components/DashboardLayout';
import { SlideDrawer } from '../../components/student/SlideDrawer';
import { StudentHubTabs } from '../../components/student/StudentHubTabs';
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
  const [drawerOpen, setDrawerOpen] = useState(false);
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

  const openCreate = () => {
    setEditingId(null);
    setTitle('');
    setCategory('hackathon');
    setOrganizer('');
    setAchievedDate('');
    setDescription('');
    setSkillId('');
    setDrawerOpen(true);
  };

  const openEdit = (a: AchievementRow) => {
    setEditingId(a.id);
    setTitle(a.title);
    setCategory(a.category);
    setOrganizer(a.organizer ?? '');
    setAchievedDate(a.achieved_date?.slice(0, 10) ?? '');
    setDescription(a.description ?? '');
    setSkillId(a.linked_skill_id ?? '');
    setDrawerOpen(true);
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
      setMsg('Achievement added.');
    }
    setDrawerOpen(false);
    await loadAll();
  };

  const handleRequestEndorsement = async (id: string) => {
    await apiRequest(`/api/students/me/achievements/${id}/request-endorsement`, { method: 'POST' });
    setMsg('Endorsement request sent to faculty.');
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
      title="Resume & Portfolio"
      subtitle="Highlight hackathons, competitions, publications, awards, sports, and campus leadership."
      actions={
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-xl bg-[#2767B5] hover:bg-blue-600 px-4 py-2 text-xs font-semibold text-white"
        >
          <Plus className="h-4 w-4" /> Add Achievement
        </button>
      }
    >
      <StudentHubTabs hub="portfolio" />

      {msg && (
        <div className="mb-5 rounded-xl bg-teal-50 border border-teal-200 px-4 py-3 text-sm font-medium text-[#0F766E]">
          {msg}
        </div>
      )}

      <div className="flex flex-wrap gap-2 mb-6">
        <button
          onClick={() => setFilterCat('all')}
          className={`rounded-full px-3.5 py-1.5 text-xs font-semibold ${
            filterCat === 'all' ? 'bg-[#12203A] text-white' : 'bg-white border border-slate-200 text-slate-600'
          }`}
        >
          All ({achievements.length})
        </button>
        {CATEGORIES.map((c) => (
          <button
            key={c}
            onClick={() => setFilterCat(c)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold capitalize ${
              filterCat === c ? 'bg-[#12203A] text-white' : 'bg-white border border-slate-200 text-slate-600'
            }`}
          >
            {c}
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-3 shadow-sm">
          <Trophy className="h-10 w-10 text-[#1AA097] mx-auto" />
          <h3 className="text-base font-bold text-[#12203A]">No achievements listed yet</h3>
          <p className="text-sm text-slate-500 max-w-md mx-auto">
            Competitions, hackathons, awards, and leadership roles stand out to recruiters.
          </p>
          <button
            onClick={openCreate}
            className="inline-flex items-center gap-2 rounded-xl bg-[#1AA097] hover:bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white"
          >
            <Plus className="h-4 w-4" /> Add First Achievement
          </button>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
          <div className="relative pl-6 border-l-2 border-slate-200 space-y-5">
            {visible.map((a) => (
              <div key={a.id} className="relative">
                <span className="absolute -left-[31px] top-1.5 h-3.5 w-3.5 rounded-full bg-[#1AA097] ring-4 ring-white" />
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-[#12203A] text-base">{a.title}</span>
                        <span className="rounded-full bg-blue-50 text-[#2767B5] px-2.5 py-0.5 text-xs font-semibold capitalize">
                          {a.category}
                        </span>
                        {a.endorsement_status === 'faculty_endorsed' && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-0.5 text-xs font-semibold">
                            <CheckCircle2 className="h-3 w-3" /> Faculty Endorsed
                          </span>
                        )}
                        {a.endorsement_status === 'pending_endorsement' && (
                          <span className="rounded-full bg-amber-50 text-amber-700 px-2.5 py-0.5 text-xs font-semibold">
                            Pending Endorsement
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {a.organizer ?? 'Independent'} {a.achieved_date ? `· ${a.achieved_date.slice(0, 10)}` : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button onClick={() => openEdit(a)} className="p-1.5 rounded-lg hover:bg-white text-slate-400 hover:text-[#2767B5]">
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button onClick={() => void handleDelete(a.id)} className="p-1.5 rounded-lg hover:bg-white text-slate-400 hover:text-red-600">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                  {a.description && <p className="text-sm text-slate-600">{a.description}</p>}
                  <div className="flex items-center justify-between text-xs pt-1">
                    {a.linked_skill_name ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 text-[#0F766E] border border-teal-200 px-2.5 py-0.5 font-medium">
                        <Link2 className="h-3 w-3" /> {a.linked_skill_name}
                      </span>
                    ) : (
                      <span />
                    )}
                    {a.endorsement_status === 'self_reported' && (
                      <button
                        onClick={() => void handleRequestEndorsement(a.id)}
                        className="inline-flex items-center gap-1 font-semibold text-[#2767B5] hover:underline"
                      >
                        <ShieldCheck className="h-3.5 w-3.5" /> Ask Faculty to Endorse
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <SlideDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={editingId ? 'Edit Achievement' : 'Add Achievement'}
        subtitle="Competitions, hackathons, awards, sports, publications, and campus roles."
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Title *</label>
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Smart India Hackathon Finalist"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as AchievementCategory)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white capitalize"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c} className="capitalize">
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Date</label>
              <input
                type="date"
                value={achievedDate}
                onChange={(e) => setAchievedDate(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Organizer / Event</label>
            <input
              value={organizer}
              onChange={(e) => setOrganizer(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Link to Skill (Optional)</label>
            <select
              value={skillId}
              onChange={(e) => setSkillId(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="">None</option>
              {taxonomy.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Short Description</label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Outcome, rank, or your role..."
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            className="w-full rounded-xl bg-[#2767B5] hover:bg-blue-600 py-2.5 text-sm font-semibold text-white"
          >
            {editingId ? 'Save Changes' : 'Save Achievement'}
          </button>
        </form>
      </SlideDrawer>
    </DashboardLayout>
  );
}
