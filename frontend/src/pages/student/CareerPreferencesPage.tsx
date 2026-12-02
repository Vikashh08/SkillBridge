import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Compass, Layers, Map, Save, Target } from 'lucide-react';
import { apiRequest } from '../../api/client';
import { DashboardLayout } from '../../components/DashboardLayout';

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
    setMsg('Career preferences and target occupation comparisons saved!');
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
      title="Career Preferences & O*NET Explorer"
      subtitle="Define target roles, industries, locations, work mode, and compare O*NET occupation skill requirements side-by-side"
      actions={
        <Link
          to="/student/roadmap"
          className="inline-flex items-center gap-2 rounded-xl bg-[#1AA097] hover:bg-teal-700 px-4 py-2 text-xs font-semibold text-white"
        >
          <Map className="h-4 w-4" /> Personalized Learning Roadmap <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      }
    >
      {msg && (
        <div className="mb-5 rounded-xl bg-[#1AA097]/15 border border-[#1AA097]/30 px-4 py-3 text-sm font-medium text-[#12203A]">
          {msg}
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-6 mb-8">
        {/* Form */}
        <form
          onSubmit={handleSave}
          className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm space-y-4"
        >
          <h2 className="font-bold text-[#12203A] flex items-center gap-2">
            <Target className="h-4 w-4 text-[#2767B5]" /> Target Role Preferences
          </h2>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Target Job Roles</label>
            <input
              value={targetRoles}
              onChange={(e) => setTargetRoles(e.target.value)}
              placeholder="Full Stack Developer, Backend Developer"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Preferred Industries</label>
            <input
              value={preferredIndustries}
              onChange={(e) => setPreferredIndustries(e.target.value)}
              placeholder="Software Development, FinTech, Cloud"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Preferred Locations</label>
            <input
              value={preferredLocations}
              onChange={(e) => setPreferredLocations(e.target.value)}
              placeholder="Bengaluru, Hyderabad, Austin, Remote"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Work Mode</label>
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
              <label className="block text-xs font-semibold text-slate-600 mb-1">Expected Graduation</label>
              <input
                type="date"
                value={expectedGraduation}
                onChange={(e) => setExpectedGraduation(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Employment Types</label>
            <input
              value={employmentTypes}
              onChange={(e) => setEmploymentTypes(e.target.value)}
              placeholder="Internship, Full-time"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Target Skills to Learn</label>
            <input
              value={targetSkills}
              onChange={(e) => setTargetSkills(e.target.value)}
              placeholder="Kubernetes, System Design, GraphQL"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#2767B5] hover:bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white"
          >
            <Save className="h-4 w-4" /> Save Career Preferences
          </button>
        </form>

        {/* AI O*NET Occupation Recommendations */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm space-y-4">
          <div>
            <h2 className="font-bold text-[#12203A] flex items-center gap-2">
              <Compass className="h-4 w-4 text-[#1AA097]" /> Recommended O*NET Occupations
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Ranked by skill readiness and target role fit. Select up to 3 to compare paths below.
            </p>
          </div>
          <div className="space-y-3 max-h-[430px] overflow-y-auto pr-1">
            {recommendations.map((occ) => {
              const selected = selectedOccIds.includes(occ.id);
              return (
                <div
                  key={occ.id}
                  onClick={() => toggleOcc(occ.id)}
                  className={`p-4 rounded-xl border cursor-pointer transition-all ${
                    selected
                      ? 'bg-[#2767B5]/5 border-[#2767B5]'
                      : 'bg-[#F1F5F9] border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-[#12203A] text-sm">{occ.title}</span>
                        <span className="text-[11px] font-mono text-slate-500">{occ.socCode}</span>
                      </div>
                      <p className="text-xs text-slate-600 mt-1 line-clamp-2">{occ.description}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="inline-block rounded-full bg-[#1AA097]/15 text-[#0F766E] px-2.5 py-0.5 text-xs font-bold">
                        {occ.readinessPct}% Ready
                      </span>
                      <div className="text-[11px] text-slate-500 mt-1">
                        {selected ? '✓ Selected for comparison' : 'Click to compare'}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Career-Path Side-by-Side Comparison */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm">
        <h2 className="font-bold text-[#12203A] flex items-center gap-2 mb-4">
          <Layers className="h-4 w-4 text-[#2767B5]" /> Career-Path &amp; Occupation Skill Requirements Comparison
        </h2>
        <div className="grid md:grid-cols-3 gap-4">
          {comparedOccs.map((occ) => (
            <div key={occ.id} className="p-4 rounded-xl bg-[#F1F5F9] border border-slate-200 space-y-3">
              <div>
                <div className="font-bold text-[#12203A] text-sm">{occ.title}</div>
                <div className="text-[11px] text-slate-500">
                  SOC {occ.socCode} · Job Zone {occ.jobZone} · Readiness {occ.readinessPct}%
                </div>
              </div>
              <div>
                <div className="text-[11px] font-bold text-emerald-700 mb-1">
                  Your Matched Skills ({occ.matchedSkills.length})
                </div>
                <div className="flex flex-wrap gap-1">
                  {occ.matchedSkills.map((s) => (
                    <span
                      key={s.skillId}
                      className="inline-flex items-center gap-1 rounded bg-emerald-100 text-emerald-800 px-2 py-0.5 text-[11px]"
                    >
                      <CheckCircle2 className="h-2.5 w-2.5" /> {s.name}
                    </span>
                  ))}
                  {occ.matchedSkills.length === 0 && (
                    <span className="text-[11px] text-slate-400">None yet</span>
                  )}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-bold text-amber-800 mb-1">
                  Required to Develop ({occ.missingSkills.length})
                </div>
                <div className="flex flex-wrap gap-1">
                  {occ.missingSkills.map((s) => (
                    <span
                      key={s.skillId}
                      className="rounded bg-white border border-amber-200 text-amber-900 px-2 py-0.5 text-[11px]"
                    >
                      {s.name}
                    </span>
                  ))}
                </div>
              </div>
              <Link
                to="/student/skill-gap"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#2767B5] hover:underline pt-1"
              >
                Analyze Detailed Gap <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
          ))}
        </div>
      </div>
    </DashboardLayout>
  );
}
