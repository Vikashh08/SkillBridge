import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Camera,
  Eye,
  GraduationCap,
  History,
  Lock,
  Printer,
  Save,
  UserCheck,
} from 'lucide-react';
import { apiRequest } from '../../api/client';
import { DashboardLayout } from '../../components/DashboardLayout';
import {
  ProfileCompletionCard,
  type CompletionChecklistItem,
} from '../../components/student/ProfileCompletionCard';
import {
  ProfilePreviewModal,
  type RecruiterPreviewData,
} from '../../components/student/ProfilePreviewModal';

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
  portfolio_visibility: 'private' | 'applied_recruiters' | 'recruiters';
  visibility_settings: VisibilitySettings;
}

interface HistoryRow {
  id: string;
  changed_fields: string[];
  summary: string;
  created_at: string;
}

const DEFAULT_VIS: VisibilitySettings = {
  showEmail: false,
  showPhone: false,
  showCgpa: true,
  showBacklogs: false,
  showLinkedin: true,
  showGithub: true,
  showPortfolio: true,
  showDocuments: true,
};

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
    visibility_settings: DEFAULT_VIS,
  });
  const [completionPct, setCompletionPct] = useState(0);
  const [checklist, setChecklist] = useState<CompletionChecklistItem[]>([]);
  const [history, setHistory] = useState<HistoryRow[]>([]);
  const [interestsInput, setInterestsInput] = useState('');
  const [eduCount, setEduCount] = useState(0);
  const [message, setMessage] = useState<string | null>(null);
  const [previewData, setPreviewData] = useState<RecruiterPreviewData | null>(null);

  const loadAll = useCallback(async () => {
    const [pRes, eRes] = await Promise.all([
      apiRequest<{
        profile: ProfileData;
        profileCompletionPct: number;
        completionChecklist: CompletionChecklistItem[];
        history: HistoryRow[];
      }>('/api/students/me'),
      apiRequest<{ educationRecords: unknown[] }>('/api/students/me/education'),
    ]);

    if (pRes.profile) {
      setForm({
        ...pRes.profile,
        phone: pRes.profile.phone ?? '',
        location: pRes.profile.location ?? '',
        avatar_url: pRes.profile.avatar_url ?? '',
        institution_name: pRes.profile.institution_name ?? '',
        linkedin_url: pRes.profile.linkedin_url ?? '',
        github_url: pRes.profile.github_url ?? '',
        portfolio_url: pRes.profile.portfolio_url ?? '',
        education: pRes.profile.education ?? '',
        department: pRes.profile.department ?? '',
        program: pRes.profile.program ?? '',
        graduation_year: pRes.profile.graduation_year ?? 2027,
        current_semester: pRes.profile.current_semester ?? 6,
        cgpa: pRes.profile.cgpa ?? '',
        interests: pRes.profile.interests ?? [],
        career_goals: pRes.profile.career_goals ?? '',
        headline: pRes.profile.headline ?? '',
        portfolio_visibility: pRes.profile.portfolio_visibility ?? 'applied_recruiters',
        visibility_settings: { ...DEFAULT_VIS, ...(pRes.profile.visibility_settings ?? {}) },
      });
      setInterestsInput((pRes.profile.interests ?? []).join(', '));
      setCompletionPct(pRes.profileCompletionPct ?? 0);
      setChecklist(pRes.completionChecklist ?? []);
      setHistory(pRes.history ?? []);
    }
    setEduCount(eRes.educationRecords.length);
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handlePhotoFile = (file: File | null) => {
    if (!file) return;
    if (file.size > 100000) {
      setMessage('Please pick an image under 100 KB or paste an avatar image URL.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setForm((prev) => ({ ...prev, avatar_url: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    const res = await apiRequest<{
      profileCompletionPct: number;
      completionChecklist: CompletionChecklistItem[];
      history: HistoryRow[];
    }>('/api/students/me/profile', {
      method: 'PUT',
      body: JSON.stringify({
        fullName: form.full_name,
        phone: form.phone,
        location: form.location,
        avatarUrl: form.avatar_url,
        institutionName: form.institution_name,
        linkedinUrl: form.linkedin_url,
        githubUrl: form.github_url,
        portfolioUrl: form.portfolio_url,
        education: form.education,
        department: form.department,
        program: form.program,
        graduationYear: Number(form.graduation_year),
        currentSemester: form.current_semester ? Number(form.current_semester) : null,
        cgpa: form.cgpa !== '' ? Number(form.cgpa) : null,
        interests: interestsInput.split(',').map((s) => s.trim()).filter(Boolean),
        careerGoals: form.career_goals,
        headline: form.headline,
        portfolioVisibility: form.portfolio_visibility,
        visibilitySettings: form.visibility_settings,
      }),
    });
    setCompletionPct(res.profileCompletionPct);
    setChecklist(res.completionChecklist ?? []);
    setHistory(res.history ?? []);
    setMessage('Profile, photo, and visibility controls saved.');
  };

  const openRecruiterPreview = async () => {
    const res = await apiRequest<RecruiterPreviewData>('/api/students/me/profile-preview');
    setPreviewData(res);
  };

  const toggleVis = (key: keyof VisibilitySettings) => {
    setForm((prev) => ({
      ...prev,
      visibility_settings: {
        ...prev.visibility_settings,
        [key]: !prev.visibility_settings[key],
      },
    }));
  };

  return (
    <DashboardLayout
      title="Student Profile"
      subtitle="Manage your personal identity, photo, academic snapshot, industry privacy controls, and PDF profile sheet"
      actions={
        <>
          <button
            type="button"
            onClick={() => void openRecruiterPreview()}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-4 py-2 text-xs font-semibold text-[#12203A]"
          >
            <Eye className="h-4 w-4 text-[#2767B5]" /> Preview Recruiter View
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-xl bg-[#12203A] hover:bg-[#1B2E52] px-4 py-2 text-xs font-semibold text-white"
          >
            <Printer className="h-4 w-4" /> Export as PDF
          </button>
        </>
      }
    >
      <ProfilePreviewModal data={previewData} onClose={() => setPreviewData(null)} />

      {message && (
        <div className="mb-5 rounded-xl bg-[#1AA097]/15 border border-[#1AA097]/30 px-4 py-3 text-sm text-[#12203A] font-medium no-print">
          {message}
        </div>
      )}

      <div className="mb-6">
        <ProfileCompletionCard percentage={completionPct} checklist={checklist} />
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Main Profile Form */}
        <form
          onSubmit={handleSaveProfile}
          className="lg:col-span-8 bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm space-y-5"
        >
          {/* Avatar + Header */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-4 pb-5 border-b border-slate-100">
            <div className="h-20 w-20 rounded-2xl bg-gradient-to-br from-[#2767B5] to-[#1AA097] text-white flex items-center justify-center text-2xl font-bold overflow-hidden shrink-0 shadow-sm">
              {form.avatar_url ? (
                <img src={form.avatar_url} alt={form.full_name} className="h-full w-full object-cover" />
              ) : (
                form.full_name?.slice(0, 2).toUpperCase() || 'SB'
              )}
            </div>
            <div className="flex-1 space-y-2">
              <div className="text-sm font-bold text-[#12203A] flex items-center gap-2">
                <UserCheck className="h-4 w-4 text-[#2767B5]" /> Profile Photograph
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg bg-[#F1F5F9] hover:bg-slate-200 px-3 py-1.5 text-xs font-semibold text-[#12203A] no-print">
                  <Camera className="h-3.5 w-3.5 text-[#2767B5]" /> Upload Photo
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handlePhotoFile(e.target.files?.[0] ?? null)}
                  />
                </label>
                <input
                  value={form.avatar_url}
                  onChange={(e) => setForm({ ...form, avatar_url: e.target.value })}
                  placeholder="Or paste image URL..."
                  className="flex-1 min-w-[180px] rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                />
              </div>
            </div>
          </div>

          <h2 className="font-bold text-[#12203A] text-sm uppercase tracking-wider">Basic Information</h2>
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
              <input
                value={form.full_name}
                onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Email (Account Identity)</label>
              <input
                disabled
                value={form.email}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Phone Number</label>
              <input
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="+91-9876543210"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Location</label>
              <input
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
                placeholder="Bengaluru / Austin, TX"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Professional Headline</label>
            <input
              value={form.headline}
              onChange={(e) => setForm({ ...form, headline: e.target.value })}
              placeholder="B.Tech CSE Final Year · Full-Stack & Cloud Systems Builder"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="grid sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">LinkedIn URL</label>
              <input
                value={form.linkedin_url}
                onChange={(e) => setForm({ ...form, linkedin_url: e.target.value })}
                placeholder="https://linkedin.com/in/..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">GitHub URL</label>
              <input
                value={form.github_url}
                onChange={(e) => setForm({ ...form, github_url: e.target.value })}
                placeholder="https://github.com/..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Portfolio URL</label>
              <input
                value={form.portfolio_url}
                onChange={(e) => setForm({ ...form, portfolio_url: e.target.value })}
                placeholder="https://portfolio.dev"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-bold text-[#12203A] text-sm uppercase tracking-wider flex items-center gap-2">
                <GraduationCap className="h-4 w-4 text-[#1AA097]" /> Academic Snapshot
              </h2>
              <Link to="/student/academics" className="text-xs font-semibold text-[#2767B5] hover:underline no-print">
                Manage All {eduCount} Education Record(s) →
              </Link>
            </div>
            <div className="grid sm:grid-cols-3 gap-3">
              <input
                value={form.institution_name}
                onChange={(e) => setForm({ ...form, institution_name: e.target.value })}
                placeholder="College / University"
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                value={form.education}
                onChange={(e) => setForm({ ...form, education: e.target.value })}
                placeholder="Degree (B.Tech CSE)"
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                value={form.department}
                onChange={(e) => setForm({ ...form, department: e.target.value })}
                placeholder="Branch / Department"
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="number"
                value={form.graduation_year}
                onChange={(e) => setForm({ ...form, graduation_year: Number(e.target.value) })}
                placeholder="Graduation Year"
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="number"
                min={1}
                max={12}
                value={form.current_semester}
                onChange={(e) => setForm({ ...form, current_semester: Number(e.target.value) })}
                placeholder="Current Semester"
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="number"
                step="0.01"
                value={form.cgpa}
                onChange={(e) => setForm({ ...form, cgpa: e.target.value === '' ? '' : Number(e.target.value) })}
                placeholder="CGPA / Percentage"
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="space-y-3">
            <input
              value={interestsInput}
              onChange={(e) => setInterestsInput(e.target.value)}
              placeholder="Technical Interests (comma-separated, e.g. Distributed Systems, React, NLP)"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
            <textarea
              rows={2}
              value={form.career_goals}
              onChange={(e) => setForm({ ...form, career_goals: e.target.value })}
              placeholder="Career summary and role goals..."
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <button
            type="submit"
            className="inline-flex items-center gap-2 rounded-xl bg-[#2767B5] hover:bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm no-print"
          >
            <Save className="h-4 w-4" /> Save Student Profile
          </button>
        </form>

        {/* Right Column: Privacy Controls + Profile Change History */}
        <div className="lg:col-span-4 space-y-6 no-print">
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm space-y-4">
            <h2 className="font-bold text-[#12203A] flex items-center gap-2">
              <Lock className="h-4 w-4 text-[#2767B5]" /> Public / Industry Visibility
            </h2>
            <select
              value={form.portfolio_visibility}
              onChange={(e) =>
                setForm({
                  ...form,
                  portfolio_visibility: e.target.value as ProfileData['portfolio_visibility'],
                })
              }
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="private">Private — Only you &amp; institution admins</option>
              <option value="applied_recruiters">Applied Recruiters Only</option>
              <option value="recruiters">Public to All Verified Recruiters</option>
            </select>

            <div className="pt-2 border-t border-slate-100 space-y-2">
              <div className="text-xs font-semibold text-slate-600">Field-Level Controls</div>
              {(
                [
                  ['showEmail', 'Show Email to permitted recruiters'],
                  ['showPhone', 'Show Phone Number'],
                  ['showCgpa', 'Show CGPA / Academic Marks'],
                  ['showBacklogs', 'Include Backlogs Disclosure'],
                  ['showLinkedin', 'Show LinkedIn Link'],
                  ['showGithub', 'Show GitHub Profile'],
                  ['showPortfolio', 'Show Personal Portfolio Website'],
                  ['showDocuments', 'Allow Resume / Certificate Viewing'],
                ] as Array<[keyof VisibilitySettings, string]>
              ).map(([key, label]) => (
                <label key={key} className="flex items-center justify-between text-xs text-slate-700 cursor-pointer py-1">
                  <span>{label}</span>
                  <input
                    type="checkbox"
                    checked={Boolean(form.visibility_settings[key])}
                    onChange={() => toggleVis(key)}
                    className="rounded border-slate-300 text-[#2767B5]"
                  />
                </label>
              ))}
            </div>
            <div className="text-[11px] text-slate-500">
              Click &ldquo;Save Student Profile&rdquo; on the left to persist updated visibility settings.
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
            <h2 className="font-bold text-[#12203A] flex items-center gap-2 mb-3">
              <History className="h-4 w-4 text-[#1AA097]" /> Profile Change History
            </h2>
            {history.length === 0 ? (
              <p className="text-xs text-slate-500">No recorded profile edits yet.</p>
            ) : (
              <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                {history.map((h) => (
                  <div key={h.id} className="p-2.5 rounded-xl bg-[#F1F5F9] border border-slate-200/70 text-xs">
                    <div className="font-medium text-[#12203A]">{h.summary}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {new Date(h.created_at).toLocaleString()}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
