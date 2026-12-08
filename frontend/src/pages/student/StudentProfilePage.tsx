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
  graduation_year: number | '';
  current_semester: number | '';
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
  const [savingProfile, setSavingProfile] = useState(false);
  const [loadingPreview, setLoadingPreview] = useState(false);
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
    if (savingProfile) return;
    setFormError(null);
    setSavingProfile(true);
    try {
      const gradYearNum = form.graduation_year === '' ? undefined : Number(form.graduation_year);
      const semNum = form.current_semester === '' ? null : Number(form.current_semester);
      const cgpaNum = form.cgpa === '' ? null : Number(form.cgpa);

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
          graduationYear: gradYearNum,
          currentSemester: semNum,
          cgpa: cgpaNum,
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
    } finally {
      setSavingProfile(false);
    }
  };

  const handleVisibilityUpdate = async (
    patch: Partial<{
      portfolioVisibility: PortfolioVisibility;
      visibilitySettings: Partial<VisibilitySettings>;
    }>,
  ) => {
    const prevVis = form.portfolio_visibility;
    const prevSettings = visibilitySettings;
    const nextSettings = patch.visibilitySettings
      ? { ...visibilitySettings, ...patch.visibilitySettings }
      : visibilitySettings;
    if (patch.visibilitySettings) setVisibilitySettings(nextSettings);
    if (patch.portfolioVisibility) {
      setForm((prev) => ({ ...prev, portfolio_visibility: patch.portfolioVisibility! }));
    }

    try {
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
    } catch (err) {
      setForm((prev) => ({ ...prev, portfolio_visibility: prevVis }));
      setVisibilitySettings(prevSettings);
      setBannerMsg({
        text: err instanceof Error ? err.message : 'Unable to update privacy preferences.',
        tone: 'warn',
      });
    }
  };

  const openRecruiterPreview = async () => {
    setLoadingPreview(true);
    try {
      const res = await apiRequest<RecruiterPreviewData>('/api/students/me/profile-preview');
      setPreviewData(res);
    } catch (err) {
      setBannerMsg({
        text: err instanceof Error ? err.message : 'Unable to load recruiter preview.',
        tone: 'warn',
      });
    } finally {
      setLoadingPreview(false);
    }
  };

  const handlePrintProfile = () => {
    try {
      window.print();
    } catch {
      setBannerMsg({
        text: 'Use Ctrl/Cmd + P in your browser to save your profile as PDF.',
        tone: 'warn',
      });
    }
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
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(summaryText);
      } else {
        const ta = document.createElement('textarea');
        ta.value = summaryText;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopiedSummary(true);
      window.setTimeout(() => setCopiedSummary(false), 2000);
    } catch {
      setBannerMsg({ text: 'Clipboard copy unavailable in this browser context.', tone: 'warn' });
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
  const ringRadius = 28;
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
            disabled={loadingPreview}
            onClick={() => void openRecruiterPreview()}
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-semibold text-[#10243A]"
          >
            <Eye className="h-3.5 w-3.5" style={{ color: 'var(--sb-primary)' }} />
            {loadingPreview ? 'Loading...' : 'Recruiter View'}
          </button>
          <button
            type="button"
            onClick={handlePrintProfile}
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

      {/* Full-Width Modern SaaS Resume Header Card */}
      <div className="sb-card overflow-hidden mb-6">
        <div
          className="h-2 w-full"
          style={{
            background:
              'linear-gradient(90deg, var(--sb-sidebar) 0%, var(--sb-primary) 55%, var(--sb-accent) 100%)',
          }}
        />
        <div className="p-6 grid lg:grid-cols-12 gap-6 items-center">
          {/* Left: Identity & Contact Strip */}
          <div className="lg:col-span-8 flex flex-col sm:flex-row sm:items-start gap-5 min-w-0">
            <div className="relative h-20 w-20 rounded-2xl border border-slate-200 bg-[#10243A] text-white flex items-center justify-center text-2xl font-bold overflow-hidden shadow-sm shrink-0">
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

            <div className="min-w-0 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-2xl font-extrabold text-[#10243A] tracking-tight">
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
                <p className="text-sm font-semibold text-[#176B87]">{form.headline}</p>
              ) : (
                <button
                  type="button"
                  onClick={() => setEditDrawerOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 hover:bg-slate-200/70 px-3 py-1 text-xs font-semibold text-[#176B87] no-print"
                >
                  <Edit3 className="h-3 w-3" /> Add resume headline
                </button>
              )}

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-600">
                {form.email && (
                  <span className="inline-flex items-center gap-1.5">
                    <Mail className="h-3.5 w-3.5 text-slate-400" /> {form.email}
                  </span>
                )}
                {form.phone && (
                  <span className="inline-flex items-center gap-1.5">
                    <Phone className="h-3.5 w-3.5 text-slate-400" /> {form.phone}
                  </span>
                )}
                {form.location && (
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-slate-400" /> {form.location}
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
          </div>

          {/* Right: Resume Strength & Privacy Pill Widget */}
          <div className="lg:col-span-4 flex flex-col gap-2.5 lg:items-end no-print">
            <div className="w-full lg:max-w-[290px] rounded-2xl border border-slate-200 bg-[#F2F5F8] p-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="relative h-14 w-14 flex items-center justify-center shrink-0">
                  <svg className="h-14 w-14 -rotate-90" viewBox="0 0 70 70">
                    <circle cx="35" cy="35" r={ringRadius} fill="none" stroke="#CBD5E1" strokeWidth="6" />
                    <circle
                      cx="35"
                      cy="35"
                      r={ringRadius}
                      fill="none"
                      stroke="#16A6A1"
                      strokeWidth="6"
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
                  <div className="text-xs font-bold text-[#10243A]">Resume Strength</div>
                  <div className="text-[11px] text-slate-600">
                    {completedChecklistCount}/{checklist.length || 9} milestones done
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('checklist')}
                    className="text-[11px] font-semibold text-[#176B87] hover:underline mt-0.5 inline-flex items-center gap-0.5"
                  >
                    View checklist <ArrowRight className="h-3 w-3" />
                  </button>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setActiveTab('privacy')}
              className="w-full lg:max-w-[290px] inline-flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-semibold text-[#10243A]"
            >
              <span className="inline-flex items-center gap-1.5">
                {form.portfolio_visibility === 'private' ? (
                  <Lock className="h-3.5 w-3.5 text-slate-500" />
                ) : (
                  <Globe className="h-3.5 w-3.5 text-[#176B87]" />
                )}
                {VISIBILITY_MODES.find((m) => m.id === form.portfolio_visibility)?.label ??
                  'Applied Recruiters'}
              </span>
              <span className="text-[11px] text-[#176B87]">Privacy →</span>
            </button>
          </div>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6 no-print">
        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: 'overview' as const, label: 'Resume Cards', icon: <UserCheck className="h-3.5 w-3.5" /> },
            {
              id: 'checklist' as const,
              label: `Readiness Checklist (${completedChecklistCount}/${checklist.length || 9})`,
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
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
                activeTab === t.id
                  ? 'bg-[#10243A] text-white shadow-xs'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </div>

        <span className="text-xs font-semibold text-slate-500">
          {skills.length} skills · {projects.length} projects · {certs.length + achievements.length}{' '}
          credentials
        </span>
      </div>

      {/* Tab 1: Modern Full-Width SaaS Resume Cards */}
      {activeTab === 'overview' && (
        <div className="grid lg:grid-cols-12 gap-6">
          {/* Left Resume Rail: Summary, Education, Target Roles */}
          <div className="lg:col-span-4 space-y-5">
            {/* Professional Summary Card */}
            <div className="sb-card p-6 space-y-3 border-l-4 border-l-[#16A6A1]">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-bold uppercase tracking-wider text-[#10243A]">
                  Professional Summary
                </h3>
                <button
                  type="button"
                  onClick={() => setEditDrawerOpen(true)}
                  className="text-xs font-semibold text-[#176B87] hover:underline no-print"
                >
                  Edit
                </button>
              </div>
              <p className="text-sm text-slate-600 leading-relaxed">
                {form.career_goals ||
                  'Add a brief career summary highlighting your engineering focus, technical stack, and goals.'}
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

            {/* Education Card */}
            <div className="sb-card p-6 space-y-3.5">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-bold uppercase tracking-wider text-[#10243A] flex items-center gap-2">
                  <GraduationCap className="h-4 w-4 text-[#176B87]" /> Education
                </h3>
                <Link
                  to="/student/academics"
                  className="text-xs font-semibold text-[#176B87] hover:underline no-print"
                >
                  Manage →
                </Link>
              </div>

              <div className="p-3.5 rounded-xl bg-[#F2F5F8] border border-slate-200/80 space-y-1">
                <div className="font-bold text-sm text-[#10243A]">
                  {form.education || 'Degree Not Set'}
                </div>
                <div className="text-xs font-medium text-slate-600">
                  {[
                    form.institution_name || 'University',
                    form.department &&
                    !form.education?.toLowerCase().includes(form.department.toLowerCase())
                      ? form.department
                      : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] text-slate-500">
                  {form.graduation_year && <span>Expected {form.graduation_year}</span>}
                  {form.current_semester && <span>· Sem {form.current_semester}</span>}
                  {form.cgpa !== '' && (
                    <span className="rounded bg-white border border-slate-200 px-1.5 py-0.5 font-semibold text-[#0F766E]">
                      CGPA {form.cgpa}
                    </span>
                  )}
                </div>
              </div>

              {educationRecords.map((rec) => (
                <div
                  key={rec.id}
                  className="p-3 rounded-xl border border-slate-200 bg-white flex items-start justify-between gap-2 text-xs"
                >
                  <div>
                    <div className="font-semibold text-[#10243A]">
                      {rec.degree}
                      {rec.branch ? ` · ${rec.branch}` : ''}
                    </div>
                    <div className="text-slate-500">
                      {rec.institution_name}
                      {rec.graduation_year ? ` (${rec.graduation_year})` : ''}
                      {rec.cgpa ? ` · CGPA ${rec.cgpa}` : ''}
                    </div>
                  </div>
                  {rec.verification_status === 'verified' && (
                    <span className="rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 text-[10px] font-semibold shrink-0">
                      Verified
                    </span>
                  )}
                </div>
              ))}
            </div>

            {/* Target Roles & Work Preferences Card */}
            <div className="sb-card p-6 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-bold uppercase tracking-wider text-[#10243A] flex items-center gap-2">
                  <Compass className="h-4 w-4 text-[#16A6A1]" /> Career Targets
                </h3>
                <Link
                  to="/student/career-preferences"
                  className="text-xs font-semibold text-[#176B87] hover:underline no-print"
                >
                  Edit →
                </Link>
              </div>
              {!careerPrefs || (careerPrefs.target_roles ?? []).length === 0 ? (
                <p className="text-xs text-slate-500">
                  Set target roles and preferred locations to tailor AI recommendations.
                </p>
              ) : (
                <div className="space-y-2.5 text-xs">
                  <div className="flex flex-wrap gap-1.5">
                    {(careerPrefs.target_roles ?? []).map((r) => (
                      <span
                        key={r}
                        className="rounded-full bg-[#10243A] text-white px-2.5 py-1 text-[11px] font-medium"
                      >
                        {r}
                      </span>
                    ))}
                  </div>
                  <div className="text-slate-600 flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 capitalize font-medium">
                      <Briefcase className="h-3.5 w-3.5 text-[#176B87]" />
                      {careerPrefs.work_preference}
                    </span>
                    {(careerPrefs.preferred_locations ?? []).length > 0 && (
                      <span>· {(careerPrefs.preferred_locations ?? []).join(', ')}</span>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right Resume Main Showcase: Skills Matrix, Featured Projects, Certifications */}
          <div className="lg:col-span-8 space-y-5">
            {/* Categorized Technical & Domain Skills */}
            <div className="sb-card p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-sm font-bold uppercase tracking-wider text-[#10243A] flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-[#16A6A1]" />
                  Skills &amp; Verified Competencies ({skills.length})
                </h3>
                <div className="flex items-center gap-3 text-xs font-semibold no-print">
                  <Link to="/student/verification" className="text-[#16A6A1] hover:underline">
                    Verify Quiz
                  </Link>
                  <Link to="/student/skills" className="text-[#176B87] hover:underline">
                    Manage Skills →
                  </Link>
                </div>
              </div>

              {groupedSkills.length === 0 ? (
                <p className="text-sm text-slate-500">Add skills to populate your resume skill matrix.</p>
              ) : (
                <div className="grid sm:grid-cols-2 gap-3">
                  {groupedSkills.map(([groupName, groupItems]) => (
                    <div
                      key={groupName}
                      className="rounded-xl bg-[#F2F5F8] border border-slate-200/80 p-3.5 space-y-2"
                    >
                      <div className="text-xs font-bold text-[#176B87]">{groupName}</div>
                      <div className="flex flex-wrap gap-1.5">
                        {groupItems.map((s) => (
                          <span
                            key={s.id}
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium border ${
                              s.evidence_status === 'verified'
                                ? 'bg-teal-50 text-[#0F766E] border-teal-200'
                                : 'bg-white text-[#10243A] border-slate-200'
                            }`}
                          >
                            {s.skill_name}
                            {s.evidence_status === 'verified' && (
                              <CheckCircle2 className="h-3 w-3 text-[#16A6A1]" />
                            )}
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Featured Projects */}
            <div className="sb-card p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-bold uppercase tracking-wider text-[#10243A] flex items-center gap-2">
                  <FolderGit2 className="h-4 w-4 text-[#176B87]" />
                  Featured Projects ({projects.length})
                </h3>
                <Link
                  to="/student/projects"
                  className="text-xs font-semibold text-[#176B87] hover:underline no-print"
                >
                  Open Portfolio →
                </Link>
              </div>

              {projects.length === 0 ? (
                <p className="text-sm text-slate-500">No projects showcased yet.</p>
              ) : (
                <div className="grid sm:grid-cols-2 gap-3.5">
                  {projects.slice(0, 4).map((p) => (
                    <div
                      key={p.id}
                      className="p-4 rounded-xl bg-slate-50/90 border border-slate-200/90 flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <h4 className="font-bold text-sm text-[#10243A]">{p.title}</h4>
                          {p.verification_status === 'faculty_verified' && (
                            <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 shrink-0">
                              Verified
                            </span>
                          )}
                        </div>
                        <span className="inline-block rounded-md bg-[#176B87]/10 text-[#176B87] px-2 py-0.5 text-[10px] font-semibold capitalize">
                          {p.category.replace('_', ' ')}
                        </span>
                        <p className="text-xs text-slate-600 leading-relaxed line-clamp-2">
                          {p.description}
                        </p>
                      </div>
                      {(p.github_url || p.live_url) && (
                        <div className="flex items-center gap-3 text-xs font-semibold pt-2 border-t border-slate-200/80">
                          {p.github_url && (
                            <a
                              href={p.github_url}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-[#10243A] hover:underline"
                            >
                              <Github className="h-3.5 w-3.5" /> Code
                            </a>
                          )}
                          {p.live_url && (
                            <a
                              href={p.live_url}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-[#176B87] hover:underline"
                            >
                              <ExternalLink className="h-3.5 w-3.5" /> Live Demo
                            </a>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Certifications & Honors */}
            <div className="sb-card p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-bold uppercase tracking-wider text-[#10243A] flex items-center gap-2">
                  <BadgeCheck className="h-4 w-4 text-[#16A6A1]" />
                  Certifications &amp; Honors ({certs.length + achievements.length})
                </h3>
                <Link
                  to="/student/certifications"
                  className="text-xs font-semibold text-[#176B87] hover:underline no-print"
                >
                  View All →
                </Link>
              </div>

              {certs.length === 0 && achievements.length === 0 ? (
                <p className="text-xs text-slate-500">No certificates or honors added yet.</p>
              ) : (
                <div className="grid sm:grid-cols-2 gap-3 text-xs">
                  {certs.slice(0, 4).map((c) => (
                    <div
                      key={c.id}
                      className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 flex items-start justify-between gap-2"
                    >
                      <div>
                        <div className="font-bold text-[#10243A]">{c.title}</div>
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
                      className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 flex items-start justify-between gap-2"
                    >
                      <div>
                        <div className="font-bold text-[#10243A] flex items-center gap-1.5">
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
                onChange={(e) =>
                  setForm({
                    ...form,
                    graduation_year: e.target.value === '' ? '' : Number(e.target.value),
                  })
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Semester</label>
              <input
                type="number"
                value={form.current_semester}
                onChange={(e) =>
                  setForm({
                    ...form,
                    current_semester: e.target.value === '' ? '' : Number(e.target.value),
                  })
                }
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
            disabled={savingProfile}
            className="w-full rounded-full py-2.5 text-sm font-semibold text-white disabled:opacity-60"
            style={{ backgroundColor: 'var(--sb-primary)' }}
          >
            {savingProfile ? 'Saving Changes...' : 'Save Profile Changes'}
          </button>
        </form>
      </SlideDrawer>
    </DashboardLayout>
  );
}
