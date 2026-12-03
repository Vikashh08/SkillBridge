import { Clock, ShieldAlert, ShieldCheck, UserCheck } from 'lucide-react';

export const PROFICIENCY_META: Record<
  string,
  { label: string; levelNum: number; description: string; colorClass: string }
> = {
  beginner: {
    label: 'Beginner',
    levelNum: 1,
    description: 'Just learning the basics',
    colorClass: 'bg-slate-100 text-slate-700 border-slate-200',
  },
  elementary: {
    label: 'Elementary',
    levelNum: 2,
    description: 'Can complete simple guided tasks',
    colorClass: 'bg-sky-50 text-sky-700 border-sky-200',
  },
  intermediate: {
    label: 'Intermediate',
    levelNum: 3,
    description: 'Works independently on common tasks',
    colorClass: 'bg-[#2767B5]/10 text-[#2767B5] border-[#2767B5]/20',
  },
  advanced: {
    label: 'Advanced',
    levelNum: 4,
    description: 'Builds complex solutions confidently',
    colorClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  },
  expert: {
    label: 'Expert',
    levelNum: 5,
    description: 'Deep mastery and mentors others',
    colorClass: 'bg-purple-50 text-purple-700 border-purple-200',
  },
};

export function ProficiencyBadge({ level }: { level: string }) {
  const meta = PROFICIENCY_META[level] ?? PROFICIENCY_META.intermediate;
  return (
    <span
      title={meta.description}
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${meta.colorClass}`}
    >
      <span>{meta.label}</span>
      <span className="inline-flex gap-0.5" aria-hidden="true">
        {[1, 2, 3, 4, 5].map((dot) => (
          <span
            key={dot}
            className={`h-1.5 w-1.5 rounded-full ${
              dot <= meta.levelNum ? 'bg-current' : 'bg-current opacity-20'
            }`}
          />
        ))}
      </span>
    </span>
  );
}

export function VerificationTierBadge({ tier }: { tier: string }) {
  if (tier === 'assessed' || tier === 'verified') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-0.5 text-xs font-semibold">
        <ShieldCheck className="h-3.5 w-3.5" /> Verified
      </span>
    );
  }
  if (tier === 'endorsed') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 text-[#0F766E] border border-teal-200 px-2.5 py-0.5 text-xs font-semibold">
        <UserCheck className="h-3.5 w-3.5" /> Faculty Endorsed
      </span>
    );
  }
  if (tier === 'pending_endorsement') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 text-amber-700 border border-amber-200 px-2.5 py-0.5 text-xs font-semibold">
        <Clock className="h-3.5 w-3.5" /> Pending Endorsement
      </span>
    );
  }
  if (tier === 'evidence_attached' || tier === 'project_evidenced') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 text-[#2767B5] border border-blue-200 px-2.5 py-0.5 text-xs font-semibold">
        <ShieldCheck className="h-3.5 w-3.5" /> Has Proof
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 text-slate-600 border border-slate-200 px-2.5 py-0.5 text-xs font-medium">
      <ShieldAlert className="h-3.5 w-3.5" /> Self-Reported
    </span>
  );
}
