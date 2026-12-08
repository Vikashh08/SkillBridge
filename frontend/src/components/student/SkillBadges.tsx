import { CheckCircle2, Clock, FileCheck, ShieldAlert, XCircle } from 'lucide-react';

export const PROFICIENCY_META: Record<
  string,
  { label: string; description: string; colorClass: string }
> = {
  beginner: {
    label: 'Beginner',
    description: 'Just learning the basics',
    colorClass: 'bg-slate-100 text-slate-700',
  },
  elementary: {
    label: 'Elementary',
    description: 'Can complete guided tasks',
    colorClass: 'bg-sky-50 text-sky-700',
  },
  intermediate: {
    label: 'Intermediate',
    description: 'Works independently',
    colorClass: 'bg-blue-50 text-blue-700',
  },
  advanced: {
    label: 'Advanced',
    description: 'Handles complex systems',
    colorClass: 'bg-indigo-50 text-indigo-700',
  },
  expert: {
    label: 'Expert',
    description: 'Deep mastery & mentoring',
    colorClass: 'bg-purple-50 text-purple-700',
  },
};

export function ProficiencyBadge({ level }: { level: string }) {
  const meta = PROFICIENCY_META[level] ?? PROFICIENCY_META.intermediate;
  return (
    <span
      title={meta.description}
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${meta.colorClass}`}
    >
      {meta.label}
    </span>
  );
}

export function VerificationTierBadge({ tier }: { tier: string }) {
  if (tier === 'assessed' || tier === 'verified') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 text-emerald-700 px-2.5 py-0.5 text-xs font-semibold">
        <CheckCircle2 className="h-3.5 w-3.5" /> Assessed
      </span>
    );
  }
  if (tier === 'endorsed') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 text-teal-700 px-2.5 py-0.5 text-xs font-semibold">
        <CheckCircle2 className="h-3.5 w-3.5" /> Endorsed
      </span>
    );
  }
  if (tier === 'pending_endorsement' || tier === 'under_review') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 text-amber-700 px-2.5 py-0.5 text-xs font-semibold">
        <Clock className="h-3.5 w-3.5" /> Under review
      </span>
    );
  }
  if (tier === 'rejected') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 text-rose-700 px-2.5 py-0.5 text-xs font-semibold">
        <XCircle className="h-3.5 w-3.5" /> Rejected
      </span>
    );
  }
  if (tier === 'evidence_attached' || tier === 'project_evidenced') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 text-sky-700 px-2.5 py-0.5 text-xs font-semibold">
        <FileCheck className="h-3.5 w-3.5" /> Evidence attached
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 text-slate-600 px-2.5 py-0.5 text-xs font-medium">
      <ShieldAlert className="h-3.5 w-3.5" /> Self-reported
    </span>
  );
}
