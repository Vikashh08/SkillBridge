import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BarChart3, Briefcase, PlusCircle, Users } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { apiRequest } from '../../api/client';
import { DashboardLayout } from '../../components/DashboardLayout';
import type { JobPosting } from '../../types';

interface IndustryAnalytics {
  applicationFunnel: Array<{ status: string; count: number }>;
  shortlistStats: Array<{ decision: string; count: number }>;
  matchScoreDistribution: Array<{ bucket: string; count: number }>;
  frequentlyMissingSkills: Array<{ skill_name: string; external_id: string; missing_count: number }>;
}

export function IndustryDashboardPage() {
  const [jobs, setJobs] = useState<JobPosting[]>([]);
  const [analytics, setAnalytics] = useState<IndustryAnalytics | null>(null);

  useEffect(() => {
    apiRequest<{ jobs: JobPosting[] }>('/api/jobs/mine')
      .then((d) => setJobs(d.jobs))
      .catch(() => setJobs([]));
    apiRequest<IndustryAnalytics>('/api/analytics/industry')
      .then(setAnalytics)
      .catch(() => setAnalytics(null));
  }, []);

  const totalApplicants = jobs.reduce((sum, j) => sum + (j.applicant_count ?? 0), 0);
  const publishedCount = jobs.filter((j) => j.status === 'published').length;
  const shortlistedCount =
    analytics?.shortlistStats.reduce((sum, s) => sum + s.count, 0) ?? 0;

  return (
    <DashboardLayout
      title="Industry & Recruiter Portal"
      subtitle="Publish O*NET-mapped opportunities, track applicant analytics, and manage candidate shortlists"
    >
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5 mb-8">
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <div className="text-xs font-medium text-slate-500 flex items-center justify-between">
            <span>Active Postings</span>
            <Briefcase className="h-4 w-4 text-[#2767B5]" />
          </div>
          <div className="text-3xl font-bold text-[#12203A] mt-2">{publishedCount}</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <div className="text-xs font-medium text-slate-500 flex items-center justify-between">
            <span>Total Applications</span>
            <Users className="h-4 w-4 text-[#1AA097]" />
          </div>
          <div className="text-3xl font-bold text-[#12203A] mt-2">{totalApplicants}</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <div className="text-xs font-medium text-slate-500 flex items-center justify-between">
            <span>Shortlisted Candidates</span>
            <BarChart3 className="h-4 w-4 text-[#2767B5]" />
          </div>
          <div className="text-3xl font-bold text-[#1AA097] mt-2">{shortlistedCount}</div>
        </div>
        <div className="bg-[#12203A] text-white rounded-xl p-5 shadow-sm flex flex-col justify-between">
          <div className="text-sm font-semibold">Post Job, Internship, or Guest Lecture</div>
          <Link
            to="/industry/jobs"
            className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-[#1AA097] hover:underline"
          >
            <PlusCircle className="h-4 w-4" /> Manage Postings &amp; Shortlists →
          </Link>
        </div>
      </div>

      {/* Phase 2 Recruiter Analytics */}
      <div className="grid lg:grid-cols-12 gap-6 mb-8">
        <div className="lg:col-span-6 bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <h2 className="font-bold text-[#12203A] mb-1">Applicant Match Score Distribution</h2>
          <p className="text-xs text-slate-500 mb-4">
            Distribution of O*NET skill-match scores across applications to your postings.
          </p>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics?.matchScoreDistribution ?? []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="bucket" tick={{ fontSize: 12 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="count" name="Applicants" fill="#2767B5" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-6 bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <h2 className="font-bold text-[#12203A] mb-1">Frequently Missing Applicant Skills</h2>
          <p className="text-xs text-slate-500 mb-4">
            Required O*NET skills most frequently unconfirmed across applicants to your roles.
          </p>
          <div className="space-y-2.5">
            {analytics?.frequentlyMissingSkills.map((sk) => (
              <div
                key={sk.external_id}
                className="flex items-center justify-between p-3 rounded-lg bg-[#F1F5F9] border border-slate-200 text-xs"
              >
                <div>
                  <span className="font-semibold text-[#12203A]">{sk.skill_name}</span>{' '}
                  <span className="text-slate-500">(O*NET {sk.external_id})</span>
                </div>
                <span className="rounded-full bg-amber-100 text-amber-800 px-2.5 py-0.5 font-semibold">
                  {sk.missing_count} applicant(s)
                </span>
              </div>
            ))}
            {(!analytics || analytics.frequentlyMissingSkills.length === 0) && (
              <p className="text-xs text-slate-500">No missing-skill trend data recorded yet.</p>
            )}
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
        <h2 className="font-bold text-[#12203A] mb-4">Your Organization&apos;s Opportunities</h2>
        <div className="space-y-3">
          {jobs.map((job) => (
            <div
              key={job.id}
              className="p-4 rounded-lg bg-[#F1F5F9] border border-slate-200 flex items-center justify-between gap-4"
            >
              <div>
                <div className="font-semibold text-[#12203A]">{job.title}</div>
                <div className="text-xs text-slate-600 mt-0.5 capitalize">
                  {job.opportunity_type.replace('_', ' ')} · {job.status} · {job.applicant_count ?? 0} applicant(s)
                </div>
              </div>
              <Link
                to="/industry/jobs"
                className="rounded-lg bg-[#2767B5] px-3 py-1.5 text-xs font-semibold text-white"
              >
                Inspect Candidates
              </Link>
            </div>
          ))}
        </div>
      </div>
    </DashboardLayout>
  );
}
