import { ShieldAlert, ShieldCheck, Sparkles, UserCheck } from 'lucide-react';

export const PROFICIENCY_META: Record<
  string,
  { label: string; description: string; colorClass: string }
> = {
  beginner: {
    label: 'Beginner',
    description: 'Basic understanding',
    colorClass: 'bg-slate-100 text-slate-700 border-slate-200',
  },
  elementary: {
    label: 'Elementary',
    description: 'Can perform simple tasks',
    colorClass: 'bg-sky-50 text-sky-700 border-sky-200',
  },
  intermediate: {
    label: 'Intermediate',
    description: 'Can independently complete common tasks',
    colorClass: 'bg-[#2767B5]/10 text-[#2767B5] border-[#2767B5]/20',
  },
  advanced: {
    label: 'Advanced',
    description: 'Can handle complex tasks',
    colorClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  },
  expert: {
    label: 'Expert',
    description: 'Deep knowledge and ability to guide others',
    colorClass: 'bg-purple-50 text-purple-700 border-purple-200',
  },
};

export function ProficiencyBadge({ level }: { level: string }) {
  const meta = PROFICIENCY_META[level] ?? PROFICIENCY_META.intermediate;
  return (
    <span
      title={`Student-reported proficiency: ${meta.description}`}
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${meta.colorClass}`}
    >
      {meta.label} (Reported)
    </span>
  );
}

export function VerificationTierBadge({ tier }: { tier: string }) {
  if (tier === 'assessed' || tier === 'verified') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-semibold">
        <ShieldCheck className="h-3 w-3" /> Assessed &amp; Verified
      </span>
    );
  }
  if (tier === 'endorsed') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-[#1AA097]/15 text-[#0F766E] border border-[#1AA097]/30 px-2.5 py-0.5 text-[11px] font-semibold">
        <UserCheck className="h-3 w-3" /> Faculty Endorsed
      </span>
    );
  }
  if (tier === 'pending_endorsement') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 text-amber-800 border border-amber-200 px-2.5 py-0.5 text-[11px] font-semibold">
        <Sparkles className="h-3 w-3" /> Pending Endorsement
      </span>
    );
  }
  if (tier === 'evidence_attached' || tier === 'project_evidenced') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 text-[#2767B5] border border-blue-200 px-2.5 py-0.5 text-[11px] font-semibold">
        <ShieldCheck className="h-3 w-3" /> Evidence Attached
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 text-slate-600 border border-slate-200 px-2.5 py-0.5 text-[11px] font-semibold">
      <ShieldAlert className="h-3 w-3" /> Not Verified (Self-reported)
    </span>
  );
}
