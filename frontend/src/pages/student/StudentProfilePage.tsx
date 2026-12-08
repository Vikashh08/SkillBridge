import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Camera,
  Edit3,
  Eye,
  FolderGit2,
  Github,
  Globe,
  GraduationCap,
  Linkedin,
  MapPin,
  Printer,
  Sparkles,
} from 'lucide-react';
import { apiRequest } from '../../api/client';
import { DashboardLayout } from '../../components/DashboardLayout';
import { SlideDrawer } from '../../components/student/SlideDrawer';
import { StudentHubTabs } from '../../components/student/StudentHubTabs';
import {
  ProfilePreviewModal,
  type RecruiterPreviewData,
} from '../../components/student/ProfilePreviewModal';
import { ProficiencyBadge } from '../../components/student/SkillBadges';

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
  graduation_year: number;
  current_semester: number;
  cgpa: number | '';
  interests: string[];
  career_goals: string;
  headline: string;
}

interface SkillPreview {
  id: string;
  skill_name: string;
  proficiency: string;
}

interface ProjectPreview {
  id: string;
  title: string;
  category: string;
  description: string;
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
    graduation_year: 2027,
    current_semester: 6,
    cgpa: '',
    interests: [],
    career_goals: '',
    headline: '',
  });
  const [completionPct, setCompletionPct] = useState(0);
  const [skills, setSkills] = useState<SkillPreview[]>([]);
  const [projects, setProjects] = useState<ProjectPreview[]>([]);
  const [interestsInput, setInterestsInput] = useState('');

  const [editDrawerOpen, setEditDrawerOpen] = useState(false);
  const [previewData, setPreviewData] = useState<RecruiterPreviewData | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    const [pRes, skRes, prRes] = await Promise.all([
      apiRequest<{ profile: ProfileData; profileCompletionPct: number }>('/api/students/me'),
      apiRequest<{ skills: SkillPreview[] }>('/api/students/me/skills'),
      apiRequest<{ projects: ProjectPreview[] }>('/api/students/me/projects'),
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
        graduation_year: pRes.profile.graduation_year ?? 2027,
        current_semester: pRes.profile.current_semester ?? 6,
        cgpa: pRes.profile.cgpa ?? '',
        interests: pRes.profile.interests ?? [],
        career_goals: pRes.profile.career_goals ?? '',
        headline: pRes.profile.headline ?? '',
      });
      setInterestsInput((pRes.profile.interests ?? []).join(', '));
      setCompletionPct(pRes.profileCompletionPct ?? 0);
    }
    setSkills(skRes.skills);
    setProjects(prRes.projects);
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handlePhotoFile = (file: File | null) => {
    if (!file || file.size > 100000) return;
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
    const res = await apiRequest<{ profileCompletionPct: number }>('/api/students/me/profile', {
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
        graduationYear: Number(form.graduation_year),
        currentSemester: form.current_semester ? Number(form.current_semester) : null,
        cgpa: form.cgpa !== '' ? Number(form.cgpa) : null,
        interests: interestsInput.split(',').map((s) => s.trim()).filter(Boolean),
        careerGoals: form.career_goals,
        headline: form.headline,
      }),
    });
    setCompletionPct(res.profileCompletionPct);
    setEditDrawerOpen(false);
    setMessage('Profile saved.');
  };

  const openRecruiterPreview = async () => {
    const res = await apiRequest<RecruiterPreviewData>('/api/students/me/profile-preview');
    setPreviewData(res);
  };

  return (
    <DashboardLayout
      title="Profile"
      subtitle="Keep your personal info, education, and career goals up to date."
      actions={
        <>
          <button
            type="button"
            onClick={() => void openRecruiterPreview()}
            className="inline-flex items-center gap-2 rounded-full border border-slate-300 bg-white hover:bg-slate-50 px-4 py-2 text-xs font-semibold text-[#10243A]"
          >
            <Eye className="h-3.5 w-3.5" /> Preview
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-full border border-slate-300 bg-white hover:bg-slate-50 px-4 py-2 text-xs font-semibold text-[#10243A]"
          >
            <Printer className="h-3.5 w-3.5" /> PDF
          </button>
          <button
            type="button"
            onClick={() => setEditDrawerOpen(true)}
            className="inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold text-white"
            style={{ backgroundColor: 'var(--sb-primary)' }}
          >
            <Edit3 className="h-3.5 w-3.5" /> Edit Profile
          </button>
        </>
      }
    >
      <StudentHubTabs hub="profile" />
      <ProfilePreviewModal data={previewData} onClose={() => setPreviewData(null)} />

      {message && (
        <div className="mb-5 rounded-xl bg-teal-50 border border-teal-200 px-4 py-3 text-sm text-teal-800 font-medium no-print">
          {message}
        </div>
      )}

      {/* Clean Cover + Avatar Card */}
      <div className="sb-card overflow-hidden mb-6">
        <div
          className="h-24"
          style={{
            background: 'linear-gradient(120deg, var(--sb-sidebar), var(--sb-primary), var(--sb-accent))',
          }}
        />
        <div className="px-6 pb-6 -mt-10 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="flex flex-col sm:flex-row sm:items-end gap-4">
            <div className="relative h-20 w-20 rounded-2xl border-4 border-white bg-[#10243A] text-white flex items-center justify-center text-2xl font-bold overflow-hidden shadow-md shrink-0">
              {form.avatar_url ? (
                <img src={form.avatar_url} alt={form.full_name} className="h-full w-full object-cover" />
              ) : (
                form.full_name?.slice(0, 2).toUpperCase() || 'SB'
              )}
              <label className="absolute inset-0 bg-black/40 opacity-0 hover:opacity-100 flex items-center justify-center cursor-pointer transition-opacity no-print">
                <Camera className="h-5 w-5 text-white" />
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handlePhotoFile(e.target.files?.[0] ?? null)}
                />
              </label>
            </div>

            <div className="pt-2">
              <h2 className="text-xl font-bold text-[#10243A]">{form.full_name || 'Your Name'}</h2>
              <p className="text-sm text-slate-600">{form.headline || 'Add a short headline'}</p>
              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 mt-1.5">
                {form.education && (
                  <span>
                    {form.education} {form.institution_name ? `· ${form.institution_name}` : ''}
                  </span>
                )}
                {form.location && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5" /> {form.location}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-3 text-xs mt-2">
                {form.linkedin_url && (
                  <a href={form.linkedin_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold hover:underline" style={{ color: 'var(--sb-primary)' }}>
                    <Linkedin className="h-3.5 w-3.5" /> LinkedIn
                  </a>
                )}
                {form.github_url && (
                  <a href={form.github_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold hover:underline" style={{ color: 'var(--sb-primary)' }}>
                    <Github className="h-3.5 w-3.5" /> GitHub
                  </a>
                )}
                {form.portfolio_url && (
                  <a href={form.portfolio_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold hover:underline" style={{ color: 'var(--sb-accent)' }}>
                    <Globe className="h-3.5 w-3.5" /> Portfolio
                  </a>
                )}
              </div>
            </div>
          </div>

          <div className="w-full sm:w-44 no-print">
            <div className="flex justify-between text-xs font-semibold text-slate-500 mb-1">
              <span>Completion</span>
              <span>{completionPct}%</span>
            </div>
            <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
              <div
                className="h-2 rounded-full"
                style={{ width: `${completionPct}%`, backgroundColor: 'var(--sb-accent)' }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Spacious 2-Column Showcase */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 space-y-6">
          <div className="sb-card p-6 space-y-3">
            <h3 className="font-bold text-[#10243A]">About</h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              {form.career_goals || 'Share what roles and technologies excite you most.'}
            </p>
            {form.interests?.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {form.interests.map((int) => (
                  <span key={int} className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700">
                    {int}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="sb-card p-6 space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-[#10243A] flex items-center gap-2">
                <GraduationCap className="h-4 w-4 text-slate-500" /> Education
              </h3>
              <Link to="/student/academics" className="text-xs font-semibold hover:underline no-print" style={{ color: 'var(--sb-primary)' }}>
                Details →
              </Link>
            </div>
            <div className="text-sm font-semibold text-[#10243A]">{form.education || 'Degree not added'}</div>
            <div className="text-xs text-slate-500">
              {form.institution_name || 'University'} · Class of {form.graduation_year || '—'}
              {form.cgpa ? ` · CGPA ${form.cgpa}` : ''}
            </div>
          </div>
        </div>

        <div className="lg:col-span-7 space-y-6">
          <div className="sb-card p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-[#10243A] flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-teal-600" /> Top Skills
              </h3>
              <Link to="/student/skills" className="text-xs font-semibold hover:underline no-print" style={{ color: 'var(--sb-primary)' }}>
                Manage →
              </Link>
            </div>
            {skills.length === 0 ? (
              <p className="text-sm text-slate-500">No skills added yet.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {skills.slice(0, 10).map((s) => (
                  <div key={s.id} className="inline-flex items-center gap-2 rounded-full bg-slate-50 border border-slate-200/80 px-3 py-1.5 text-xs">
                    <span className="font-semibold text-[#10243A]">{s.skill_name}</span>
                    <ProficiencyBadge level={s.proficiency} />
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="sb-card p-6 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-[#10243A] flex items-center gap-2">
                <FolderGit2 className="h-4 w-4 text-slate-500" /> Featured Projects
              </h3>
              <Link to="/student/projects" className="text-xs font-semibold hover:underline no-print" style={{ color: 'var(--sb-primary)' }}>
                Portfolio →
              </Link>
            </div>
            {projects.length === 0 ? (
              <p className="text-sm text-slate-500">No projects showcased yet.</p>
            ) : (
              <div className="grid sm:grid-cols-2 gap-3">
                {projects.slice(0, 2).map((p) => (
                  <div key={p.id} className="p-4 rounded-xl bg-slate-50">
                    <div className="font-bold text-sm text-[#10243A]">{p.title}</div>
                    <div className="text-xs text-slate-500 mt-0.5">{p.category}</div>
                    <p className="text-xs text-slate-600 mt-1.5 line-clamp-2">{p.description}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Edit Profile Drawer */}
      <SlideDrawer
        open={editDrawerOpen}
        onClose={() => setEditDrawerOpen(false)}
        title="Edit Profile"
        subtitle="Update your basic details and links."
      >
        <form onSubmit={handleSaveProfile} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Full Name</label>
              <input value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">City</label>
              <input value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Headline</label>
            <input value={form.headline} onChange={(e) => setForm({ ...form, headline: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">About Me</label>
            <textarea rows={3} value={form.career_goals} onChange={(e) => setForm({ ...form, career_goals: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">College / University</label>
              <input value={form.institution_name} onChange={(e) => setForm({ ...form, institution_name: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Degree</label>
              <input value={form.education} onChange={(e) => setForm({ ...form, education: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Graduation Year</label>
              <input type="number" value={form.graduation_year} onChange={(e) => setForm({ ...form, graduation_year: Number(e.target.value) })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">CGPA</label>
              <input type="number" step="0.01" value={form.cgpa} onChange={(e) => setForm({ ...form, cgpa: e.target.value === '' ? '' : Number(e.target.value) })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
          </div>
          <input value={form.linkedin_url} onChange={(e) => setForm({ ...form, linkedin_url: e.target.value })} placeholder="LinkedIn URL" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          <input value={form.github_url} onChange={(e) => setForm({ ...form, github_url: e.target.value })} placeholder="GitHub URL" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          <input value={form.portfolio_url} onChange={(e) => setForm({ ...form, portfolio_url: e.target.value })} placeholder="Portfolio URL" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          <input value={interestsInput} onChange={(e) => setInterestsInput(e.target.value)} placeholder="Interests (comma-separated)" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          <button type="submit" className="w-full rounded-full py-2.5 text-sm font-semibold text-white" style={{ backgroundColor: 'var(--sb-primary)' }}>
            Save Profile
          </button>
        </form>
      </SlideDrawer>
    </DashboardLayout>
  );
}
