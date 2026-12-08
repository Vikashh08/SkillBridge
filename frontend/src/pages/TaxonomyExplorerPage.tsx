import { useEffect, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { apiRequest } from '../api/client';
import { DashboardLayout } from '../components/DashboardLayout';
import {
  groupSkillsByCategory,
  resolveSkillGroup,
} from '../components/SkillCategoryPicker';
import type { OnetOccupation, OnetSkill } from '../types';

export function TaxonomyExplorerPage() {
  const [queryText, setQueryText] = useState('');
  const [category, setCategory] = useState('');
  const [skillGroup, setSkillGroup] = useState('');
  const [skills, setSkills] = useState<OnetSkill[]>([]);
  const [skillGroups, setSkillGroups] = useState<Array<{ skill_group: string; skill_count: number }>>([]);
  const [occupations, setOccupations] = useState<OnetOccupation[]>([]);

  useEffect(() => {
    const params = new URLSearchParams();
    if (queryText) params.set('q', queryText);
    if (category) params.set('category', category);
    if (skillGroup) params.set('skillGroup', skillGroup);

    apiRequest<{
      skills: OnetSkill[];
      skillGroups?: Array<{ skill_group: string; skill_count: number }>;
    }>(`/api/onet/skills?${params.toString()}`)
      .then((d) => {
        setSkills(d.skills);
        if (d.skillGroups) setSkillGroups(d.skillGroups);
      })
      .catch(() => setSkills([]));

    apiRequest<{ occupations: OnetOccupation[] }>(
      `/api/onet/occupations?q=${encodeURIComponent(queryText)}`,
    )
      .then((d) => setOccupations(d.occupations))
      .catch(() => setOccupations([]));
  }, [queryText, category, skillGroup]);

  const groupedSkills = useMemo(() => groupSkillsByCategory(skills), [skills]);

  return (
    <DashboardLayout
      title="O*NET Skill Taxonomy Explorer"
      subtitle="Standardized O*NET 29.1 occupations, element identifiers, and normalized skill aliases"
    >
      <div className="bg-white rounded-xl p-5 border border-slate-200 shadow-sm mb-6 flex flex-wrap gap-3">
        <div className="flex-1 min-w-[240px] relative">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-3" />
          <input
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder="Search O*NET skills, SOC codes, or aliases (e.g., REST API, SQL, 15-1252)..."
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-sm"
          />
        </div>
        <select
          value={skillGroup}
          onChange={(e) => setSkillGroup(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
        >
          <option value="">All Skill Categories</option>
          {skillGroups.map((g) => (
            <option key={g.skill_group} value={g.skill_group}>
              {g.skill_group} ({g.skill_count})
            </option>
          ))}
        </select>
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
        >
          <option value="">All Types</option>
          <option value="technical">Technical</option>
          <option value="soft">Soft Skills</option>
          <option value="domain">Domain Knowledge</option>
          <option value="tool">Tools &amp; Computing</option>
        </select>
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-5">
          <h2 className="text-base font-bold text-[#12203A]">
            Standardized Skill Catalog ({skills.length})
          </h2>
          {groupedSkills.map(({ group, skills: items }) => (
            <div key={group} className="space-y-2.5">
              <div className="flex items-center justify-between border-b border-slate-200 pb-1">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#176B87]">
                  {group}
                </h3>
                <span className="text-xs text-slate-500">{items.length} skills</span>
              </div>
              {items.map((sk) => (
                <div key={sk.id} className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-semibold text-[#12203A]">{sk.name}</div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {sk.taxonomy_source} {sk.taxonomy_version} · {resolveSkillGroup(sk)} · ID {sk.external_id}
                      </div>
                    </div>
                    <span className="rounded-full bg-[#F1F5F9] px-2.5 py-0.5 text-xs font-medium text-[#2767B5] capitalize">
                      {sk.category}
                    </span>
                  </div>
                  <p className="text-sm text-slate-600 mt-2">{sk.description}</p>
                  {sk.aliases.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {sk.aliases.map((a) => (
                        <span
                          key={a}
                          className="rounded bg-slate-100 px-2 py-0.5 text-[11px] text-slate-700"
                        >
                          {a}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          ))}
        </div>

        <div className="lg:col-span-5 space-y-3">
          <h2 className="text-base font-bold text-[#12203A]">
            O*NET Occupations ({occupations.length})
          </h2>
          {occupations.map((occ) => (
            <div key={occ.id} className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm">
              <div className="text-xs font-semibold text-[#1AA097]">{occ.soc_code}</div>
              <div className="font-semibold text-[#12203A] mt-0.5">{occ.title}</div>
              <p className="text-xs text-slate-600 mt-1.5">{occ.description}</p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {occ.skills.slice(0, 6).map((s) => (
                  <span
                    key={s.skillId}
                    className="rounded-full bg-[#2767B5]/10 text-[#2767B5] px-2.5 py-0.5 text-[11px] font-medium"
                  >
                    {s.name} ({s.importance})
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </DashboardLayout>
  );
}
