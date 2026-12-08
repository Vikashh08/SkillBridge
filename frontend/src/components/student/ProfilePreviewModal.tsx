import { ExternalLink, Eye, Globe, Lock, MapPin, X } from 'lucide-react';

export interface RecruiterPreviewData {
  visibilityMode: string;
  preview: {
    fullName: string;
    headline?: string;
    avatarUrl?: string;
    location?: string;
    email?: string;
    phone?: string;
    education?: string;
    institutionName?: string;
    department?: string;
    graduationYear?: number;
    cgpa?: number | null;
    linkedinUrl?: string | null;
    githubUrl?: string | null;
    portfolioUrl?: string | null;
    careerGoals?: string;
    skills: Array<{ name: string; external_id: string; proficiency: string; evidence_status: string }>;
    projects: Array<{ title: string; category: string; description: string; verification_status: string }>;
    certifications: Array<{ title: string; issuing_organization: string; verification_status: string }>;
    achievements: Array<{ title: string; category: string; endorsement_status: string }>;
  };
}

export function ProfilePreviewModal({
  data,
  onClose,
}: {
  data: RecruiterPreviewData | null;
  onClose: () => void;
}) {
  if (!data) return null;
  const p = data.preview;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 no-print"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl max-w-3xl w-full max-h-[88vh] overflow-y-auto shadow-2xl border border-slate-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 bg-[#12203A] text-white px-6 py-4 flex items-center justify-between z-10">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Eye className="h-4 w-4 text-[#1AA097]" />
            Recruiter View Preview ({data.visibilityMode.replace('_', ' ')})
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-1 hover:bg-white/10">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center gap-4 pb-5 border-b border-slate-200">
            <div className="h-16 w-16 rounded-2xl bg-gradient-to-br from-[#2767B5] to-[#1AA097] text-white flex items-center justify-center text-xl font-bold overflow-hidden shrink-0">
              {p.avatarUrl ? (
                <img src={p.avatarUrl} alt={p.fullName} className="h-full w-full object-cover" />
              ) : (
                p.fullName?.slice(0, 2).toUpperCase() || 'ST'
              )}
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-xl font-bold text-[#12203A]">{p.fullName}</h2>
              {p.headline && <p className="text-sm text-slate-600">{p.headline}</p>}
              <div className="flex flex-wrap gap-3 text-xs text-slate-500 mt-1.5">
                {p.location && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5" /> {p.location}
                  </span>
                )}
                {p.institutionName && (
                  <span>
                    {p.institutionName} · {p.education} {p.graduationYear ? `(${p.graduationYear})` : ''}
                  </span>
                )}
                {p.cgpa !== null && p.cgpa !== undefined && <span>CGPA: {p.cgpa}</span>}
              </div>
              <div className="flex flex-wrap gap-3 text-xs mt-2">
                <span className="inline-flex items-center gap-1 text-slate-600">
                  {p.email?.includes('Hidden') ? <Lock className="h-3 w-3" /> : <Globe className="h-3 w-3" />}
                  {p.email}
                </span>
                {p.linkedinUrl && (
                  <a href={p.linkedinUrl} target="_blank" rel="noreferrer" className="text-[#2767B5] inline-flex items-center gap-1 hover:underline">
                    LinkedIn <ExternalLink className="h-3 w-3" />
                  </a>
                )}
                {p.githubUrl && (
                  <a href={p.githubUrl} target="_blank" rel="noreferrer" className="text-[#2767B5] inline-flex items-center gap-1 hover:underline">
                    GitHub <ExternalLink className="h-3 w-3" />
                  </a>
                )}
                {p.portfolioUrl && (
                  <a href={p.portfolioUrl} target="_blank" rel="noreferrer" className="text-[#1AA097] inline-flex items-center gap-1 hover:underline">
                    Portfolio <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            </div>
          </div>

          {p.careerGoals && (
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">Career Objective</h3>
              <p className="text-sm text-slate-700">{p.careerGoals}</p>
            </div>
          )}

          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
              Confirmed O*NET Skills ({p.skills.length})
            </h3>
            <div className="flex flex-wrap gap-2">
              {p.skills.map((s) => (
                <span
                  key={s.external_id + s.name}
                  className="rounded-lg bg-[#F1F5F9] border border-slate-200 px-2.5 py-1 text-xs font-medium text-[#12203A]"
                >
                  {s.name} · <span className="text-[#2767B5] capitalize">{s.proficiency}</span>
                  {s.evidence_status !== 'self_reported' && (
                    <span className="ml-1 text-[#1AA097]">✓</span>
                  )}
                </span>
              ))}
            </div>
          </div>

          {p.projects.length > 0 && (
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                Public Portfolio Projects ({p.projects.length})
              </h3>
              <div className="grid sm:grid-cols-2 gap-3">
                {p.projects.map((pr, idx) => (
                  <div key={idx} className="p-3 rounded-xl bg-[#F1F5F9] border border-slate-200">
                    <div className="font-semibold text-sm text-[#12203A]">{pr.title}</div>
                    <div className="text-[11px] text-[#2767B5]">{pr.category}</div>
                    <p className="text-xs text-slate-600 mt-1 line-clamp-2">{pr.description}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
