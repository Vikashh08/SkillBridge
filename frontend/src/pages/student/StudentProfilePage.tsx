import React, { useCallback, useEffect, useState } from 'react';
import { GraduationCap, Plus, Printer, Save, Target, Trash2 } from 'lucide-react';
import { apiRequest } from '../../api/client';
import { DashboardLayout } from '../../components/DashboardLayout';

interface ProfileData {
  full_name: string;
  email: string;
  phone: string;
  location: string;
  linkedin_url: string;
  github_url: string;
  portfolio_url: string;
  education: string;
  department: string;
  program: string;
  graduation_year: number;
  interests: string[];
  career_goals: string;
  headline: string;
  portfolio_visibility: 'private' | 'applied_recruiters' | 'recruiters';
}

interface EducationRecord {
  id: string;
  institution_name: string;
  degree: string;
  branch: string | null;
  start_year: number | null;
  graduation_year: number | null;
  current_semester: number | null;
  cgpa: number | null;
}

export function StudentProfilePage() {
  const [form, setForm] = useState<ProfileData>({
    full_name: '',
    email: '',
    phone: '',
    location: '',
    linkedin_url: '',
    github_url: '',
    portfolio_url: '',
    education: '',
    department: '',
    program: '',
    graduation_year: 2027,
    interests: [],
    career_goals: '',
    headline: '',
    portfolio_visibility: 'applied_recruiters',
  });
  const [completionPct, setCompletionPct] = useState(0);
  const [interestsInput, setInterestsInput] = useState('');
  const [educationRecords, setEducationRecords] = useState<EducationRecord[]>([]);
  const [message, setMessage] = useState<string | null>(null);

  // New education form
  const [instName, setInstName] = useState('');
  const [degree, setDegree] = useState('');
  const [branch, setBranch] = useState('');
  const [gradYear, setGradYear] = useState(2027);
  const [semester, setSemester] = useState(7);
  const [cgpa, setCgpa] = useState('8.5');

  // Career preferences
  const [targetRoles, setTargetRoles] = useState('');
  const [preferredIndustries, setPreferredIndustries] = useState('');
  const [preferredLocations, setPreferredLocations] = useState('');
  const [workPreference, setWorkPreference] = useState<'onsite' | 'hybrid' | 'remote' | 'flexible'>('hybrid');
  const [employmentTypes, setEmploymentTypes] = useState('Internship, Full-Time');

  const loadAll = useCallback(async () => {
    const [pRes, eRes, cRes] = await Promise.all([
      apiRequest<{ profile: ProfileData; profileCompletionPct: number }>('/api/students/me'),
      apiRequest<{ educationRecords: EducationRecord[] }>('/api/students/me/education'),
      apiRequest<{
        preferences: {
          target_roles: string[];
          preferred_industries: string[];
          preferred_locations: string[];
          work_preference: 'onsite' | 'hybrid' | 'remote' | 'flexible';
          employment_types: string[];
        };
      }>('/api/students/me/career-preferences'),
    ]);

    if (pRes.profile) {
      setForm({
        ...pRes.profile,
        phone: pRes.profile.phone ?? '',
        location: pRes.profile.location ?? '',
        linkedin_url: pRes.profile.linkedin_url ?? '',
        github_url: pRes.profile.github_url ?? '',
        portfolio_url: pRes.profile.portfolio_url ?? '',
        education: pRes.profile.education ?? '',
        department: pRes.profile.department ?? '',
        program: pRes.profile.program ?? '',
        graduation_year: pRes.profile.graduation_year ?? 2027,
        interests: pRes.profile.interests ?? [],
        career_goals: pRes.profile.career_goals ?? '',
        headline: pRes.profile.headline ?? '',
        portfolio_visibility: pRes.profile.portfolio_visibility ?? 'applied_recruiters',
      });
      setInterestsInput((pRes.profile.interests ?? []).join(', '));
      setCompletionPct(pRes.profileCompletionPct ?? 0);
    }
    setEducationRecords(eRes.educationRecords);
    if (cRes.preferences) {
      setTargetRoles((cRes.preferences.target_roles ?? []).join(', '));
      setPreferredIndustries((cRes.preferences.preferred_industries ?? []).join(', '));
      setPreferredLocations((cRes.preferences.preferred_locations ?? []).join(', '));
      setWorkPreference(cRes.preferences.work_preference ?? 'hybrid');
      setEmploymentTypes((cRes.preferences.employment_types ?? []).join(', '));
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    const res = await apiRequest<{ profileCompletionPct: number }>('/api/students/me/profile', {
      method: 'PUT',
      body: JSON.stringify({
        fullName: form.full_name,
        phone: form.phone,
        location: form.location,
        linkedinUrl: form.linkedin_url,
        githubUrl: form.github_url,
        portfolioUrl: form.portfolio_url,
        education: form.education,
        department: form.department,
        program: form.program,
        graduationYear: Number(form.graduation_year),
        interests: interestsInput.split(',').map((s) => s.trim()).filter(Boolean),
        careerGoals: form.career_goals,
        headline: form.headline,
        portfolioVisibility: form.portfolio_visibility,
      }),
    });
    setCompletionPct(res.profileCompletionPct);
    setMessage('Profile and privacy settings saved.');
  };

  const handleAddEducation = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest('/api/students/me/education', {
      method: 'POST',
      body: JSON.stringify({
        institutionName: instName,
        degree,
        branch: branch || undefined,
        graduationYear: Number(gradYear),
        currentSemester: Number(semester),
        cgpa: cgpa ? Number(cgpa) : undefined,
      }),
    });
    setInstName('');
    setDegree('');
    setBranch('');
    await loadAll();
  };

  const handleDeleteEducation = async (id: string) => {
    await apiRequest(`/api/students/me/education/${id}`, { method: 'DELETE' });
    await loadAll();
  };

  const handleSavePreferences = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest('/api/students/me/career-preferences', {
      method: 'PUT',
      body: JSON.stringify({
        targetRoles: targetRoles.split(',').map((s) => s.trim()).filter(Boolean),
        preferredIndustries: preferredIndustries.split(',').map((s) => s.trim()).filter(Boolean),
        preferredLocations: preferredLocations.split(',').map((s) => s.trim()).filter(Boolean),
        workPreference,
        employmentTypes: employmentTypes.split(',').map((s) => s.trim()).filter(Boolean),
      }),
    });
    setMessage('Career preferences updated.');
    await loadAll();
  };

  return (
    <DashboardLayout
      title="My Profile, Academics & Career Preferences"
      subtitle={`Profile completion: ${completionPct}% · Manage personal links, education history, career targets, and privacy controls`}
    >
      {message && (
        <div className="mb-6 rounded-lg bg-[#1AA097]/15 border border-[#1AA097]/30 px-4 py-2.5 text-sm text-[#12203A] font-medium">
          {message}
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Profile Form */}
        <form
          onSubmit={handleSaveProfile}
          className="lg:col-span-7 bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-4"
        >
          <h2 className="font-bold text-[#12203A]">Personal &amp; Public Links</h2>
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
              <input
                value={form.full_name}
                onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
              <input
                disabled
                value={form.email}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Phone</label>
              <input
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="+1-555-0199"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Location</label>
              <input
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
                placeholder="Austin, TX"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Headline</label>
            <input
              value={form.headline}
              onChange={(e) => setForm({ ...form, headline: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="grid sm:grid-cols-3 gap-3">
            <input
              value={form.linkedin_url}
              onChange={(e) => setForm({ ...form, linkedin_url: e.target.value })}
              placeholder="LinkedIn URL"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              value={form.github_url}
              onChange={(e) => setForm({ ...form, github_url: e.target.value })}
              placeholder="GitHub URL"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              value={form.portfolio_url}
              onChange={(e) => setForm({ ...form, portfolio_url: e.target.value })}
              placeholder="Portfolio URL"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="grid sm:grid-cols-3 gap-3">
            <input
              value={form.education}
              onChange={(e) => setForm({ ...form, education: e.target.value })}
              placeholder="Primary Degree"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              value={form.department}
              onChange={(e) => setForm({ ...form, department: e.target.value })}
              placeholder="Department"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="number"
              value={form.graduation_year}
              onChange={(e) => setForm({ ...form, graduation_year: Number(e.target.value) })}
              placeholder="Graduation Year"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <input
            value={interestsInput}
            onChange={(e) => setInterestsInput(e.target.value)}
            placeholder="Interests (comma-separated)"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />

          <textarea
            rows={2}
            value={form.career_goals}
            onChange={(e) => setForm({ ...form, career_goals: e.target.value })}
            placeholder="Career goals summary..."
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />

          <div className="pt-2 border-t border-slate-200">
            <label className="block text-xs font-semibold text-[#12203A] mb-1">
              Portfolio &amp; Document Privacy Control
            </label>
            <select
              value={form.portfolio_visibility}
              onChange={(e) =>
                setForm({
                  ...form,
                  portfolio_visibility: e.target.value as ProfileData['portfolio_visibility'],
                })
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="private">Private — Only visible to you and institution administrators</option>
              <option value="applied_recruiters">Applied Recruiters Only</option>
              <option value="recruiters">All Verified Recruiters</option>
            </select>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-lg bg-[#2767B5] hover:bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white"
            >
              <Save className="h-4 w-4" /> Save Profile
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-4 py-2.5 text-sm font-semibold text-[#12203A]"
            >
              <Printer className="h-4 w-4" /> Preview / Export PDF
            </button>
          </div>
        </form>

        {/* Right Column: Academic Records + Career Preferences */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
            <h2 className="font-bold text-[#12203A] flex items-center gap-2">
              <GraduationCap className="h-4 w-4 text-[#1AA097]" /> Academic Details ({educationRecords.length})
            </h2>
            <div className="space-y-2.5">
              {educationRecords.map((ed) => (
                <div
                  key={ed.id}
                  className="p-3 rounded-lg bg-[#F1F5F9] border border-slate-200 flex items-start justify-between gap-2 text-xs"
                >
                  <div>
                    <div className="font-semibold text-[#12203A]">
                      {ed.degree} {ed.branch ? `— ${ed.branch}` : ''}
                    </div>
                    <div className="text-slate-600">{ed.institution_name}</div>
                    <div className="text-slate-500 mt-0.5">
                      Grad: {ed.graduation_year ?? '—'} · Sem: {ed.current_semester ?? '—'} · CGPA: {ed.cgpa ?? '—'}
                    </div>
                  </div>
                  <button
                    onClick={() => void handleDeleteEducation(ed.id)}
                    className="text-slate-400 hover:text-red-600 p-1"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>

            <form onSubmit={handleAddEducation} className="pt-3 border-t border-slate-200 space-y-2">
              <div className="text-xs font-semibold text-[#12203A]">Add Education Record</div>
              <input
                required
                value={instName}
                onChange={(e) => setInstName(e.target.value)}
                placeholder="College / University"
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  required
                  value={degree}
                  onChange={(e) => setDegree(e.target.value)}
                  placeholder="Degree (B.Tech / B.S.)"
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                />
                <input
                  value={branch}
                  onChange={(e) => setBranch(e.target.value)}
                  placeholder="Branch"
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="number"
                  value={gradYear}
                  onChange={(e) => setGradYear(Number(e.target.value))}
                  placeholder="Grad Year"
                  className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                />
                <input
                  type="number"
                  value={semester}
                  onChange={(e) => setSemester(Number(e.target.value))}
                  placeholder="Semester"
                  className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                />
                <input
                  value={cgpa}
                  onChange={(e) => setCgpa(e.target.value)}
                  placeholder="CGPA"
                  className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                />
              </div>
              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-1 rounded-lg bg-[#12203A] text-white py-2 text-xs font-semibold"
              >
                <Plus className="h-3.5 w-3.5" /> Add Education
              </button>
            </form>
          </div>

          <form
            onSubmit={handleSavePreferences}
            className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-3"
          >
            <h2 className="font-bold text-[#12203A] flex items-center gap-2">
              <Target className="h-4 w-4 text-[#2767B5]" /> Career Preferences
            </h2>
            <input
              value={targetRoles}
              onChange={(e) => setTargetRoles(e.target.value)}
              placeholder="Target Roles (Full-Stack Developer, Backend Engineer)"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
            <input
              value={preferredIndustries}
              onChange={(e) => setPreferredIndustries(e.target.value)}
              placeholder="Preferred Industries (Cloud Software, FinTech)"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
            <input
              value={preferredLocations}
              onChange={(e) => setPreferredLocations(e.target.value)}
              placeholder="Preferred Locations (Austin, TX, Remote)"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={workPreference}
                onChange={(e) => setWorkPreference(e.target.value as typeof workPreference)}
                className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs bg-white"
              >
                <option value="hybrid">Hybrid</option>
                <option value="remote">Remote</option>
                <option value="onsite">Onsite</option>
                <option value="flexible">Flexible</option>
              </select>
              <input
                value={employmentTypes}
                onChange={(e) => setEmploymentTypes(e.target.value)}
                placeholder="Internship, Full-Time"
                className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
              />
            </div>
            <button
              type="submit"
              className="w-full rounded-lg bg-[#1AA097] hover:bg-teal-700 text-white py-2 text-xs font-semibold"
            >
              Save Career Preferences
            </button>
          </form>
        </div>
      </div>
    </DashboardLayout>
  );
}
