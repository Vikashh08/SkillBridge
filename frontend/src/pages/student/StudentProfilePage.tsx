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
  Compass,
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
  Shield,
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
import { ProficiencyBadge, VerificationTierBadge } from '../../components/student/SkillBadges';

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

  const completedChecklistCount = checklist.filter((c) => c.completed).length;
  const ringRadius = 32;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringOffset = ringCirc - (Math.min(100, Math.max(0, completionPct)) / 100) * ringCirc;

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

      {/* Hero Identity Card */}
      <div className="sb-card overflow-hidden mb-6">
        <div
          className="h-24 relative"
          style={{
            background:
              'linear-gradient(125deg, var(--sb-sidebar) 0%, var(--sb-primary) 55%, var(--sb-accent) 100%)',
          }}
        >
          <div className="absolute top-3.5 right-5 flex items-center gap-2 no-print">
            <button
              type="button"
              onClick={() => setActiveTab('privacy')}
              className="inline-flex items-center gap-1.5 rounded-full bg-white/15 backdrop-blur-xs border border-white/25 px-3 py-1 text-[11px] font-semibold text-white hover:bg-white/25 transition-colors"
            >
              {form.portfolio_visibility === 'private' ? (
                <Lock className="h-3 w-3" />
              ) : (
                <Globe className="h-3 w-3" />
              )}
              {VISIBILITY_MODES.find((m) => m.id === form.portfolio_visibility)?.label ??
                'Applied Recruiters'}
            </button>
          </div>
        </div>

        <div className="px-6 pb-6">
          {/* Avatar overlapping ONLY the cover bottom edge cleanly */}
          <div className="flex items-end justify-between gap-4">
            <div className="-mt-10 relative h-20 w-20 rounded-2xl border-4 border-white bg-[#10243A] text-white flex items-center justify-center text-xl font-bold overflow-hidden shadow-md shrink-0">
              {form.avatar_url ? (
                <img src={form.avatar_url} alt={form.full_name} className="h-full w-full object-cover" />
              ) : (
                form.full_name?.slice(0, 2).toUpperCase() || 'SB'
              )}
              <label
                title="Upload profile photo (<100KB)"
                className="absolute inset-0 bg-black/45 opacity-0 hover:opacity-100 flex items-center justify-center cursor-pointer transition-opacity no-print"
              >
                <Camera className="h-5 w-5 text-white" />
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handlePhotoFile(e.target.files?.[0] ?? null)}
                />
              </label>
            </div>
          </div>

          {/* Clean 2-Column White Surface Content */}
          <div className="mt-4 grid lg:grid-cols-12 gap-5 items-center">
            <div className="lg:col-span-8 space-y-2.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-2xl font-bold text-[#10243A] tracking-tight">
                  {form.full_name || 'Student Name'}
                </h2>
                {form.graduation_year && (
                  <span className="rounded-full bg-[#176B87]/10 text-[#176B87] px-2.5 py-0.5 text-xs font-semibold">
                    Class of {form.graduation_year}
                    {form.current_semester ? ` · Sem ${form.current_semester}` : ''}
                  </span>
                )}
                {form.cgpa !== '' && (
                  <span className="rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 px-2.5 py-0.5 text-xs font-semibold">
                    CGPA {form.cgpa}
                  </span>
                )}
              </div>

              {form.headline ? (
                <p className="text-sm text-slate-600 font-medium leading-relaxed">
                  {form.headline}
                </p>
              ) : (
                <button
                  type="button"
                  onClick={() => setEditDrawerOpen(true)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#176B87] hover:underline no-print"
                >
                  <Edit3 className="h-3 w-3" /> Add a professional headline
                </button>
              )}

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-500">
                {(form.education || form.institution_name) && (
                  <span className="inline-flex items-center gap-1.5">
                    <GraduationCap className="h-3.5 w-3.5 text-[#176B87] shrink-0" />
                    {[
                      form.education,
                      form.department &&
                      !form.education?.toLowerCase().includes(form.department.toLowerCase())
                        ? form.department
                        : null,
                      form.institution_name,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                )}
                {form.location && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0" /> {form.location}
                  </span>
                )}
                {form.email && (
                  <span className="inline-flex items-center gap-1">
                    <Mail className="h-3.5 w-3.5 text-slate-400 shrink-0" /> {form.email}
                  </span>
                )}
                {form.phone && (
                  <span className="inline-flex items-center gap-1">
                    <Phone className="h-3.5 w-3.5 text-slate-400 shrink-0" /> {form.phone}
                  </span>
                )}
              </div>

              {(form.linkedin_url || form.github_url || form.portfolio_url) && (
                <div className="flex flex-wrap items-center gap-2 pt-0.5 text-xs">
                  {form.linkedin_url && (
                    <a
                      href={form.linkedin_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 hover:bg-slate-200/70 px-3 py-1 font-semibold text-[#10243A]"
                    >
                      <Linkedin className="h-3.5 w-3.5 text-[#0A66C2]" /> LinkedIn
                      <ExternalLink className="h-3 w-3 opacity-60" />
                    </a>
                  )}
                  {form.github_url && (
                    <a
                      href={form.github_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 hover:bg-slate-200/70 px-3 py-1 font-semibold text-[#10243A]"
                    >
                      <Github className="h-3.5 w-3.5" /> GitHub
                      <ExternalLink className="h-3 w-3 opacity-60" />
                    </a>
                  )}
                  {form.portfolio_url && (
                    <a
                      href={form.portfolio_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 hover:bg-teal-100/70 border border-teal-200 px-3 py-1 font-semibold text-[#0F766E]"
                    >
                      <Globe className="h-3.5 w-3.5" /> Portfolio
                      <ExternalLink className="h-3 w-3 opacity-60" />
                    </a>
                  )}
                </div>
              )}
            </div>

            {/* Clean Profile Strength Card inside right column */}
            <div className="lg:col-span-4 flex lg:justify-end no-print">
              <button
                type="button"
                onClick={() => setActiveTab('checklist')}
                className="w-full lg:w-auto min-w-[240px] flex items-center gap-3.5 rounded-2xl border border-slate-200 bg-[#F2F5F8] hover:border-[#176B87]/50 hover:bg-slate-100/80 px-4 py-3 text-left transition-colors"
              >
                <div className="relative h-14 w-14 flex items-center justify-center shrink-0">
                  <svg className="h-14 w-14 -rotate-90" viewBox="0 0 80 80">
                    <circle cx="40" cy="40" r={ringRadius} fill="none" stroke="#CBD5E1" strokeWidth="7" />
                    <circle
                      cx="40"
                      cy="40"
                      r={ringRadius}
                      fill="none"
                      stroke="#16A6A1"
                      strokeWidth="7"
                      strokeLinecap="round"
                      strokeDasharray={ringCirc}
                      strokeDashoffset={ringOffset}
                    />
                  </svg>
                  <span className="absolute text-xs font-extrabold text-[#10243A]">
                    {completionPct}%
                  </span>
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#10243A]">Profile Strength</div>
                  <div className="text-[11px] text-slate-600 mt-0.5">
                    {completedChecklistCount}/{checklist.length || 9} milestones done
                  </div>
                  <div className="text-[11px] font-semibold text-[#176B87] mt-0.5 inline-flex items-center gap-0.5">
                    View checklist <ArrowRight className="h-3 w-3" />
                  </div>
                </div>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 4 Summary KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <Link
          to="/student/skills"
          className="sb-card p-4 hover:border-[#176B87]/50 transition-colors flex items-center justify-between"
        >
          <div>
            <div className="text-xs font-semibold text-slate-500">Confirmed Skills</div>
            <div className="text-2xl font-bold text-[#10243A] mt-0.5">{skills.length}</div>
            <div className="text-[11px] text-[#16A6A1] font-medium">
              {verifiedSkillCount} quiz-verified
            </div>
          </div>
          <Sparkles className="h-6 w-6 text-[#16A6A1]" />
        </Link>

        <Link
          to="/student/projects"
          className="sb-card p-4 hover:border-[#176B87]/50 transition-colors flex items-center justify-between"
        >
          <div>
            <div className="text-xs font-semibold text-slate-500">Portfolio Projects</div>
            <div className="text-2xl font-bold text-[#10243A] mt-0.5">{projects.length}</div>
            <div className="text-[11px] text-slate-500 font-medium">Practical work</div>
          </div>
          <FolderGit2 className="h-6 w-6 text-[#176B87]" />
        </Link>

        <Link
          to="/student/certifications"
          className="sb-card p-4 hover:border-[#176B87]/50 transition-colors flex items-center justify-between"
        >
          <div>
            <div className="text-xs font-semibold text-slate-500">Certs &amp; Awards</div>
            <div className="text-2xl font-bold text-[#10243A] mt-0.5">
              {certs.length + achievements.length}
            </div>
            <div className="text-[11px] text-slate-500 font-medium">
              {certs.length} certs · {achievements.length} awards
            </div>
          </div>
          <BadgeCheck className="h-6 w-6 text-emerald-600" />
        </Link>

        <button
          type="button"
          onClick={() => setActiveTab('privacy')}
          className="sb-card p-4 text-left hover:border-[#176B87]/50 transition-colors flex items-center justify-between"
        >
          <div>
            <div className="text-xs font-semibold text-slate-500">Recruiter Privacy</div>
            <div className="text-sm font-bold text-[#10243A] mt-1">
              {VISIBILITY_MODES.find((m) => m.id === form.portfolio_visibility)?.label ??
                'Applied Recruiters'}
            </div>
            <div className="text-[11px] text-[#176B87] font-medium mt-0.5">
              Configure visibility →
            </div>
          </div>
          <Shield className="h-6 w-6 text-[#10243A]" />
        </button>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2 mb-6 no-print">
        {[
          { id: 'overview' as const, label: 'Overview & Showcase', icon: <UserCheck className="h-3.5 w-3.5" /> },
          {
            id: 'checklist' as const,
            label: `Readiness Checklist (${completedChecklistCount}/${checklist.length || 9})`,
            icon: <CheckCircle2 className="h-3.5 w-3.5" />,
          },
          {
            id: 'privacy' as const,
            label: `Privacy & Change History (${history.length})`,
            icon: <ShieldCheck className="h-3.5 w-3.5" />,
          },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id)}
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
              activeTab === t.id
                ? 'bg-[#10243A] text-white shadow-xs'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            {t.icon}
            {t.label}
          </button>
        ))}
      </div>

      {/* Tab 1: Overview & Showcase */}
      {activeTab === 'overview' && (
        <div className="grid lg:grid-cols-12 gap-6">
          {/* Left Column */}
          <div className="lg:col-span-5 space-y-6">
            <div className="sb-card p-6 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display font-bold text-[#10243A]">About &amp; Career Vision</h3>
                <button
                  type="button"
                  onClick={() => setEditDrawerOpen(true)}
                  className="text-xs font-semibold hover:underline no-print"
                  style={{ color: 'var(--sb-primary)' }}
                >
                  Edit
                </button>
              </div>
              <p className="text-sm text-slate-600 leading-relaxed">
                {form.career_goals ||
                  'Share your technical interests, strengths, and the engineering or domain problems you want to solve.'}
              </p>
              {form.interests?.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {form.interests.map((int) => (
                    <span
                      key={int}
                      className="rounded-full bg-[#F2F5F8] border border-slate-200 px-2.5 py-0.5 text-xs font-medium text-[#10243A]"
                    >
                      {int}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Academic Summary + Multiple Education Records */}
            <div className="sb-card p-6 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display font-bold text-[#10243A] flex items-center gap-2">
                  <GraduationCap className="h-4 w-4" style={{ color: 'var(--sb-primary)' }} />
                  Academic Background
                </h3>
                <Link
                  to="/student/academics"
                  className="text-xs font-semibold hover:underline no-print"
                  style={{ color: 'var(--sb-primary)' }}
                >
                  Manage →
                </Link>
              </div>

              <div className="p-3.5 rounded-xl bg-[#F2F5F8] border border-slate-200/80 space-y-1">
                <div className="text-sm font-bold text-[#10243A]">
                  {form.education || 'Primary Degree Not Set'}
                </div>
                <div className="text-xs text-slate-600">
                  {form.institution_name || 'University'}
                  {form.department ? ` · ${form.department}` : ''}
                  {form.program ? ` (${form.program})` : ''}
                </div>
                <div className="text-xs text-slate-500">
                  Class of {form.graduation_year || '—'} · Sem {form.current_semester || '—'} · CGPA:{' '}
                  {form.cgpa !== '' ? form.cgpa : '—'}
                </div>
              </div>

              {educationRecords.length > 0 && (
                <div className="space-y-2 pt-1">
                  {educationRecords.map((rec) => (
                    <div
                      key={rec.id}
                      className="p-3 rounded-xl border border-slate-200 bg-white flex items-start justify-between gap-2 text-xs"
                    >
                      <div>
                        <div className="font-semibold text-[#10243A]">
                          {rec.degree}
                          {rec.branch ? ` — ${rec.branch}` : ''}
                        </div>
                        <div className="text-slate-500">
                          {rec.institution_name}
                          {rec.graduation_year ? ` · ${rec.graduation_year}` : ''}
                          {rec.cgpa ? ` · CGPA ${rec.cgpa}` : ''}
                        </div>
                      </div>
                      {rec.verification_status === 'verified' && (
                        <span className="rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 text-[10px] font-semibold">
                          Verified
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Target Career Preferences Card */}
            <div className="sb-card p-6 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display font-bold text-[#10243A] flex items-center gap-2">
                  <Compass className="h-4 w-4 text-[#16A6A1]" />
                  Target Roles &amp; Preferences
                </h3>
                <Link
                  to="/student/career-preferences"
                  className="text-xs font-semibold hover:underline no-print"
                  style={{ color: 'var(--sb-primary)' }}
                >
                  Edit Goals →
                </Link>
              </div>
              {!careerPrefs || careerPrefs.target_roles.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Add target roles and preferred work modes to tailor recommendations.
                </p>
              ) : (
                <div className="space-y-2.5 text-xs">
                  <div className="flex flex-wrap gap-1.5">
                    {careerPrefs.target_roles.map((r) => (
                      <span
                        key={r}
                        className="rounded-full bg-[#10243A] text-white px-2.5 py-0.5 font-medium"
                      >
                        {r}
                      </span>
                    ))}
                  </div>
                  <div className="text-slate-600 flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 capitalize">
                      <Briefcase className="h-3.5 w-3.5 text-[#176B87]" />
                      {careerPrefs.work_preference}
                    </span>
                    {careerPrefs.preferred_locations.length > 0 && (
                      <span>· {careerPrefs.preferred_locations.join(', ')}</span>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right Column */}
          <div className="lg:col-span-7 space-y-6">
            {/* Verified & Top Skills */}
            <div className="sb-card p-6 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display font-bold text-[#10243A] flex items-center gap-2">
                  <Sparkles className="h-4 w-4" style={{ color: 'var(--sb-accent)' }} />
                  Verified &amp; Confirmed Skills ({skills.length})
                </h3>
                <div className="flex items-center gap-3 text-xs font-semibold no-print">
                  <Link to="/student/verification" className="text-[#16A6A1] hover:underline">
                    Verify Quiz
                  </Link>
                  <Link
                    to="/student/skills"
                    className="hover:underline"
                    style={{ color: 'var(--sb-primary)' }}
                  >
                    Manage Skills →
                  </Link>
                </div>
              </div>
              {sortedSkills.length === 0 ? (
                <p className="text-sm text-slate-500">Add skills to display your capabilities here.</p>
              ) : (
                <div className="grid sm:grid-cols-2 gap-2.5">
                  {sortedSkills.slice(0, 12).map((s) => (
                    <div
                      key={s.id}
                      className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-[#10243A] truncate">{s.skill_name}</div>
                        {s.skill_group && (
                          <div className="text-[11px] text-slate-500 truncate">{s.skill_group}</div>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <ProficiencyBadge level={s.proficiency} />
                        <VerificationTierBadge tier={s.evidence_status} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Featured Projects */}
            <div className="sb-card p-6 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display font-bold text-[#10243A] flex items-center gap-2">
                  <FolderGit2 className="h-4 w-4" style={{ color: 'var(--sb-primary)' }} />
                  Project Portfolio ({projects.length})
                </h3>
                <Link
                  to="/student/projects"
                  className="text-xs font-semibold hover:underline no-print"
                  style={{ color: 'var(--sb-primary)' }}
                >
                  Open Portfolio →
                </Link>
              </div>
              {projects.length === 0 ? (
                <p className="text-sm text-slate-500">No projects showcased yet.</p>
              ) : (
                <div className="grid sm:grid-cols-2 gap-3">
                  {projects.slice(0, 4).map((p) => (
                    <div
                      key={p.id}
                      className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 flex flex-col justify-between gap-2.5"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div className="font-bold text-sm text-[#10243A]">{p.title}</div>
                          {p.verification_status === 'faculty_verified' && (
                            <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 shrink-0">
                              Verified
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] font-semibold mt-0.5 capitalize" style={{ color: 'var(--sb-primary)' }}>
                          {p.category.replace('_', ' ')}
                        </div>
                        <p className="text-xs text-slate-600 mt-1.5 line-clamp-2">{p.description}</p>
                      </div>
                      {(p.github_url || p.live_url) && (
                        <div className="flex items-center gap-3 text-[11px] font-semibold pt-1 border-t border-slate-200/70">
                          {p.github_url && (
                            <a
                              href={p.github_url}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-[#10243A] hover:underline"
                            >
                              <Github className="h-3 w-3" /> Code
                            </a>
                          )}
                          {p.live_url && (
                            <a
                              href={p.live_url}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-[#176B87] hover:underline"
                            >
                              <ExternalLink className="h-3 w-3" /> Live Demo
                            </a>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Certifications & Achievements Showcase */}
            <div className="sb-card p-6 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display font-bold text-[#10243A] flex items-center gap-2">
                  <BadgeCheck className="h-4 w-4" style={{ color: 'var(--sb-accent)' }} />
                  Certifications &amp; Achievements ({certs.length + achievements.length})
                </h3>
                <Link
                  to="/student/certifications"
                  className="text-xs font-semibold hover:underline no-print"
                  style={{ color: 'var(--sb-primary)' }}
                >
                  View All →
                </Link>
              </div>
              {certs.length === 0 && achievements.length === 0 ? (
                <p className="text-xs text-slate-500">No certificates or achievements added yet.</p>
              ) : (
                <div className="grid sm:grid-cols-2 gap-2.5 text-xs">
                  {certs.slice(0, 4).map((c) => (
                    <div
                      key={c.id}
                      className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex items-start justify-between gap-2"
                    >
                      <div>
                        <div className="font-semibold text-[#10243A]">{c.title}</div>
                        <div className="text-slate-500 mt-0.5">{c.issuing_organization}</div>
                      </div>
                      {c.credential_url && (
                        <a
                          href={c.credential_url}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[#176B87] hover:underline shrink-0"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      )}
                    </div>
                  ))}
                  {achievements.slice(0, 2).map((a) => (
                    <div
                      key={a.id}
                      className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex items-start justify-between gap-2"
                    >
                      <div>
                        <div className="font-semibold text-[#10243A] flex items-center gap-1.5">
                          <Award className="h-3.5 w-3.5 text-[#16A6A1] shrink-0" />
                          <span>{a.title}</span>
                        </div>
                        <div className="text-slate-500 capitalize mt-0.5">
                          {a.category}
                          {a.organizer ? ` · ${a.organizer}` : ''}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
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
