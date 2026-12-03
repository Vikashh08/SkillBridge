import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Briefcase, MapPin, Search } from 'lucide-react';
import { apiRequest } from '../../api/client';
import { DashboardLayout } from '../../components/DashboardLayout';
import { StudentHubTabs } from '../../components/student/StudentHubTabs';
import type { JobPosting } from '../../types';

interface ApplicationRow {
  id: string;
  job_id: string;
  job_title: string;
  company_name: string;
  status: string;
  match_score: number;
  feedback_note?: string;
  created_at: string;
}

export function StudentJobsPage() {
  const [jobs, setJobs] = useState<JobPosting[]>([]);
  const [applications, setApplications] = useState<ApplicationRow[]>([]);
  const [q, setQ] = useState('');
  const [type, setType] = useState('');
  const [workMode, setWorkMode] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  const loadJobs = useCallback(async () => {
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (type) params.set('type', type);
    if (workMode) params.set('workMode', workMode);
    const [jRes, aRes] = await Promise.all([
      apiRequest<{ jobs: JobPosting[] }>(`/api/jobs?${params.toString()}`),
      apiRequest<{ applications: ApplicationRow[] }>('/api/jobs/applications/me'),
    ]);
    setJobs(jRes.jobs);
    setApplications(aRes.applications);
  }, [q, type, workMode]);

  useEffect(() => {
    void loadJobs();
  }, [loadJobs]);

  const appliedJobIds = new Set(applications.map((a) => a.job_id));

  const handleApply = async (jobId: string) => {
    setNotice(null);
    await apiRequest(`/api/jobs/${jobId}/applications`, {
      method: 'POST',
      body: JSON.stringify({ coverNote: 'Submitted via SkillBridge Student Portal' }),
    });
    setNotice('Application submitted and match score recorded.');
    await loadJobs();
  };

  return (
    <DashboardLayout
      title="Jobs & Skill Gap"
      subtitle="Browse matching jobs and internships, inspect skill gaps, and follow your learning plan."
    >
      <StudentHubTabs hub="career" />
      {notice && (
        <div className="mb-4 rounded-lg bg-[#1AA097]/15 border border-[#1AA097]/30 px-4 py-2.5 text-sm font-medium text-[#12203A]">
          {notice}
        </div>
      )}

      {/* Search & Filters */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm mb-6 flex flex-wrap gap-3">
        <div className="flex-1 min-w-[220px] relative">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-3" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search job title, company, or keywords..."
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-sm"
          />
        </div>
        <select
          value={type}
          onChange={(e) => setType(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
        >
          <option value="">All Opportunity Types</option>
          <option value="full_time">Full-Time Jobs</option>
          <option value="internship">Internships</option>
          <option value="sponsored_project">Industry Projects</option>
        </select>
        <select
          value={workMode}
          onChange={(e) => setWorkMode(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
        >
          <option value="">All Work Modes</option>
          <option value="remote">Remote</option>
          <option value="hybrid">Hybrid</option>
          <option value="onsite">Onsite</option>
        </select>
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 space-y-4">
          {jobs.map((job) => {
            const alreadyApplied = appliedJobIds.has(job.id);
            return (
              <div key={job.id} className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-lg font-bold text-[#12203A]">{job.title}</h3>
                      <span className="rounded-full bg-[#2767B5]/10 text-[#2767B5] px-2.5 py-0.5 text-xs font-medium capitalize">
                        {job.opportunity_type.replace('_', ' ')}
                      </span>
                    </div>
                    <div className="text-xs text-slate-600 mt-1 flex items-center gap-3">
                      <span className="inline-flex items-center gap-1">
                        <Briefcase className="h-3.5 w-3.5" /> {job.organization_name}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5" /> {job.location} ({job.work_mode})
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Link
                      to={`/student/skill-gap?jobId=${job.id}`}
                      className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-[#12203A] hover:bg-slate-100"
                    >
                      Check Gap
                    </Link>
                    <button
                      disabled={alreadyApplied}
                      onClick={() => void handleApply(job.id)}
                      className="rounded-lg bg-[#2767B5] hover:bg-blue-600 disabled:bg-slate-300 px-3.5 py-1.5 text-xs font-semibold text-white"
                    >
                      {alreadyApplied ? 'Applied' : 'Apply'}
                    </button>
                  </div>
                </div>
                <p className="text-sm text-slate-600 mt-3">{job.description}</p>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {job.skills.map((s) => (
                    <span
                      key={s.skillId}
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                        s.requirementType === 'required'
                          ? 'bg-[#12203A] text-white'
                          : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {s.skillName} ({s.requirementType})
                    </span>
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        {/* My Applications Tracker */}
        <div className="lg:col-span-4 bg-white rounded-xl border border-slate-200 p-5 shadow-sm h-fit">
          <h2 className="font-bold text-[#12203A] mb-3">My Applications ({applications.length})</h2>
          <div className="space-y-3">
            {applications.map((app) => (
              <div key={app.id} className="p-3.5 rounded-lg bg-[#F1F5F9] border border-slate-200">
                <div className="font-semibold text-sm text-[#12203A]">{app.job_title}</div>
                <div className="text-xs text-slate-600">{app.company_name}</div>
                <div className="mt-2 flex items-center justify-between">
                  <span className="rounded-full bg-[#1AA097]/15 text-[#1AA097] px-2.5 py-0.5 text-xs font-semibold capitalize">
                    {app.status}
                  </span>
                  {app.match_score !== null && (
                    <span className="text-xs font-medium text-slate-600">
                      Match: {Math.round(Number(app.match_score))}%
                    </span>
                  )}
                </div>
                {app.feedback_note && (
                  <p className="mt-2 text-xs text-slate-600 border-t border-slate-200 pt-1.5">
                    Feedback: {app.feedback_note}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
