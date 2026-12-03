import React, { useCallback, useEffect, useState } from 'react';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Eye,
  Github,
  Globe,
  History,
  Linkedin,
  Lock,
  Printer,
  Save,
} from 'lucide-react';
import { apiRequest } from '../../api/client';
import { DashboardLayout } from '../../components/DashboardLayout';
import { StudentHubTabs } from '../../components/student/StudentHubTabs';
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
  const [message, setMessage] = useState<string | null>(null);
  const [previewData, setPreviewData] = useState<RecruiterPreviewData | null>(null);

  const [tab, setTab] = useState<'about' | 'privacy' | 'history'>('about');
  const [showChecklist, setShowChecklist] = useState(false);

  const loadAll = useCallback(async () => {
    const pRes = await apiRequest<{
      profile: ProfileData;
      profileCompletionPct: number;
      completionChecklist: CompletionChecklistItem[];
      history: HistoryRow[];
    }>('/api/students/me');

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
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handlePhotoFile = (file: File | null) => {
    if (!file) return;
    if (file.size > 100000) {
      setMessage('Please pick an image under 100 KB.');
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
    setMessage('Your profile changes have been saved.');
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
      title="Profile & Academics"
      subtitle="Manage how you appear to recruiters and keep your personal information up to date."
      actions={
        <>
          <button
            type="button"
            onClick={() => void openRecruiterPreview()}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-4 py-2 text-xs font-semibold text-[#12203A]"
          >
            <Eye className="h-4 w-4 text-[#2767B5]" /> Preview as Recruiter
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-xl bg-[#12203A] hover:bg-[#1B2E52] px-4 py-2 text-xs font-semibold text-white"
          >
            <Printer className="h-4 w-4" /> Save as PDF
          </button>
        </>
      }
    >
      <StudentHubTabs hub="profile" />
      <ProfilePreviewModal data={previewData} onClose={() => setPreviewData(null)} />

      {message && (
        <div className="mb-5 rounded-xl bg-teal-50 border border-teal-200 px-4 py-3 text-sm text-[#0F766E] font-medium no-print">
          {message}
        </div>
      )}

      {/* Clean Summary Banner */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm mb-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="relative h-16 w-16 rounded-2xl bg-gradient-to-br from-[#2767B5] to-[#1AA097] text-white flex items-center justify-center text-xl font-bold overflow-hidden shrink-0">
              {form.avatar_url ? (
                <img src={form.avatar_url} alt={form.full_name} className="h-full w-full object-cover" />
              ) : (
                form.full_name?.slice(0, 2).toUpperCase() || 'SB'
              )}
              <label
                title="Change photo"
                className="absolute inset-0 bg-black/40 opacity-0 hover:opacity-100 flex items-center justify-center cursor-pointer transition-opacity no-print"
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
            <div>
              <h2 className="text-lg font-bold text-[#12203A]">{form.full_name || 'Your Name'}</h2>
              <p className="text-sm text-slate-600">{form.headline || 'Add a short headline about your focus'}</p>
              <div className="flex flex-wrap gap-3 text-xs text-slate-500 mt-1">
                {form.institution_name && <span>{form.institution_name}</span>}
                {form.location && <span>{form.location}</span>}
                {form.github_url && (
                  <a href={form.github_url} target="_blank" rel="noreferrer" className="text-[#2767B5] inline-flex items-center gap-1 hover:underline">
                    <Github className="h-3.5 w-3.5" /> GitHub
                  </a>
                )}
                {form.linkedin_url && (
                  <a href={form.linkedin_url} target="_blank" rel="noreferrer" className="text-[#2767B5] inline-flex items-center gap-1 hover:underline">
                    <Linkedin className="h-3.5 w-3.5" /> LinkedIn
                  </a>
                )}
                {form.portfolio_url && (
                  <a href={form.portfolio_url} target="_blank" rel="noreferrer" className="text-[#1AA097] inline-flex items-center gap-1 hover:underline">
                    <Globe className="h-3.5 w-3.5" /> Website
                  </a>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-col items-start sm:items-end gap-1.5 no-print">
            <div className="text-xs font-semibold text-slate-500">
              Profile Completion: <span className="text-[#12203A] font-bold">{completionPct}%</span>
            </div>
            <div className="w-44 bg-slate-100 rounded-full h-2 overflow-hidden">
              <div
                className="bg-[#1AA097] h-2 rounded-full"
                style={{ width: `${completionPct}%` }}
              />
            </div>
            <button
              type="button"
              onClick={() => setShowChecklist((v) => !v)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#2767B5] hover:underline"
            >
              {showChecklist ? 'Hide checklist' : 'See what is missing'}
              {showChecklist ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>

        {showChecklist && (
          <div className="mt-5 pt-4 border-t border-slate-100 no-print">
            <ProfileCompletionCard percentage={completionPct} checklist={checklist} />
          </div>
        )}
      </div>

      {/* Sub-tabs inside Personal Profile */}
      <div className="flex gap-2 mb-5 no-print">
        <button
          onClick={() => setTab('about')}
          className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors ${
            tab === 'about' ? 'bg-[#12203A] text-white' : 'bg-white border border-slate-200 text-slate-600'
          }`}
        >
          About &amp; Links
        </button>
        <button
          onClick={() => setTab('privacy')}
          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold transition-colors ${
            tab === 'privacy' ? 'bg-[#12203A] text-white' : 'bg-white border border-slate-200 text-slate-600'
          }`}
        >
          <Lock className="h-3.5 w-3.5" /> Privacy Controls
        </button>
        <button
          onClick={() => setTab('history')}
          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold transition-colors ${
            tab === 'history' ? 'bg-[#12203A] text-white' : 'bg-white border border-slate-200 text-slate-600'
          }`}
        >
          <History className="h-3.5 w-3.5" /> Edit History ({history.length})
        </button>
      </div>

      {tab === 'about' && (
        <form onSubmit={handleSaveProfile} className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-6">
          <div>
            <h3 className="text-sm font-bold text-[#12203A] mb-3">1. Contact &amp; Identity</h3>
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Full Name</label>
                <input
                  value={form.full_name}
                  onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Email Address</label>
                <input
                  disabled
                  value={form.email}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Phone Number</label>
                <input
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  placeholder="+91 98765 43210"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">City / Location</label>
                <input
                  value={form.location}
                  onChange={(e) => setForm({ ...form, location: e.target.value })}
                  placeholder="Bengaluru, India"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                />
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100">
            <h3 className="text-sm font-bold text-[#12203A] mb-3">2. Headline &amp; Bio</h3>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Headline</label>
                <input
                  value={form.headline}
                  onChange={(e) => setForm({ ...form, headline: e.target.value })}
                  placeholder="e.g. Final-Year CS Student · React & Node.js Developer"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Career Summary</label>
                <textarea
                  rows={2}
                  value={form.career_goals}
                  onChange={(e) => setForm({ ...form, career_goals: e.target.value })}
                  placeholder="Write 1–2 sentences about the roles and problems you enjoy..."
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Key Interests (comma separated)</label>
                <input
                  value={interestsInput}
                  onChange={(e) => setInterestsInput(e.target.value)}
                  placeholder="Full-Stack Web, Cloud Infrastructure, Applied AI"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                />
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100">
            <h3 className="text-sm font-bold text-[#12203A] mb-3">3. Primary College &amp; Social Links</h3>
            <div className="grid sm:grid-cols-3 gap-3 mb-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">College / University</label>
                <input
                  value={form.institution_name}
                  onChange={(e) => setForm({ ...form, institution_name: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Degree &amp; Branch</label>
                <input
                  value={form.education}
                  onChange={(e) => setForm({ ...form, education: e.target.value })}
                  placeholder="B.Tech Computer Science"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Graduation Year</label>
                <input
                  type="number"
                  value={form.graduation_year}
                  onChange={(e) => setForm({ ...form, graduation_year: Number(e.target.value) })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="grid sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">GitHub URL</label>
                <input
                  value={form.github_url}
                  onChange={(e) => setForm({ ...form, github_url: e.target.value })}
                  placeholder="https://github.com/username"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">LinkedIn URL</label>
                <input
                  value={form.linkedin_url}
                  onChange={(e) => setForm({ ...form, linkedin_url: e.target.value })}
                  placeholder="https://linkedin.com/in/username"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Portfolio Website</label>
                <input
                  value={form.portfolio_url}
                  onChange={(e) => setForm({ ...form, portfolio_url: e.target.value })}
                  placeholder="https://myportfolio.dev"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
          </div>

          <button
            type="submit"
            className="inline-flex items-center gap-2 rounded-xl bg-[#2767B5] hover:bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white no-print"
          >
            <Save className="h-4 w-4" /> Save Changes
          </button>
        </form>
      )}

      {tab === 'privacy' && (
        <form onSubmit={handleSaveProfile} className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm max-w-2xl space-y-5">
          <div>
            <label className="block text-sm font-bold text-[#12203A] mb-1.5">Who can view your SkillBridge profile?</label>
            <select
              value={form.portfolio_visibility}
              onChange={(e) =>
                setForm({
                  ...form,
                  portfolio_visibility: e.target.value as ProfileData['portfolio_visibility'],
                })
              }
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white"
            >
              <option value="private">Private — Only you &amp; your university</option>
              <option value="applied_recruiters">Jobs You Applied To — Only employers you apply to</option>
              <option value="recruiters">Public to Verified Recruiters</option>
            </select>
          </div>

          <div className="pt-3 border-t border-slate-100 space-y-2">
            <div className="text-sm font-bold text-[#12203A] mb-2">Choose what recruiters can see</div>
            {(
              [
                ['showEmail', 'Show my email address'],
                ['showPhone', 'Show my phone number'],
                ['showCgpa', 'Show my CGPA / grades'],
                ['showBacklogs', 'Include backlogs disclosure'],
                ['showLinkedin', 'Show my LinkedIn profile'],
                ['showGithub', 'Show my GitHub repositories'],
                ['showPortfolio', 'Show my personal website'],
                ['showDocuments', 'Allow viewing uploaded resumes & certificates'],
              ] as Array<[keyof VisibilitySettings, string]>
            ).map(([key, label]) => (
              <label key={key} className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200/70 text-sm text-slate-700 cursor-pointer">
                <span>{label}</span>
                <input
                  type="checkbox"
                  checked={Boolean(form.visibility_settings[key])}
                  onChange={() => toggleVis(key)}
                  className="h-4 w-4 rounded border-slate-300 text-[#2767B5]"
                />
              </label>
            ))}
          </div>

          <button
            type="submit"
            className="inline-flex items-center gap-2 rounded-xl bg-[#2767B5] hover:bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white"
          >
            <Save className="h-4 w-4" /> Save Privacy Settings
          </button>
        </form>
      )}

      {tab === 'history' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm max-w-2xl">
          <h3 className="text-sm font-bold text-[#12203A] mb-4">Recent Profile Updates</h3>
          {history.length === 0 ? (
            <p className="text-sm text-slate-500">No changes logged yet. Any updates you save will appear here.</p>
          ) : (
            <div className="space-y-3">
              {history.map((h) => (
                <div key={h.id} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/70 text-sm flex items-center justify-between gap-4">
                  <span className="font-medium text-[#12203A]">{h.summary}</span>
                  <span className="text-xs text-slate-500 shrink-0">
                    {new Date(h.created_at).toLocaleDateString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </DashboardLayout>
  );
}
