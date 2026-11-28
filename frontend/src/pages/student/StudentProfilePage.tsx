import React, { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import { apiRequest } from '../../api/client';
import { DashboardLayout } from '../../components/DashboardLayout';

interface ProfileData {
  full_name: string;
  email: string;
  education: string;
  department: string;
  program: string;
  graduation_year: number;
  interests: string[];
  career_goals: string;
  headline: string;
  portfolio_visibility: 'private' | 'applied_recruiters' | 'recruiters';
}

export function StudentProfilePage() {
  const [form, setForm] = useState<ProfileData>({
    full_name: '',
    email: '',
    education: '',
    department: '',
    program: '',
    graduation_year: 2027,
    interests: [],
    career_goals: '',
    headline: '',
    portfolio_visibility: 'applied_recruiters',
  });
  const [interestsInput, setInterestsInput] = useState('');
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<{ profile: ProfileData }>('/api/students/me').then((d) => {
      if (d.profile) {
        setForm({
          ...d.profile,
          education: d.profile.education ?? '',
          department: d.profile.department ?? '',
          program: d.profile.program ?? '',
          graduation_year: d.profile.graduation_year ?? 2027,
          interests: d.profile.interests ?? [],
          career_goals: d.profile.career_goals ?? '',
          headline: d.profile.headline ?? '',
          portfolio_visibility: d.profile.portfolio_visibility ?? 'applied_recruiters',
        });
        setInterestsInput((d.profile.interests ?? []).join(', '));
      }
    });
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    await apiRequest('/api/students/me', {
      method: 'PATCH',
      body: JSON.stringify({
        fullName: form.full_name,
        education: form.education,
        department: form.department,
        program: form.program,
        graduationYear: Number(form.graduation_year),
        interests: interestsInput
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        careerGoals: form.career_goals,
        headline: form.headline,
        portfolioVisibility: form.portfolio_visibility,
      }),
    });
    setMessage('Profile and privacy settings saved.');
  };

  return (
    <DashboardLayout
      title="My Profile & Privacy Controls"
      subtitle="Manage your academic background, career goals, and recruiter portfolio access"
    >
      <form
        onSubmit={handleSave}
        className="max-w-3xl bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-5"
      >
        {message && (
          <div className="rounded-lg bg-[#1AA097]/15 border border-[#1AA097]/30 px-4 py-2.5 text-sm text-[#12203A] font-medium">
            {message}
          </div>
        )}

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Full Name</label>
            <input
              value={form.full_name}
              onChange={(e) => setForm({ ...form, full_name: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Email</label>
            <input
              disabled
              value={form.email}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-500"
            />
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Profile Headline</label>
          <input
            value={form.headline}
            onChange={(e) => setForm({ ...form, headline: e.target.value })}
            placeholder="e.g., CS Senior · Full-Stack TypeScript & PostgreSQL"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <div className="grid sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Education</label>
            <input
              value={form.education}
              onChange={(e) => setForm({ ...form, education: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Department</label>
            <input
              value={form.department}
              onChange={(e) => setForm({ ...form, department: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Graduation Year</label>
            <input
              type="number"
              value={form.graduation_year}
              onChange={(e) => setForm({ ...form, graduation_year: Number(e.target.value) })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">
            Interests (comma-separated)
          </label>
          <input
            value={interestsInput}
            onChange={(e) => setInterestsInput(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Career Goals</label>
          <textarea
            rows={3}
            value={form.career_goals}
            onChange={(e) => setForm({ ...form, career_goals: e.target.value })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <div className="pt-2 border-t border-slate-200">
          <label className="block text-sm font-semibold text-[#12203A] mb-1">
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
            <option value="applied_recruiters">
              Applied Recruiters Only — Recruiters at companies where you applied
            </option>
            <option value="recruiters">All Verified Recruiters — Discoverable in candidate search</option>
          </select>
        </div>

        <button
          type="submit"
          className="inline-flex items-center gap-2 rounded-lg bg-[#2767B5] hover:bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white"
        >
          <Save className="h-4 w-4" /> Save Profile
        </button>
      </form>
    </DashboardLayout>
  );
}
