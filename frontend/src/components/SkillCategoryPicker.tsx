import React, { useMemo, useState } from 'react';
import { Check, Layers, Search, X } from 'lucide-react';
import type { OnetSkill } from '../types';

const PREFERRED_GROUP_ORDER = [
  'Programming Languages',
  'Frontend Development',
  'Backend & APIs',
  'Databases & Storage',
  'Core CS & Systems',
  'Cloud & DevOps',
  'Data Science & AI',
  'Cybersecurity',
  'Mobile Development',
  'Design & Creative',
  'Business & Management',
  'Core Engineering & IoT',
  'Soft & Professional Skills',
];

/** Maps a fallback raw category when skill_group is missing. */
export function resolveSkillGroup(skill: Pick<OnetSkill, 'category' | 'skill_group'>): string {
  if (skill.skill_group && skill.skill_group.trim()) return skill.skill_group;
  switch (skill.category) {
    case 'soft':
      return 'Soft & Professional Skills';
    case 'tool':
      return 'Cloud & DevOps';
    case 'domain':
      return 'Business & Management';
    default:
      return 'Core CS & Systems';
  }
}

/** Groups catalog skills into ordered category buckets. */
export function groupSkillsByCategory(
  skills: OnetSkill[],
): Array<{ group: string; skills: OnetSkill[] }> {
  const buckets = new Map<string, OnetSkill[]>();
  for (const sk of skills) {
    const grp = resolveSkillGroup(sk);
    const list = buckets.get(grp) ?? [];
    list.push(sk);
    buckets.set(grp, list);
  }
  return Array.from(buckets.entries())
    .sort(([a], [b]) => {
      const ia = PREFERRED_GROUP_ORDER.indexOf(a);
      const ib = PREFERRED_GROUP_ORDER.indexOf(b);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.localeCompare(b);
    })
    .map(([group, list]) => ({
      group,
      skills: [...list].sort((x, y) => x.name.localeCompare(y.name)),
    }));
}

/** Reusable `<optgroup>` list for native `<select>` skill pickers. */
export function GroupedSkillOptions({
  skills,
  showExternalId = false,
}: {
  skills: OnetSkill[];
  showExternalId?: boolean;
}) {
  const grouped = useMemo(() => groupSkillsByCategory(skills), [skills]);
  return (
    <>
      {grouped.map(({ group, skills: items }) => (
        <optgroup key={group} label={group}>
          {items.map((sk) => (
            <option key={sk.id} value={sk.id}>
              {showExternalId ? `${sk.name} (${sk.external_id})` : sk.name}
            </option>
          ))}
        </optgroup>
      ))}
    </>
  );
}

/**
 * Single-skill category-first picker used in the Add Skill drawer.
 * Lets users choose a domain/CS category (e.g., Programming Languages) and
 * immediately select skills under it (C++, Java, Python, etc.).
 */
