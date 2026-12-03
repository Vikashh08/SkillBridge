import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Compass, Edit3, Layers, Map, Target } from 'lucide-react';
import { apiRequest } from '../../api/client';
import { DashboardLayout } from '../../components/DashboardLayout';
import { SlideDrawer } from '../../components/student/SlideDrawer';
import { StudentHubTabs } from '../../components/student/StudentHubTabs';

interface OccupationRecommendation {
  id: string;
  socCode: string;
  title: string;
  description: string;
  jobZone: number;
  readinessPct: number;
  matchedSkills: Array<{ skillId: string; name: string; externalId: string }>;
  missingSkills: Array<{ skillId: string; name: string; externalId: string }>;
}

export function CareerPreferencesPage() {
  const [targetRoles, setTargetRoles] = useState('');
  const [preferredIndustries, setPreferredIndustries] = useState('');
  const [preferredLocations, setPreferredLocations] = useState('');
  const [workPreference, setWorkPreference] = useState<'onsite' | 'hybrid' | 'remote' | 'flexible'>('hybrid');
  const [employmentTypes, setEmploymentTypes] = useState('Internship, Full-time');
  const [expectedGraduation, setExpectedGraduation] = useState('');
  const [targetSkills, setTargetSkills] = useState('');
  const [selectedOccIds, setSelectedOccIds] = useState<string[]>([]);

  const [recommendations, setRecommendations] = useState<OccupationRecommendation[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    const [prefRes, expRes] = await Promise.all([
      apiRequest<{
        preferences: {
          target_roles: string[];
          preferred_industries: string[];
          preferred_locations: string[];
          work_preference: 'onsite' | 'hybrid' | 'remote' | 'flexible';
          employment_types: string[];
          expected_graduation: string | null;
          target_skills: string[];
          target_occupation_ids: string[];
        };
      }>('/api/students/me/career-preferences'),
      apiRequest<{ recommendations: OccupationRecommendation[] }>('/api/students/me/career-explorer'),
    ]);

    const p = prefRes.preferences;
    if (p) {
      setTargetRoles((p.target_roles ?? []).join(', '));
      setPreferredIndustries((p.preferred_industries ?? []).join(', '));
      setPreferredLocations((p.preferred_locations ?? []).join(', '));
      setWorkPreference(p.work_preference ?? 'hybrid');
      setEmploymentTypes((p.employment_types ?? []).join(', '));
      setExpectedGraduation(p.expected_graduation ? p.expected_graduation.slice(0, 10) : '');
      setTargetSkills((p.target_skills ?? []).join(', '));
      setSelectedOccIds(p.target_occupation_ids ?? []);
    }
    setRecommendations(expRes.recommendations);
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    await apiRequest('/api/students/me/career-preferences', {
      method: 'PUT',
      body: JSON.stringify({
        targetRoles: targetRoles.split(',').map((s) => s.trim()).filter(Boolean),
        preferredIndustries: preferredIndustries.split(',').map((s) => s.trim()).filter(Boolean),
        preferredLocations: preferredLocations.split(',').map((s) => s.trim()).filter(Boolean),
        workPreference,
        employmentTypes: employmentTypes.split(',').map((s) => s.trim()).filter(Boolean),
        expectedGraduation: expectedGraduation || null,
        targetSkills: targetSkills.split(',').map((s) => s.trim()).filter(Boolean),
        targetOccupationIds: selectedOccIds,
      }),
    });
    setDrawerOpen(false);
    setMsg('Career goals updated.');
    await loadAll();
  };

  const toggleOcc = (id: string) => {
    setSelectedOccIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : prev.length < 3 ? [...prev, id] : [...prev.slice(1), id],
    );
  };

  const comparedOccs =
    selectedOccIds.length > 0
      ? recommendations.filter((r) => selectedOccIds.includes(r.id))
      : recommendations.slice(0, 2);

  return (
    <DashboardLayout
      title="Profile & Academics"
      subtitle="Set your target roles, preferred locations, and compare career paths based on your skills."
      actions={
        <>
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-[#2767B5] hover:bg-blue-600 px-4 py-2 text-xs font-semibold text-white"
          >
            <Edit3 className="h-3.5 w-3.5" /> Edit Career Goals
          </button>
          <Link
            to="/student/roadmap"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-4 py-2 text-xs font-semibold text-[#12203A]"
          >
            <Map className="h-4 w-4 text-[#1AA097]" /> Learning Roadmap
          </Link>
        </>
      }
    >
      <StudentHubTabs hub="profile" />

      {msg && (
        <div className="mb-5 rounded-xl bg-teal-50 border border-teal-200 px-4 py-3 text-sm font-medium text-[#0F766E]">
          {msg}
        </div>
      )}

      {/* Clean Goal Summary Card */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm mb-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-bold text-[#12203A] flex items-center gap-2">
            <Target className="h-4 w-4 text-[#2767B5]" /> Your Career Target
          </h2>
          <button
            onClick={() => setDrawerOpen(true)}
            className="text-xs font-semibold text-[#2767B5] hover:underline"
          >
            Update Preferences →
          </button>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 text-sm">
          <div className="p-3.5 rounded-xl bg-slate-50">
            <div className="text-xs text-slate-500 mb-1">Target Roles</div>
            <div className="font-semibold text-[#12203A]">{targetRoles || 'Not set yet'}</div>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-50">
            <div className="text-xs text-slate-500 mb-1">Work Style &amp; Type</div>
            <div className="font-semibold text-[#12203A] capitalize">
              {workPreference} · {employmentTypes || 'Flexible'}
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-50">
            <div className="text-xs text-slate-500 mb-1">Preferred Locations</div>
            <div className="font-semibold text-[#12203A]">{preferredLocations || 'Open to any'}</div>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-50">
            <div className="text-xs text-slate-500 mb-1">Skills to Learn Next</div>
            <div className="font-semibold text-[#12203A]">{targetSkills || 'Explore paths below'}</div>
          </div>
        </div>
      </div>

      {/* Career Explorer & Comparison */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-3">
          <div>
            <h3 className="text-base font-bold text-[#12203A] flex items-center gap-2">
              <Compass className="h-4 w-4 text-[#1AA097]" /> Recommended Career Paths
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Click any 2 or 3 roles below to compare required skills side-by-side.
            </p>
          </div>
          <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
            {recommendations.map((occ) => {
              const selected = selectedOccIds.includes(occ.id);
              return (
                <div
                  key={occ.id}
                  onClick={() => toggleOcc(occ.id)}
                  className={`p-4 rounded-xl border cursor-pointer transition-all ${
                    selected
                      ? 'bg-blue-50/70 border-[#2767B5]'
                      : 'bg-slate-50 border-slate-200/80 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="font-bold text-[#12203A] text-sm">{occ.title}</div>
                      <p className="text-xs text-slate-500 mt-1 line-clamp-2">{occ.description}</p>
                    </div>
                    <span className="rounded-full bg-teal-50 text-[#0F766E] border border-teal-200 px-2.5 py-0.5 text-xs font-bold shrink-0">
                      {occ.readinessPct}% Match
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
          <h3 className="text-base font-bold text-[#12203A] flex items-center gap-2">
            <Layers className="h-4 w-4 text-[#2767B5]" /> Side-by-Side Comparison
          </h3>
          <div className="space-y-4">
            {comparedOccs.map((occ) => (
              <div key={occ.id} className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="font-bold text-[#12203A] text-sm">{occ.title}</div>
                  <span className="text-xs font-semibold text-[#2767B5]">{occ.readinessPct}% Ready</span>
                </div>
                <div className="text-xs">
                  <span className="font-semibold text-emerald-700">You Have ({occ.matchedSkills.length}): </span>
                  {occ.matchedSkills.map((s) => s.name).join(', ') || 'None yet'}
                </div>
                <div className="text-xs">
                  <span className="font-semibold text-amber-800">To Learn ({occ.missingSkills.length}): </span>
                  {occ.missingSkills.map((s) => s.name).join(', ') || 'None'}
                </div>
                <Link
                  to="/student/skill-gap"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#2767B5] hover:underline"
                >
                  Open Skill Gap Plan <ArrowRight className="h-3 w-3" />
                </Link>
              </div>
            ))}
          </div>
        </div>
      </div>

      <SlideDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title="Edit Career Goals"
        subtitle="We use these preferences to rank jobs and career suggestions."
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Target Job Roles</label>
            <input
              value={targetRoles}
              onChange={(e) => setTargetRoles(e.target.value)}
              placeholder="Full Stack Developer, Backend Engineer"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Preferred Industries</label>
            <input
              value={preferredIndustries}
              onChange={(e) => setPreferredIndustries(e.target.value)}
              placeholder="Software, FinTech, Cloud"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Preferred Locations</label>
            <input
              value={preferredLocations}
              onChange={(e) => setPreferredLocations(e.target.value)}
              placeholder="Bengaluru, Hyderabad, Remote"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Work Mode</label>
              <select
                value={workPreference}
                onChange={(e) => setWorkPreference(e.target.value as typeof workPreference)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="hybrid">Hybrid</option>
                <option value="remote">Remote</option>
                <option value="onsite">On-site</option>
                <option value="flexible">Flexible</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Graduation Date</label>
              <input
                type="date"
                value={expectedGraduation}
                onChange={(e) => setExpectedGraduation(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Employment Types</label>
            <input
              value={employmentTypes}
              onChange={(e) => setEmploymentTypes(e.target.value)}
              placeholder="Internship, Full-time"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Target Skills to Learn</label>
            <input
              value={targetSkills}
              onChange={(e) => setTargetSkills(e.target.value)}
              placeholder="Docker, Kubernetes, System Design"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#2767B5] hover:bg-blue-600 py-2.5 text-sm font-semibold text-white"
          >
            <CheckCircle2 className="h-4 w-4" /> Save Preferences
          </button>
        </form>
      </SlideDrawer>
    </DashboardLayout>
  );
}
