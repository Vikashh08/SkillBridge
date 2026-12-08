import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Award,
  BadgeCheck,
  Briefcase,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Edit3,
  ExternalLink,
  Eye,
  FolderGit2,
  Github,
  Globe,
  GraduationCap,
  History,
  Linkedin,
  Lock,
  Mail,
  MapPin,
  Phone,
  Printer,
  ShieldCheck,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import { apiRequest } from '../../api/client';
import { DashboardLayout } from '../../components/DashboardLayout';
import { SlideDrawer } from '../../components/student/SlideDrawer';
import {
  ProfilePreviewModal,
  type RecruiterPreviewData,
} from '../../components/student/ProfilePreviewModal';

type PortfolioVisibility = 'private' | 'applied_recruiters' | 'recruiters';
type ProfileTab = 'overview' | 'checklist' | 'privacy';

interface VisibilitySettings {
  showEmail: boolean;
  showPhone: boolean;
  showCgpa: boolean;
  showBacklogs: boolean;
  showLinkedin: boolean;
  showGithub: boolean;
  showPortfolio: boolean;
  showDocuments: boolean;
}

interface ProfileData {
  full_name: string;
  email: string;
  phone: string;
  location: string;
  avatar_url: string;
  institution_name: string;
  linkedin_url: string;
  github_url: string;
  portfolio_url: string;
  education: string;
  department: string;
  program: string;
  graduation_year: number;
  current_semester: number;
  cgpa: number | '';
  interests: string[];
  career_goals: string;
  headline: string;
  portfolio_visibility: PortfolioVisibility;
  visibility_settings?: Partial<VisibilitySettings>;
  updated_at?: string;
}

interface ChecklistItem {
  key: string;
  label: string;
  completed: boolean;
  href: string;
}

interface HistoryEntry {
  id: string;
  changed_fields: string[];
  summary: string;
  created_at: string;
}

interface SkillPreview {
  id: string;
  skill_name: string;
  skill_group?: string;
  proficiency: string;
  evidence_status: string;
}

interface ProjectPreview {
  id: string;
  title: string;
  category: string;
  description: string;
  github_url?: string;
  live_url?: string;
  verification_status?: string;
}

interface CertPreview {
  id: string;
  title: string;
  issuing_organization: string;
  issue_date?: string | null;
  credential_url?: string | null;
  verification_status?: string;
}

interface AchPreview {
  id: string;
  title: string;
  category: string;
  organizer?: string | null;
}

interface EducationRecordPreview {
  id: string;
  institution_name: string;
  degree: string;
  branch?: string | null;
  graduation_year?: number | null;
  current_semester?: number | null;
  cgpa?: number | null;
  verification_status?: string;
}

interface CareerPrefPreview {
  target_roles: string[];
  preferred_industries: string[];
  preferred_locations: string[];
  work_preference: string;
}

const DEFAULT_VISIBILITY: VisibilitySettings = {
  showEmail: false,
  showPhone: false,
  showCgpa: true,
  showBacklogs: false,
  showLinkedin: true,
  showGithub: true,
  showPortfolio: true,
  showDocuments: true,
};

const VISIBILITY_MODES: Array<{
  id: PortfolioVisibility;
  label: string;
  desc: string;
}> = [
  {
    id: 'private',
    label: 'Private (Only Me)',
    desc: 'Profile hidden from external recruiters while you build and verify skills.',
  },
  {
    id: 'applied_recruiters',
    label: 'Applied Recruiters',
    desc: 'Visible only to companies where you submit an application.',
  },
  {
    id: 'recruiters',
    label: 'All Verified Recruiters',
    desc: 'Discoverable by verified industry partners searching for your skill stack.',
  },
];

function normalizeOptionalUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export function StudentProfilePage() {
  const [form, setForm] = useState<ProfileData>({
    full_name: '',
    email: '',
    phone: '',
    location: '',
    avatar_url: '',
    institution_name: '',
    linkedin_url: '',
    github_url: '',
    portfolio_url: '',
    education: '',
    department: '',
    program: '',
    graduation_year: 2027,
    current_semester: 6,
    cgpa: '',
    interests: [],
    career_goals: '',
    headline: '',
    portfolio_visibility: 'applied_recruiters',
  });
  const [visibilitySettings, setVisibilitySettings] =
    useState<VisibilitySettings>(DEFAULT_VISIBILITY);
  const [completionPct, setCompletionPct] = useState(0);
  const [checklist, setChecklist] = useState<ChecklistItem[]>([]);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [skills, setSkills] = useState<SkillPreview[]>([]);
  const [projects, setProjects] = useState<ProjectPreview[]>([]);
  const [certs, setCerts] = useState<CertPreview[]>([]);
  const [achievements, setAchievements] = useState<AchPreview[]>([]);
  const [educationRecords, setEducationRecords] = useState<EducationRecordPreview[]>([]);
  const [careerPrefs, setCareerPrefs] = useState<CareerPrefPreview | null>(null);

  const [interestsInput, setInterestsInput] = useState('');
  const [activeTab, setActiveTab] = useState<ProfileTab>('overview');
  const [editDrawerOpen, setEditDrawerOpen] = useState(false);
  const [previewData, setPreviewData] = useState<RecruiterPreviewData | null>(null);
  const [bannerMsg, setBannerMsg] = useState<{ text: string; tone: 'ok' | 'warn' } | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [copiedSummary, setCopiedSummary] = useState(false);

  const applyBundle = useCallback(
    (bundle: {
      profile?: ProfileData;
      profileCompletionPct?: number;
      completionChecklist?: ChecklistItem[];
      history?: HistoryEntry[];
    }) => {
      if (bundle.profile) {
        const p = bundle.profile;
        setForm({
          ...p,
          phone: p.phone ?? '',
          location: p.location ?? '',
          avatar_url: p.avatar_url ?? '',
          institution_name: p.institution_name ?? '',
          linkedin_url: p.linkedin_url ?? '',
          github_url: p.github_url ?? '',
          portfolio_url: p.portfolio_url ?? '',
          education: p.education ?? '',
          department: p.department ?? '',
          program: p.program ?? '',
          graduation_year: p.graduation_year ?? 2027,
          current_semester: p.current_semester ?? 6,
          cgpa: p.cgpa ?? '',
          interests: p.interests ?? [],
          career_goals: p.career_goals ?? '',
          headline: p.headline ?? '',
          portfolio_visibility: p.portfolio_visibility ?? 'applied_recruiters',
        });
        setVisibilitySettings({
          ...DEFAULT_VISIBILITY,
          ...(p.visibility_settings ?? {}),
        });
        setInterestsInput((p.interests ?? []).join(', '));
      }
      if (typeof bundle.profileCompletionPct === 'number') {
        setCompletionPct(bundle.profileCompletionPct);
      }
      if (bundle.completionChecklist) setChecklist(bundle.completionChecklist);
      if (bundle.history) setHistory(bundle.history);
    },
    [],
  );

  const loadAll = useCallback(async () => {
    const [pRes, skRes, prRes, certRes, achRes, eduRes, prefRes] = await Promise.all([
      apiRequest<{
        profile: ProfileData;
        profileCompletionPct: number;
        completionChecklist?: ChecklistItem[];
        history?: HistoryEntry[];
      }>('/api/students/me'),
      apiRequest<{ skills: SkillPreview[] }>('/api/students/me/skills'),
      apiRequest<{ projects: ProjectPreview[] }>('/api/students/me/projects'),
      apiRequest<{ certifications: CertPreview[] }>('/api/students/me/certifications'),
      apiRequest<{ achievements: AchPreview[] }>('/api/students/me/achievements'),
      apiRequest<{ educationRecords: EducationRecordPreview[] }>('/api/students/me/education').catch(
        () => ({ educationRecords: [] }),
      ),
      apiRequest<{ preferences: CareerPrefPreview }>('/api/students/me/career-preferences').catch(
        () => ({ preferences: null }),
      ),
    ]);

    applyBundle(pRes);
    setSkills(skRes.skills);
    setProjects(prRes.projects);
    setCerts(certRes.certifications);
    setAchievements(achRes.achievements);
    setEducationRecords(eduRes.educationRecords);
    setCareerPrefs(prefRes.preferences);
  }, [applyBundle]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handlePhotoFile = (file: File | null) => {
    if (!file) return;
    if (file.size > 100000) {
      setBannerMsg({
        text: 'Profile photo must be under 100 KB. Please choose a smaller image.',
        tone: 'warn',
      });
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result === 'string') {
        const nextUrl = reader.result;
        setForm((prev) => ({ ...prev, avatar_url: nextUrl }));
        try {
          const updated = await apiRequest<{
            profile: ProfileData;
            profileCompletionPct: number;
            completionChecklist?: ChecklistItem[];
            history?: HistoryEntry[];
          }>('/api/students/me/profile', {
            method: 'PUT',
            body: JSON.stringify({ avatarUrl: nextUrl }),
          });
          applyBundle(updated);
          setBannerMsg({ text: 'Profile photo updated.', tone: 'ok' });
        } catch (err) {
          setBannerMsg({
            text: err instanceof Error ? err.message : 'Unable to save photo.',
            tone: 'warn',
          });
        }
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    try {
      const res = await apiRequest<{
        profile: ProfileData;
        profileCompletionPct: number;
        completionChecklist?: ChecklistItem[];
        history?: HistoryEntry[];
      }>('/api/students/me/profile', {
        method: 'PUT',
        body: JSON.stringify({
          fullName: form.full_name,
          phone: form.phone,
          location: form.location,
          avatarUrl: form.avatar_url,
          institutionName: form.institution_name,
          linkedinUrl: normalizeOptionalUrl(form.linkedin_url),
          githubUrl: normalizeOptionalUrl(form.github_url),
          portfolioUrl: normalizeOptionalUrl(form.portfolio_url),
          education: form.education,
          department: form.department,
          program: form.program,
          graduationYear: Number(form.graduation_year),
          currentSemester: form.current_semester ? Number(form.current_semester) : null,
          cgpa: form.cgpa !== '' ? Number(form.cgpa) : null,
          interests: interestsInput
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          careerGoals: form.career_goals,
          headline: form.headline,
        }),
      });
      applyBundle(res);
      setEditDrawerOpen(false);
      setBannerMsg({ text: 'Profile updated and change history logged.', tone: 'ok' });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not update profile.');
    }
  };

  const handleVisibilityUpdate = async (
    patch: Partial<{
      portfolioVisibility: PortfolioVisibility;
      visibilitySettings: Partial<VisibilitySettings>;
    }>,
  ) => {
    const nextSettings = patch.visibilitySettings
      ? { ...visibilitySettings, ...patch.visibilitySettings }
      : visibilitySettings;
    if (patch.visibilitySettings) setVisibilitySettings(nextSettings);
    if (patch.portfolioVisibility) {
      setForm((prev) => ({ ...prev, portfolio_visibility: patch.portfolioVisibility! }));
    }

    const res = await apiRequest<{
      profile: ProfileData;
      profileCompletionPct: number;
      completionChecklist?: ChecklistItem[];
      history?: HistoryEntry[];
    }>('/api/students/me/profile', {
      method: 'PUT',
      body: JSON.stringify({
        portfolioVisibility: patch.portfolioVisibility,
        visibilitySettings: patch.visibilitySettings ? nextSettings : undefined,
      }),
    });
    applyBundle(res);
    setBannerMsg({ text: 'Privacy & recruiter visibility preferences saved.', tone: 'ok' });
  };

  const openRecruiterPreview = async () => {
    const res = await apiRequest<RecruiterPreviewData>('/api/students/me/profile-preview');
    setPreviewData(res);
  };

  const handleCopySummary = async () => {
    const topSkills = skills
      .slice(0, 8)
      .map((s) => s.skill_name)
      .join(', ');
    const summaryText = [
      `${form.full_name} — ${form.headline || form.education || 'Student'}`,
      `${form.institution_name}${form.graduation_year ? ` (Class of ${form.graduation_year})` : ''}${form.location ? ` · ${form.location}` : ''}`,
      form.career_goals ? `About: ${form.career_goals}` : '',
      topSkills ? `Skills: ${topSkills}` : '',
      form.github_url ? `GitHub: ${form.github_url}` : '',
      form.linkedin_url ? `LinkedIn: ${form.linkedin_url}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    try {
      await navigator.clipboard.writeText(summaryText);
      setCopiedSummary(true);
      window.setTimeout(() => setCopiedSummary(false), 2000);
    } catch {
      setBannerMsg({ text: 'Clipboard access blocked by browser.', tone: 'warn' });
    }
  };

  const verifiedSkillCount = useMemo(
    () => skills.filter((s) => s.evidence_status === 'verified').length,
    [skills],
  );
  const sortedSkills = useMemo(() => {
    const rank: Record<string, number> = { verified: 0, project_evidenced: 1, self_reported: 2 };
    return [...skills].sort(
      (a, b) => (rank[a.evidence_status] ?? 3) - (rank[b.evidence_status] ?? 3),
    );
  }, [skills]);
  const groupedSkills = useMemo(() => {
    const map = new Map<string, SkillPreview[]>();
    for (const sk of sortedSkills) {
      const grp = sk.skill_group?.trim() || 'Technical & Core';
      const list = map.get(grp) ?? [];
      list.push(sk);
      map.set(grp, list);
    }
    return Array.from(map.entries());
  }, [sortedSkills]);

  const completedChecklistCount = checklist.filter((c) => c.completed).length;

  return (
    <DashboardLayout
      title="My Profile"
      subtitle="Your structured academic & career identity—manage visibility, track readiness milestones, and preview what recruiters see."
      actions={
        <div className="flex flex-wrap items-center gap-2 no-print">
          <button
            type="button"
            onClick={() => void handleCopySummary()}
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-semibold text-[#10243A]"
          >
            {copiedSummary ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600" /> Copied
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5 text-slate-500" /> Copy Bio
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => void openRecruiterPreview()}
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-semibold text-[#10243A]"
          >
            <Eye className="h-3.5 w-3.5" style={{ color: 'var(--sb-primary)' }} /> Recruiter View
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-semibold text-[#10243A]"
          >
            <Printer className="h-3.5 w-3.5" /> PDF
          </button>
          <button
            type="button"
            onClick={() => {
              setFormError(null);
              setEditDrawerOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold text-white shadow-xs"
            style={{ backgroundColor: 'var(--sb-primary)' }}
          >
            <Edit3 className="h-3.5 w-3.5" /> Edit Profile
          </button>
        </div>
      }
    >
      <ProfilePreviewModal data={previewData} onClose={() => setPreviewData(null)} />

      {bannerMsg && (
        <div
          className={`mb-5 rounded-2xl px-4 py-3 text-sm font-medium border flex items-center gap-2 no-print ${
            bannerMsg.tone === 'warn'
              ? 'bg-amber-50 border-amber-200 text-amber-800'
              : 'bg-teal-50 border-teal-200 text-[#0F766E]'
          }`}
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {bannerMsg.text}
        </div>
      )}

      {/* Compact Top Control Bar (hidden on print) */}
      <div className="bg-white rounded-2xl border border-slate-200/90 px-4 py-3 shadow-xs mb-6 flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: 'overview' as const, label: 'CV / Resume View', icon: <UserCheck className="h-3.5 w-3.5" /> },
            {
              id: 'checklist' as const,
              label: `Readiness (${completionPct}% · ${completedChecklistCount}/${checklist.length || 9})`,
              icon: <CheckCircle2 className="h-3.5 w-3.5" />,
            },
            {
              id: 'privacy' as const,
              label: `Privacy & History (${history.length})`,
              icon: <ShieldCheck className="h-3.5 w-3.5" />,
            },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                activeTab === t.id
                  ? 'bg-[#10243A] text-white shadow-xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200/70'
              }`}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 border border-teal-200 px-2.5 py-1 font-semibold text-[#0F766E]">
            <Sparkles className="h-3 w-3" /> {skills.length} Skills ({verifiedSkillCount} Verified)
          </span>
          <button
            type="button"
            onClick={() => setActiveTab('privacy')}
            className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 hover:bg-slate-200/70 px-3 py-1 font-semibold text-[#10243A]"
          >
            {form.portfolio_visibility === 'private' ? (
              <Lock className="h-3 w-3 text-slate-500" />
            ) : (
              <Globe className="h-3 w-3 text-[#176B87]" />
            )}
            {VISIBILITY_MODES.find((m) => m.id === form.portfolio_visibility)?.label ??
              'Applied Recruiters'}
          </button>
        </div>
      </div>

      {/* Tab 1: Executive CV / Resume Sheet */}
      {activeTab === 'overview' && (
        <div className="max-w-4xl mx-auto bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-10 print:shadow-none print:border-0 print:p-0">
          {/* CV Header */}
          <header className="border-b-2 border-[#10243A] pb-5 mb-6 flex flex-col sm:flex-row sm:items-start justify-between gap-5">
            <div className="flex items-start gap-4 min-w-0">
              <div className="relative h-16 w-16 rounded-xl border border-slate-200 bg-[#10243A] text-white flex items-center justify-center text-lg font-bold overflow-hidden shrink-0">
                {form.avatar_url ? (
                  <img src={form.avatar_url} alt={form.full_name} className="h-full w-full object-cover" />
                ) : (
                  form.full_name?.slice(0, 2).toUpperCase() || 'SB'
                )}
                <label
                  title="Upload photo (<100KB)"
                  className="absolute inset-0 bg-black/45 opacity-0 hover:opacity-100 flex items-center justify-center cursor-pointer transition-opacity no-print"
                >
                  <Camera className="h-4 w-4 text-white" />
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handlePhotoFile(e.target.files?.[0] ?? null)}
                  />
                </label>
              </div>

              <div className="min-w-0 space-y-1">
                <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-[#10243A] tracking-tight">
                  {form.full_name || 'Student Name'}
                </h2>

                {form.headline ? (
                  <p className="text-sm font-semibold text-[#176B87]">{form.headline}</p>
                ) : (
                  <button
                    type="button"
                    onClick={() => setEditDrawerOpen(true)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#176B87] hover:underline no-print"
                  >
                    <Edit3 className="h-3 w-3" /> Add resume headline
                  </button>
                )}

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 pt-1">
                  {form.email && (
                    <span className="inline-flex items-center gap-1">
                      <Mail className="h-3.5 w-3.5 text-slate-400" /> {form.email}
                    </span>
                  )}
                  {form.phone && (
                    <span className="inline-flex items-center gap-1">
                      <Phone className="h-3.5 w-3.5 text-slate-400" /> {form.phone}
                    </span>
                  )}
                  {form.location && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5 text-slate-400" /> {form.location}
                    </span>
                  )}
                  {form.linkedin_url && (
                    <a
                      href={form.linkedin_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-[#176B87] hover:underline"
                    >
                      <Linkedin className="h-3.5 w-3.5" /> LinkedIn
                    </a>
                  )}
                  {form.github_url && (
                    <a
                      href={form.github_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-[#10243A] hover:underline"
                    >
                      <Github className="h-3.5 w-3.5" /> GitHub
                    </a>
                  )}
                  {form.portfolio_url && (
                    <a
                      href={form.portfolio_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-[#0F766E] hover:underline"
                    >
                      <Globe className="h-3.5 w-3.5" /> Portfolio
                    </a>
                  )}
                </div>
              </div>
            </div>

            <div className="sm:text-right shrink-0 text-xs text-slate-600 space-y-0.5">
              {form.graduation_year && (
                <div className="font-bold text-[#10243A]">
                  Class of {form.graduation_year}
                  {form.current_semester ? ` · Sem ${form.current_semester}` : ''}
                </div>
              )}
              {form.cgpa !== '' && (
                <div className="font-semibold text-[#16A6A1]">CGPA: {form.cgpa}</div>
              )}
              {form.institution_name && (
                <div className="text-slate-500">{form.institution_name}</div>
              )}
            </div>
          </header>

          {/* Professional Summary */}
          <section className="mb-6">
            <div className="flex items-center justify-between border-b border-slate-200 pb-1 mb-2.5">
              <h3 className="text-xs font-extrabold uppercase tracking-widest text-[#10243A]">
                Professional Summary
              </h3>
              <button
                type="button"
                onClick={() => setEditDrawerOpen(true)}
                className="text-[11px] font-semibold text-[#176B87] hover:underline no-print"
              >
                Edit
              </button>
            </div>
            <p className="text-sm text-slate-700 leading-relaxed">
              {form.career_goals ||
                'Driven student building verified technical capabilities, practical software projects, and domain depth ready for industry engineering teams.'}
            </p>
          </section>

          {/* Two-Column Resume Body */}
          <div className="grid md:grid-cols-12 gap-8">
            {/* Main Column: Education, Projects, Certifications */}
            <div className="md:col-span-8 space-y-6">
              {/* Education */}
              <section>
                <div className="flex items-center justify-between border-b border-slate-200 pb-1 mb-3">
                  <h3 className="text-xs font-extrabold uppercase tracking-widest text-[#10243A] flex items-center gap-1.5">
                    <GraduationCap className="h-3.5 w-3.5 text-[#176B87]" /> Education
                  </h3>
                  <Link
                    to="/student/academics"
                    className="text-[11px] font-semibold text-[#176B87] hover:underline no-print"
                  >
                    Manage →
                  </Link>
                </div>

                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="font-bold text-sm text-[#10243A]">
                        {form.institution_name || 'University / Institution'}
                      </div>
                      <div className="text-xs text-slate-700 mt-0.5">
                        {[
                          form.education || 'Degree Not Set',
                          form.department &&
                          !form.education?.toLowerCase().includes(form.department.toLowerCase())
                            ? form.department
                            : null,
                          form.program || null,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </div>
                    </div>
                    <div className="text-right text-xs shrink-0">
                      <div className="font-semibold text-[#10243A]">
                        {form.graduation_year ? `Expected ${form.graduation_year}` : ''}
                      </div>
                      {form.cgpa !== '' && (
                        <div className="text-slate-500">CGPA: {form.cgpa}</div>
                      )}
                    </div>
                  </div>

                  {educationRecords.map((rec) => (
                    <div
                      key={rec.id}
                      className="flex items-start justify-between gap-3 pt-2 border-t border-slate-100 text-xs"
                    >
                      <div>
                        <div className="font-bold text-[#10243A] flex items-center gap-1.5">
                          <span>{rec.institution_name}</span>
                          {rec.verification_status === 'verified' && (
                            <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded px-1.5 py-0.2">
                              Verified
                            </span>
                          )}
                        </div>
                        <div className="text-slate-600">
                          {rec.degree}
                          {rec.branch ? ` · ${rec.branch}` : ''}
                        </div>
                      </div>
                      <div className="text-right text-slate-500 shrink-0">
                        {rec.graduation_year || ''}
                        {rec.cgpa ? ` · ${rec.cgpa}` : ''}
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {/* Projects */}
              <section>
                <div className="flex items-center justify-between border-b border-slate-200 pb-1 mb-3">
                  <h3 className="text-xs font-extrabold uppercase tracking-widest text-[#10243A] flex items-center gap-1.5">
                    <FolderGit2 className="h-3.5 w-3.5 text-[#176B87]" /> Projects &amp; Practical Work
                  </h3>
                  <Link
                    to="/student/projects"
                    className="text-[11px] font-semibold text-[#176B87] hover:underline no-print"
                  >
                    Manage →
                  </Link>
                </div>

                {projects.length === 0 ? (
                  <p className="text-xs text-slate-500">No portfolio projects added yet.</p>
                ) : (
                  <div className="space-y-4">
                    {projects.slice(0, 5).map((p) => (
                      <div key={p.id} className="space-y-1">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-sm text-[#10243A]">{p.title}</span>
                            <span className="text-[11px] font-medium text-slate-500 capitalize">
                              ({p.category.replace('_', ' ')})
                            </span>
                            {p.verification_status === 'faculty_verified' && (
                              <span className="rounded bg-emerald-50 border border-emerald-200 px-1.5 py-0.2 text-[10px] font-semibold text-emerald-700">
                                Verified
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2.5 text-[11px] font-semibold">
                            {p.github_url && (
                              <a
                                href={p.github_url}
                                target="_blank"
                                rel="noreferrer"
                                className="text-[#10243A] hover:underline inline-flex items-center gap-0.5"
                              >
                                GitHub <ExternalLink className="h-2.5 w-2.5" />
                              </a>
                            )}
                            {p.live_url && (
                              <a
                                href={p.live_url}
                                target="_blank"
                                rel="noreferrer"
                                className="text-[#176B87] hover:underline inline-flex items-center gap-0.5"
                              >
                                Demo <ExternalLink className="h-2.5 w-2.5" />
                              </a>
                            )}
                          </div>
                        </div>
                        <p className="text-xs text-slate-600 leading-relaxed pl-2 border-l-2 border-slate-200">
                          {p.description}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Certifications & Achievements */}
              <section>
                <div className="flex items-center justify-between border-b border-slate-200 pb-1 mb-3">
                  <h3 className="text-xs font-extrabold uppercase tracking-widest text-[#10243A] flex items-center gap-1.5">
                    <BadgeCheck className="h-3.5 w-3.5 text-[#16A6A1]" /> Certifications &amp; Honors
                  </h3>
                  <Link
                    to="/student/certifications"
                    className="text-[11px] font-semibold text-[#176B87] hover:underline no-print"
                  >
                    Manage →
                  </Link>
                </div>

                {certs.length === 0 && achievements.length === 0 ? (
                  <p className="text-xs text-slate-500">No certificates or honors added yet.</p>
                ) : (
                  <ul className="space-y-2 text-xs">
                    {certs.map((c) => (
                      <li key={c.id} className="flex items-center justify-between gap-2">
                        <div>
                          <span className="font-bold text-[#10243A]">{c.title}</span>
                          <span className="text-slate-500"> — {c.issuing_organization}</span>
                        </div>
                        {c.credential_url && (
                          <a
                            href={c.credential_url}
                            target="_blank"
                            rel="noreferrer"
                            className="text-[#176B87] font-semibold hover:underline shrink-0 inline-flex items-center gap-0.5"
                          >
                            Credential <ExternalLink className="h-2.5 w-2.5" />
                          </a>
                        )}
                      </li>
                    ))}
                    {achievements.map((a) => (
                      <li key={a.id} className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <Award className="h-3.5 w-3.5 text-[#16A6A1] shrink-0" />
                          <span className="font-bold text-[#10243A]">{a.title}</span>
                          <span className="text-slate-500 capitalize">
                            ({a.category}
                            {a.organizer ? ` · ${a.organizer}` : ''})
                          </span>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>

            {/* Right Sidebar Column: Categorized Skills, Targets, Interests */}
            <aside className="md:col-span-4 md:border-l md:border-slate-200 md:pl-6 space-y-6">
              {/* Skills by Category */}
              <section>
                <div className="flex items-center justify-between border-b border-slate-200 pb-1 mb-3">
                  <h3 className="text-xs font-extrabold uppercase tracking-widest text-[#10243A]">
                    Skills
                  </h3>
                  <Link
                    to="/student/skills"
                    className="text-[11px] font-semibold text-[#176B87] hover:underline no-print"
                  >
                    Edit →
                  </Link>
                </div>

                {groupedSkills.length === 0 ? (
                  <p className="text-xs text-slate-500">No skills added yet.</p>
                ) : (
                  <div className="space-y-3">
                    {groupedSkills.map(([groupName, groupItems]) => (
                      <div key={groupName}>
                        <div className="text-[11px] font-bold text-[#176B87] mb-1">
                          {groupName}
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {groupItems.map((s) => (
                            <span
                              key={s.id}
                              className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium border ${
                                s.evidence_status === 'verified'
                                  ? 'bg-teal-50/80 text-[#0F766E] border-teal-200'
                                  : 'bg-slate-50 text-slate-700 border-slate-200'
                              }`}
                            >
                              {s.skill_name}
                              {s.evidence_status === 'verified' && (
                                <CheckCircle2 className="h-2.5 w-2.5 text-[#16A6A1]" />
                              )}
                            </span>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Career Targets */}
              <section>
                <div className="flex items-center justify-between border-b border-slate-200 pb-1 mb-2.5">
                  <h3 className="text-xs font-extrabold uppercase tracking-widest text-[#10243A]">
                    Target Roles
                  </h3>
                  <Link
                    to="/student/career-preferences"
                    className="text-[11px] font-semibold text-[#176B87] hover:underline no-print"
                  >
                    Edit →
                  </Link>
                </div>
                {!careerPrefs || careerPrefs.target_roles.length === 0 ? (
                  <p className="text-xs text-slate-500">Add target roles in Career Preferences.</p>
                ) : (
                  <div className="space-y-2 text-xs">
                    <div className="flex flex-wrap gap-1.5">
                      {careerPrefs.target_roles.map((r) => (
                        <span
                          key={r}
                          className="rounded-md bg-[#10243A] text-white px-2 py-0.5 text-[11px] font-medium"
                        >
                          {r}
                        </span>
                      ))}
                    </div>
                    <div className="text-slate-500 capitalize flex items-center gap-1">
                      <Briefcase className="h-3 w-3" /> {careerPrefs.work_preference}
                      {careerPrefs.preferred_locations.length > 0
                        ? ` · ${careerPrefs.preferred_locations.join(', ')}`
                        : ''}
                    </div>
                  </div>
                )}
              </section>

              {/* Interests */}
              {form.interests?.length > 0 && (
                <section>
                  <div className="border-b border-slate-200 pb-1 mb-2.5">
                    <h3 className="text-xs font-extrabold uppercase tracking-widest text-[#10243A]">
                      Interests
                    </h3>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {form.interests.map((int) => (
                      <span
                        key={int}
                        className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700"
                      >
                        {int}
                      </span>
                    ))}
                  </div>
                </section>
              )}

              {/* Quick Readiness Footer Link inside CV Sidebar (non-print) */}
              <div className="pt-2 border-t border-slate-100 no-print">
                <button
                  type="button"
                  onClick={() => setActiveTab('checklist')}
                  className="w-full rounded-xl bg-[#F2F5F8] hover:bg-slate-200/70 px-3 py-2.5 text-left text-xs transition-colors flex items-center justify-between"
                >
                  <div>
                    <div className="font-bold text-[#10243A]">Resume Readiness</div>
                    <div className="text-[11px] text-slate-500">
                      {completionPct}% ({completedChecklistCount}/{checklist.length || 9} done)
                    </div>
                  </div>
                  <ArrowRight className="h-3.5 w-3.5 text-[#176B87]" />
                </button>
              </div>
            </aside>
          </div>
        </div>
      )}

      {/* Tab 2: Profile Readiness Checklist */}
      {activeTab === 'checklist' && (
        <div className="sb-card p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-4">
            <div>
              <h3 className="font-display text-lg font-bold text-[#10243A]">
                Profile Readiness Checklist ({completionPct}%)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Completing all 9 milestones maximizes AI job match precision and recruiter visibility.
              </p>
            </div>
            <span className="rounded-full bg-[#16A6A1]/15 text-[#0F766E] px-3 py-1 text-xs font-bold">
              {completedChecklistCount} of {checklist.length} Completed
            </span>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-3">
            {checklist.map((item) => (
              <div
                key={item.key}
                className={`p-4 rounded-2xl border flex flex-col justify-between gap-3 ${
                  item.completed
                    ? 'bg-emerald-50/50 border-emerald-200'
                    : 'bg-white border-slate-200'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <CheckCircle2
                    className={`h-5 w-5 shrink-0 mt-0.5 ${
                      item.completed ? 'text-emerald-600' : 'text-slate-300'
                    }`}
                  />
                  <div>
                    <div className="text-sm font-bold text-[#10243A]">{item.label}</div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {item.completed ? 'Completed' : 'Action needed'}
                    </div>
                  </div>
                </div>
                {!item.completed && (
                  <Link
                    to={item.href}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#176B87] hover:underline"
                  >
                    Complete Now <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab 3: Privacy Controls & Profile Change History */}
      {activeTab === 'privacy' && (
        <div className="grid lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-6">
            <div className="sb-card p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="font-display font-bold text-[#10243A] flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-[#16A6A1]" />
                    Recruiter Visibility Scope
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Control who can view your SkillBridge profile and talent portfolio.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void openRecruiterPreview()}
                  className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-semibold text-[#10243A] hover:bg-slate-50"
                >
                  Test Preview
                </button>
              </div>

              <div className="grid sm:grid-cols-3 gap-3">
                {VISIBILITY_MODES.map((mode) => {
                  const active = form.portfolio_visibility === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() =>
                        void handleVisibilityUpdate({ portfolioVisibility: mode.id })
                      }
                      className={`p-3.5 rounded-xl border text-left transition-all ${
                        active
                          ? 'bg-[#10243A] text-white border-[#10243A] shadow-sm'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-[#176B87]'
                      }`}
                    >
                      <div className="text-xs font-bold">{mode.label}</div>
                      <p
                        className={`text-[11px] mt-1 leading-relaxed ${
                          active ? 'text-slate-200' : 'text-slate-500'
                        }`}
                      >
                        {mode.desc}
                      </p>
                    </button>
                  );
                })}
              </div>

              <div className="pt-3 border-t border-slate-200">
                <div className="text-xs font-bold text-[#10243A] mb-3">
                  Field-Level Privacy Controls for Industry Partners
                </div>
                <div className="grid sm:grid-cols-2 gap-2.5 text-xs">
                  {(
                    [
                      ['showEmail', 'Show Email Address'],
                      ['showPhone', 'Show Phone Number'],
                      ['showCgpa', 'Show CGPA / Percentage'],
                      ['showBacklogs', 'Show Backlog Disclosure'],
                      ['showLinkedin', 'Show LinkedIn Link'],
                      ['showGithub', 'Show GitHub Link'],
                      ['showPortfolio', 'Show Portfolio Website'],
                      ['showDocuments', 'Share Verified Transcripts / Docs'],
                    ] as Array<[keyof VisibilitySettings, string]>
                  ).map(([key, label]) => (
                    <label
                      key={key}
                      className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 cursor-pointer hover:bg-slate-100/70"
                    >
                      <span className="font-medium text-[#10243A]">{label}</span>
                      <input
                        type="checkbox"
                        checked={Boolean(visibilitySettings[key])}
                        onChange={(e) =>
                          void handleVisibilityUpdate({
                            visibilitySettings: { [key]: e.target.checked },
                          })
                        }
                        className="h-4 w-4 accent-[#176B87]"
                      />
                    </label>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Profile Change History Log */}
          <div className="lg:col-span-5 sb-card p-6 space-y-4 h-fit">
            <h3 className="font-display font-bold text-[#10243A] flex items-center gap-2">
              <History className="h-4 w-4 text-[#176B87]" />
              Profile Change History ({history.length})
            </h3>
            {history.length === 0 ? (
              <p className="text-xs text-slate-500">
                Edits to your profile, visibility, and links are automatically audited here.
              </p>
            ) : (
              <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
                {history.map((h) => (
                  <div
                    key={h.id}
                    className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 text-xs space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#10243A]">{h.summary}</span>
                      <span className="inline-flex items-center gap-1 text-[11px] text-slate-400 shrink-0">
                        <Clock className="h-3 w-3" />
                        {new Date(h.created_at).toLocaleDateString()}
                      </span>
                    </div>
                    {h.changed_fields?.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {h.changed_fields.map((f) => (
                          <span
                            key={f}
                            className="rounded bg-white border border-slate-200 px-1.5 py-0.5 text-[10px] text-slate-600"
                          >
                            {f}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Edit Profile Slide-Over Drawer */}
      <SlideDrawer
        open={editDrawerOpen}
        onClose={() => setEditDrawerOpen(false)}
        size="lg"
        title="Edit Profile Details"
        subtitle="Update personal identity, academic credentials, and external portfolio links."
      >
        <form onSubmit={handleSaveProfile} className="space-y-4">
          {formError && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-medium text-red-700">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
              <input
                required
                value={form.full_name}
                onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Phone Number</label>
              <input
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="+91 9876543210"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Location</label>
              <input
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
                placeholder="City, Country"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Headline</label>
              <input
                value={form.headline}
                onChange={(e) => setForm({ ...form, headline: e.target.value })}
                placeholder="B.Tech CS · Full-Stack & AI Enthusiast"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              About Me / Career Goals
            </label>
            <textarea
              rows={3}
              value={form.career_goals}
              onChange={(e) => setForm({ ...form, career_goals: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                College / University
              </label>
              <input
                value={form.institution_name}
                onChange={(e) => setForm({ ...form, institution_name: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Degree</label>
              <input
                value={form.education}
                onChange={(e) => setForm({ ...form, education: e.target.value })}
                placeholder="B.Tech Computer Science"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Branch / Department
              </label>
              <input
                value={form.department}
                onChange={(e) => setForm({ ...form, department: e.target.value })}
                placeholder="Computer Science & Engineering"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Program</label>
              <input
                value={form.program}
                onChange={(e) => setForm({ ...form, program: e.target.value })}
                placeholder="Undergraduate Honours"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Grad Year</label>
              <input
                type="number"
                value={form.graduation_year}
                onChange={(e) => setForm({ ...form, graduation_year: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Semester</label>
              <input
                type="number"
                value={form.current_semester}
                onChange={(e) => setForm({ ...form, current_semester: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">CGPA / %</label>
              <input
                type="number"
                step="0.01"
                value={form.cgpa}
                onChange={(e) =>
                  setForm({ ...form, cgpa: e.target.value === '' ? '' : Number(e.target.value) })
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="space-y-2.5 pt-1">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">LinkedIn URL</label>
              <input
                value={form.linkedin_url}
                onChange={(e) => setForm({ ...form, linkedin_url: e.target.value })}
                placeholder="https://linkedin.com/in/username"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">GitHub URL</label>
              <input
                value={form.github_url}
                onChange={(e) => setForm({ ...form, github_url: e.target.value })}
                placeholder="https://github.com/username"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Personal Portfolio URL
              </label>
              <input
                value={form.portfolio_url}
                onChange={(e) => setForm({ ...form, portfolio_url: e.target.value })}
                placeholder="https://your-site.dev"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Technical &amp; Career Interests (comma-separated)
            </label>
            <input
              value={interestsInput}
              onChange={(e) => setInterestsInput(e.target.value)}
              placeholder="Backend Engineering, Cloud Architecture, Applied ML"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <button
            type="submit"
            className="w-full rounded-full py-2.5 text-sm font-semibold text-white"
            style={{ backgroundColor: 'var(--sb-primary)' }}
          >
            Save Profile Changes
          </button>
        </form>
      </SlideDrawer>
    </DashboardLayout>
  );
}