export function SkillCategorySelector({
  taxonomy,
  selectedSkillId,
  onSelectSkillId,
  existingSkillIds = [],
}: {
  taxonomy: OnetSkill[];
  selectedSkillId: string;
  onSelectSkillId: (id: string) => void;
  existingSkillIds?: string[];
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGroup, setSelectedGroup] = useState<string>('All');

  const grouped = useMemo(() => groupSkillsByCategory(taxonomy), [taxonomy]);
  const existingSet = useMemo(() => new Set(existingSkillIds), [existingSkillIds]);

  const matchingSkills = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return taxonomy.filter((sk) => {
      const grp = resolveSkillGroup(sk);
      const groupMatch = selectedGroup === 'All' || grp === selectedGroup;
      const queryMatch =
        !q ||
        sk.name.toLowerCase().includes(q) ||
        grp.toLowerCase().includes(q) ||
        (sk.aliases ?? []).some((a) => a.toLowerCase().includes(q));
      return groupMatch && queryMatch;
    });
  }, [taxonomy, selectedGroup, searchQuery]);

  const visibleGroups = useMemo(() => groupSkillsByCategory(matchingSkills), [matchingSkills]);
  const activeSkill = useMemo(
    () => taxonomy.find((t) => t.id === selectedSkillId) ?? matchingSkills[0] ?? null,
    [taxonomy, selectedSkillId, matchingSkills],
  );

  return (
    <div className="space-y-3">
      <div>
        <label className="block text-xs font-semibold text-slate-700 mb-1">
          1. Choose Skill Category
        </label>
        <div className="relative">
          <Layers className="h-4 w-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
          <select
            value={selectedGroup}
            onChange={(e) => {
              const nextGroup = e.target.value;
              setSelectedGroup(nextGroup);
              const firstInGroup = taxonomy.find(
                (t) => nextGroup === 'All' || resolveSkillGroup(t) === nextGroup,
              );
              if (firstInGroup) onSelectSkillId(firstInGroup.id);
            }}
            className="w-full rounded-xl border border-slate-300 pl-9 pr-3 py-2 text-sm bg-white font-medium text-[#10243A]"
          >
            <option value="All">All Categories ({taxonomy.length} skills)</option>
            {grouped.map((g) => (
              <option key={g.group} value={g.group}>
                {g.group} ({g.skills.length})
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <label className="block text-xs font-semibold text-slate-700 mb-1">
          2. Search or Pick Skill *
        </label>
        <div className="relative mb-2">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
          <input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search C++, Java, React, Financial Modeling, AutoCAD..."
            className="w-full rounded-xl border border-slate-300 pl-9 pr-8 py-2 text-sm"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600"
              aria-label="Clear search"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 max-h-52 overflow-y-auto space-y-3">
          {visibleGroups.length === 0 ? (
            <div className="text-xs text-slate-500 text-center py-4">
              No skills match "{searchQuery}". Try switching category to All Categories.
            </div>
          ) : (
            visibleGroups.map(({ group, skills: items }) => (
              <div key={group}>
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5 px-0.5">
                  {group}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {items.map((sk) => {
                    const isSelected = sk.id === selectedSkillId;
                    const alreadyAdded = existingSet.has(sk.id);
                    return (
                      <button
                        key={sk.id}
                        type="button"
                        onClick={() => onSelectSkillId(sk.id)}
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium border transition-colors ${
                          isSelected
                            ? 'bg-[#10243A] text-white border-[#10243A] shadow-sm'
                            : alreadyAdded
                              ? 'bg-teal-50 text-[#0F766E] border-teal-200 hover:bg-teal-100'
                              : 'bg-white text-slate-700 border-slate-200 hover:border-[#176B87] hover:text-[#176B87]'
                        }`}
                      >
                        {isSelected && <Check className="h-3 w-3" />}
                        <span>{sk.name}</span>
                        {alreadyAdded && !isSelected && (
                          <span className="text-[10px] opacity-75">✓</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {activeSkill && (
        <div className="rounded-xl bg-[#F2F5F8] border border-slate-200 px-3 py-2 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold text-[#10243A]">{activeSkill.name}</span>
            <span className="rounded-full bg-white border border-slate-200 px-2 py-0.5 text-[10px] font-semibold text-[#176B87]">
              {resolveSkillGroup(activeSkill)}
            </span>
          </div>
          {activeSkill.description && (
            <p className="text-slate-600 mt-1 line-clamp-2">{activeSkill.description}</p>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Multi-select category-grouped skill chip picker for Projects, Academic Courses,
 * and Portfolio builders without truncating the catalog.
 */
export function SkillCategoryMultiPicker({
  taxonomy,
  selectedIds,
  onToggle,
  label = 'Skills',
}: {
  taxonomy: OnetSkill[];
  selectedIds: string[];
  onToggle: (id: string) => void;
  label?: string;
}) {
  const [selectedGroup, setSelectedGroup] = useState<string>('All');
  const [queryText, setQueryText] = useState('');

  const grouped = useMemo(() => groupSkillsByCategory(taxonomy), [taxonomy]);
  const selectedSkills = useMemo(
    () => taxonomy.filter((t) => selectedIds.includes(t.id)),
    [taxonomy, selectedIds],
  );

  const visibleSkills = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    return taxonomy.filter((sk) => {
      const grp = resolveSkillGroup(sk);
      const grpOk = selectedGroup === 'All' || grp === selectedGroup;
      const qOk =
        !q ||
        sk.name.toLowerCase().includes(q) ||
        grp.toLowerCase().includes(q) ||
        (sk.aliases ?? []).some((a) => a.toLowerCase().includes(q));
      return grpOk && qOk;
    });
  }, [taxonomy, selectedGroup, queryText]);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label className="block text-xs font-semibold text-slate-700">{label}</label>
        {selectedIds.length > 0 && (
          <span className="text-[11px] font-semibold text-[#176B87]">
            {selectedIds.length} selected
          </span>
        )}
      </div>

      {selectedSkills.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {selectedSkills.map((sk) => (
            <button
              key={sk.id}
              type="button"
              onClick={() => onToggle(sk.id)}
              className="inline-flex items-center gap-1 rounded-full bg-[#10243A] text-white px-2.5 py-0.5 text-[11px] font-medium"
            >
              {sk.name}
              <X className="h-3 w-3 opacity-80" />
            </button>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <select
          value={selectedGroup}
          onChange={(e) => setSelectedGroup(e.target.value)}
          className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white text-slate-700"
        >
          <option value="All">All Categories ({taxonomy.length})</option>
          {grouped.map((g) => (
            <option key={g.group} value={g.group}>
              {g.group} ({g.skills.length})
            </option>
          ))}
        </select>
        <input
          value={queryText}
          onChange={(e) => setQueryText(e.target.value)}
          placeholder="Filter e.g. C++, Java, React..."
          className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
        />
      </div>

      <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50/60 p-2">
        {visibleSkills.length === 0 ? (
          <span className="text-[11px] text-slate-500 px-1 py-1">No matching skills.</span>
        ) : (
          visibleSkills.map((sk) => {
            const active = selectedIds.includes(sk.id);
            return (
              <button
                key={sk.id}
                type="button"
                onClick={() => onToggle(sk.id)}
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium border transition-colors ${
                  active
                    ? 'bg-[#176B87] text-white border-[#176B87]'
                    : 'bg-white text-slate-700 border-slate-200 hover:border-[#176B87]'
                }`}
              >
                {sk.name}
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
