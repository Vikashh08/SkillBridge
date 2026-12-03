import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Award,
  BadgeCheck,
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
import {
  ProfilePreviewModal,
  type RecruiterPreviewData,
} from '../../components/student/ProfilePreviewModal';
import { ProficiencyBadge, VerificationTierBadge } from '../../components/student/SkillBadges';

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
  portfolio_visibility: 'private' | 'applied_recruiters' | 'recruiters';
}

interface SkillPreview {
  id: string;
  skill_name: string;
  proficiency: string;
  evidence_status: string;
}

interface ProjectPreview {
  id: string;
  title: string;
  category: string;
  description: string;
}

interface CertPreview {
  id: string;
  title: string;
  issuing_organization: string;
}

interface AchPreview {
  id: string;
  title: string;
  category: string;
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
    portfolio_visibility: 'applied_recruiters',
  });
  const [completionPct, setCompletionPct] = useState(0);
  const [skills, setSkills] = useState<SkillPreview[]>([]);
  const [projects, setProjects] = useState<ProjectPreview[]>([]);
  const [certs, setCerts] = useState<CertPreview[]>([]);
  const [achievements, setAchievements] = useState<AchPreview[]>([]);
  const [interestsInput, setInterestsInput] = useState('');

  const [editDrawerOpen, setEditDrawerOpen] = useState(false);
  const [previewData, setPreviewData] = useState<RecruiterPreviewData | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    const [pRes, skRes, prRes, certRes, achRes] = await Promise.all([
      apiRequest<{ profile: ProfileData; profileCompletionPct: number }>('/api/students/me'),
      apiRequest<{ skills: SkillPreview[] }>('/api/students/me/skills'),
      apiRequest<{ projects: ProjectPreview[] }>('/api/students/me/projects'),
      apiRequest<{ certifications: CertPreview[] }>('/api/students/me/certifications'),
      apiRequest<{ achievements: AchPreview[] }>('/api/students/me/achievements'),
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
        portfolio_visibility: pRes.profile.portfolio_visibility ?? 'applied_recruiters',
      });
      setInterestsInput((pRes.profile.interests ?? []).join(', '));
      setCompletionPct(pRes.profileCompletionPct ?? 0);
    }
    setSkills(skRes.skills);
    setProjects(prRes.projects);
    setCerts(certRes.certifications);
    setAchievements(achRes.achievements);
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
    setMessage('Profile updated.');
  };

  const openRecruiterPreview = async () => {
    const res = await apiRequest<RecruiterPreviewData>('/api/students/me/profile-preview');
    setPreviewData(res);
  };

  return (
    <DashboardLayout
      title="My Profile"
      subtitle="Showcase your academic summary, skills, recent projects, certificates, and public links."
      actions={
        <>
          <button
            type="button"
            onClick={() => setEditDrawerOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-[#176B87] hover:bg-[#16A6A1] px-4 py-2 text-xs font-semibold text-white"
          >
            <Edit3 className="h-4 w-4" /> Edit Profile
          </button>
          <button
            type="button"
            onClick={() => void openRecruiterPreview()}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-4 py-2 text-xs font-semibold text-[#10243A]"
          >
            <Eye className="h-4 w-4 text-[#176B87]" /> Preview Public Profile
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-xl bg-[#10243A] hover:bg-[#193554] px-4 py-2 text-xs font-semibold text-white"
          >
            <Printer className="h-4 w-4" /> Download Profile
          </button>
        </>
      }
    >
      <ProfilePreviewModal data={previewData} onClose={() => setPreviewData(null)} />

      {message && (
        <div className="mb-5 rounded-xl bg-teal-50 border border-teal-200 px-4 py-3 text-sm text-[#176B87] font-medium no-print">
          {message}
        </div>
      )}

      {/* Cover Banner + Avatar Card */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden mb-6">
        <div className="h-28 bg-gradient-to-r from-[#10243A] via-[#176B87] to-[#16A6A1]" />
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
              <h2 className="text-xl font-bold text-[#10243A]">{form.full_name || 'Student Name'}</h2>
              <p className="text-sm text-slate-600">{form.headline || 'Add your professional headline'}</p>
              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 mt-1.5">
                {form.education && (
                  <span>
                    {form.education} {form.institution_name ? `· ${form.institution_name}` : ''}{' '}
                    {form.graduation_year ? `(${form.graduation_year})` : ''}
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
                  <a href={form.linkedin_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-[#176B87] hover:underline">
                    <Linkedin className="h-3.5 w-3.5" /> LinkedIn
                  </a>
                )}
                {form.github_url && (
                  <a href={form.github_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-[#176B87] hover:underline">
                    <Github className="h-3.5 w-3.5" /> GitHub
                  </a>
                )}
                {form.portfolio_url && (
                  <a href={form.portfolio_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-[#16A6A1] hover:underline">
                    <Globe className="h-3.5 w-3.5" /> Portfolio
                  </a>
                )}
              </div>
            </div>
          </div>

          <div className="w-full sm:w-48 no-print">
            <div className="flex justify-between text-xs font-semibold text-slate-600 mb-1">
              <span>Profile Completion</span>
              <span>{completionPct}%</span>
            </div>
            <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
              <div className="bg-[#16A6A1] h-2 rounded-full" style={{ width: `${completionPct}%` }} />
            </div>
          </div>
        </div>
      </div>

      {/* Showcase Grid: About Me + Academics | Skills + Projects + Certs & Achievements */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
            <h3 className="font-bold text-[#10243A] mb-2">About Me</h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              {form.career_goals || 'Share your interests, strengths, and the type of work you are excited about.'}
            </p>
            {form.interests?.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-3">
                {form.interests.map((int) => (
                  <span key={int} className="rounded-full bg-[#F2F5F8] px-2.5 py-0.5 text-xs font-medium text-[#10243A]">
                    {int}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-[#10243A] flex items-center gap-2">
                <GraduationCap className="h-4 w-4 text-[#176B87]" /> Academic Details
              </h3>
              <Link to="/student/academics" className="text-xs font-semibold text-[#176B87] hover:underline no-print">
                Manage →
              </Link>
            </div>
            <div className="text-sm font-semibold text-[#10243A]">{form.education || 'Degree not set'}</div>
            <div className="text-xs text-slate-600">
              {form.institution_name || 'University'} · {form.department || 'Department'}
            </div>
            <div className="text-xs text-slate-500">
              Class of {form.graduation_year || '—'} · Sem {form.current_semester || '—'} · CGPA: {form.cgpa || '—'}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-[#10243A] flex items-center gap-2">
                <BadgeCheck className="h-4 w-4 text-[#16A6A1]" /> Certificates &amp; Achievements
              </h3>
              <Link to="/student/certifications" className="text-xs font-semibold text-[#176B87] hover:underline no-print">
                View All →
              </Link>
            </div>
            {certs.length === 0 && achievements.length === 0 ? (
              <p className="text-xs text-slate-500">No certificates or achievements added yet.</p>
            ) : (
              <div className="space-y-2 text-xs">
                {certs.slice(0, 3).map((c) => (
                  <div key={c.id} className="p-2.5 rounded-xl bg-[#F2F5F8] flex justify-between">
                    <span className="font-semibold text-[#10243A]">{c.title}</span>
                    <span className="text-slate-500">{c.issuing_organization}</span>
                  </div>
                ))}
                {achievements.slice(0, 2).map((a) => (
                  <div key={a.id} className="p-2.5 rounded-xl bg-[#F2F5F8] flex items-center justify-between">
                    <span className="font-semibold text-[#10243A] flex items-center gap-1.5">
                      <Award className="h-3.5 w-3.5 text-[#16A6A1]" /> {a.title}
                    </span>
                    <span className="capitalize text-slate-500">{a.category}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-7 space-y-6">
          <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-bold text-[#10243A] flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[#16A6A1]" /> Skills Preview ({skills.length})
              </h3>
              <Link to="/student/skills" className="text-xs font-semibold text-[#176B87] hover:underline no-print">
                Manage Skills →
              </Link>
            </div>
            {skills.length === 0 ? (
              <p className="text-sm text-slate-500">Add skills to display your capabilities here.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {skills.slice(0, 12).map((s) => (
                  <div key={s.id} className="p-2.5 rounded-xl bg-[#F2F5F8] border border-slate-200/80 flex items-center gap-2 text-xs">
                    <span className="font-bold text-[#10243A]">{s.skill_name}</span>
                    <ProficiencyBadge level={s.proficiency} />
                    <VerificationTierBadge tier={s.evidence_status} />
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-[#10243A] flex items-center gap-2">
                <FolderGit2 className="h-4 w-4 text-[#176B87]" /> Recent Projects ({projects.length})
              </h3>
              <Link to="/student/projects" className="text-xs font-semibold text-[#176B87] hover:underline no-print">
                Open Portfolio →
              </Link>
            </div>
            {projects.length === 0 ? (
              <p className="text-sm text-slate-500">No projects showcased yet.</p>
            ) : (
              <div className="grid sm:grid-cols-2 gap-3">
                {projects.slice(0, 4).map((p) => (
                  <div key={p.id} className="p-4 rounded-xl bg-[#F2F5F8] border border-slate-200/80">
                    <div className="font-bold text-sm text-[#10243A]">{p.title}</div>
                    <div className="text-[11px] font-semibold text-[#176B87] mt-0.5">{p.category}</div>
                    <p className="text-xs text-slate-600 mt-1.5 line-clamp-2">{p.description}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Edit Profile Slide-Over Drawer */}
      <SlideDrawer
        open={editDrawerOpen}
        onClose={() => setEditDrawerOpen(false)}
        title="Edit Profile Details"
        subtitle="Update your personal headline, academic summary, and public links."
      >
        <form onSubmit={handleSaveProfile} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
              <input
                value={form.full_name}
                onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Location</label>
              <input
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Headline</label>
            <input
              value={form.headline}
              onChange={(e) => setForm({ ...form, headline: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">About Me / Career Summary</label>
            <textarea
              rows={3}
              value={form.career_goals}
              onChange={(e) => setForm({ ...form, career_goals: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">College / University</label>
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
              <label className="block text-xs font-semibold text-slate-700 mb-1">CGPA</label>
              <input
                type="number"
                step="0.01"
                value={form.cgpa}
                onChange={(e) => setForm({ ...form, cgpa: e.target.value === '' ? '' : Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <input
            value={form.linkedin_url}
            onChange={(e) => setForm({ ...form, linkedin_url: e.target.value })}
            placeholder="LinkedIn URL"
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            value={form.github_url}
            onChange={(e) => setForm({ ...form, github_url: e.target.value })}
            placeholder="GitHub URL"
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            value={form.portfolio_url}
            onChange={(e) => setForm({ ...form, portfolio_url: e.target.value })}
            placeholder="Portfolio Website URL"
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            value={interestsInput}
            onChange={(e) => setInterestsInput(e.target.value)}
            placeholder="Interests (comma-separated)"
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />

          <button
            type="submit"
            className="w-full rounded-xl bg-[#176B87] hover:bg-[#16A6A1] py-2.5 text-sm font-semibold text-white"
          >
            Save Profile
          </button>
        </form>
      </SlideDrawer>
    </DashboardLayout>
  );
}
