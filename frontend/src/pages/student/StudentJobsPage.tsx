import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Briefcase,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  MapPin,
  Search,
  Sparkles,
} from 'lucide-react';
import { apiRequest } from '../../api/client';
import { DashboardLayout } from '../../components/DashboardLayout';
import {
  formatOpportunityType,
  JobDetailsDrawer,
} from '../../components/student/JobDetailsDrawer';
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
  const [selectedJob, setSelectedJob] = useState<JobPosting | null>(null);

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

  const applicationByJobId = new Map(applications.map((a) => [a.job_id, a]));

  const handleApply = async (
    jobId: string,
    coverNote = 'Submitted via SkillBridge Student Portal',
  ) => {
    setNotice(null);
    await apiRequest(`/api/jobs/${jobId}/applications`, {
      method: 'POST',
      body: JSON.stringify({ coverNote }),
    });
    setNotice('Application submitted and match score recorded.');
    await loadJobs();
  };

  return (
    <DashboardLayout
      title="Job Opportunities"
      subtitle="Explore curated roles, internships, and industry capstones. Click any card to view the full JD and skill requirements."
    >
      {notice && (
        <div className="mb-5 rounded-2xl bg-[#16A6A1]/15 border border-[#16A6A1]/30 px-4 py-3 text-sm font-medium text-[#10243A] flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-[#16A6A1] shrink-0" />
          {notice}
        </div>
      )}

      {/* Search & Filters */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-sm mb-6 flex flex-wrap gap-3">
        <div className="flex-1 min-w-[240px] relative">
          <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-3" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search job title, company, skills, or keywords..."
            className="w-full pl-10 pr-3 py-2 rounded-xl border border-slate-300 text-sm focus:border-[#176B87] focus:outline-none"
          />
        </div>
        <select
          value={type}
          onChange={(e) => setType(e.target.value)}
          className="rounded-xl border border-slate-300 px-3.5 py-2 text-sm bg-white font-medium text-slate-700"
        >
          <option value="">All Opportunity Types</option>
          <option value="full_time">Full-Time Jobs</option>
          <option value="internship">Internships</option>
          <option value="sponsored_project">Industry Projects</option>
          <option value="research">Research</option>
        </select>
        <select
          value={workMode}
          onChange={(e) => setWorkMode(e.target.value)}
          className="rounded-xl border border-slate-300 px-3.5 py-2 text-sm bg-white font-medium text-slate-700"
        >
          <option value="">All Work Modes</option>
          <option value="remote">Remote</option>
          <option value="hybrid">Hybrid</option>
          <option value="onsite">Onsite</option>
        </select>
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Modern Job Cards Grid */}
        <div className="lg:col-span-8">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold text-[#10243A]">
              Open Opportunities ({jobs.length})
            </h2>
            <span className="text-xs text-slate-500">Click any card for full JD &amp; requirements</span>
          </div>

          {jobs.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-2 shadow-sm">
              <Briefcase className="h-9 w-9 text-[#176B87] mx-auto opacity-80" />
              <h3 className="text-base font-bold text-[#10243A]">No matching opportunities</h3>
              <p className="text-xs text-slate-500">
                Try clearing your search or switching work mode filters.
              </p>
            </div>
          ) : (
            <div className="grid md:grid-cols-2 gap-4">
              {jobs.map((job) => {
                const existingApp = applicationByJobId.get(job.id);
                const alreadyApplied = Boolean(existingApp);
                const requiredCount = job.skills.filter((s) => s.requirementType === 'required').length;
                const visibleSkills = job.skills.slice(0, 4);
                const extraCount = Math.max(0, job.skills.length - visibleSkills.length);

                return (
                  <article
                    key={job.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => setSelectedJob(job)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedJob(job);
                      }
                    }}
                    className="group bg-white rounded-2xl border border-slate-200/90 p-5 shadow-sm hover:shadow-md hover:border-[#176B87]/50 hover:-translate-y-0.5 transition-all cursor-pointer flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3">
                      {/* Card Header */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="h-10 w-10 rounded-xl bg-[#10243A] text-white font-bold text-xs flex items-center justify-center shrink-0">
                            {job.organization_name.slice(0, 2).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-[#176B87] truncate flex items-center gap-1">
                              <Building2 className="h-3 w-3 shrink-0" />
                              {job.organization_name}
                            </div>
                            <h3 className="text-base font-bold text-[#10243A] group-hover:text-[#176B87] transition-colors line-clamp-1">
                              {job.title}
                            </h3>
                          </div>
                        </div>
                        <span className="rounded-full bg-[#176B87]/10 text-[#176B87] px-2.5 py-0.5 text-[11px] font-semibold shrink-0">
                          {formatOpportunityType(job.opportunity_type)}
                        </span>
                      </div>

                      {/* Meta Pills */}
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
                        <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-0.5 font-medium">
                          <MapPin className="h-3 w-3 text-slate-500" />
                          {job.location} · <span className="capitalize">{job.work_mode}</span>
                        </span>
                        {job.duration && (
                          <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-0.5 font-medium">
                            <Clock className="h-3 w-3 text-slate-500" />
                            {job.duration}
                          </span>
                        )}
                        {job.deadline && (
                          <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-0.5 font-medium">
                            <Calendar className="h-3 w-3 text-slate-500" />
                            Due {new Date(job.deadline).toLocaleDateString()}
                          </span>
                        )}
                      </div>

                      {/* Role summary */}
                      <p className="text-xs text-slate-600 leading-relaxed line-clamp-2">
                        {job.description}
                      </p>

                      {/* Top Skills Preview */}
                      <div className="flex flex-wrap gap-1.5">
                        {visibleSkills.map((s) => (
                          <span
                            key={s.skillId}
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                              s.requirementType === 'required'
                                ? 'bg-[#10243A] text-white'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {s.skillName}
                          </span>
                        ))}
                        {extraCount > 0 && (
                          <span className="rounded-full bg-slate-100 text-slate-600 px-2.5 py-0.5 text-[11px] font-medium">
                            +{extraCount} more
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Card Footer */}
                    <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#176B87] group-hover:gap-1.5 transition-all">
                        View Full JD ({requiredCount} req) <ArrowRight className="h-3.5 w-3.5" />
                      </span>

                      <div
                        className="flex items-center gap-1.5"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <Link
                          to={`/student/skill-gap?jobId=${job.id}`}
                          className="rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          Gap
                        </Link>
                        <button
                          type="button"
                          disabled={alreadyApplied}
                          onClick={() => void handleApply(job.id)}
                          className={`rounded-lg px-3 py-1 text-[11px] font-semibold text-white transition-colors ${
                            alreadyApplied
                              ? 'bg-emerald-600/90 cursor-default'
                              : 'hover:opacity-95'
                          }`}
                          style={alreadyApplied ? undefined : { backgroundColor: 'var(--sb-primary)' }}
                        >
                          {alreadyApplied ? 'Applied' : 'Quick Apply'}
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>

        {/* My Applications Tracker */}
        <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200/90 p-5 shadow-sm h-fit space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-[#10243A] text-sm flex items-center gap-1.5">
              <Sparkles className="h-4 w-4 text-[#16A6A1]" />
              My Applications ({applications.length})
            </h2>
          </div>
          {applications.length === 0 ? (
            <p className="text-xs text-slate-500 py-3">
              You have not applied to any opportunities yet. Click any card to inspect full requirements and apply.
            </p>
          ) : (
            <div className="space-y-3">
              {applications.map((app) => {
                const matchedJob = jobs.find((j) => j.id === app.job_id);
                return (
                  <div
                    key={app.id}
                    onClick={() => {
                      if (matchedJob) setSelectedJob(matchedJob);
                    }}
                    className={`p-3.5 rounded-xl bg-[#F2F5F8] border border-slate-200/80 transition-colors ${
                      matchedJob ? 'cursor-pointer hover:border-[#176B87]/50' : ''
                    }`}
                  >
                    <div className="font-semibold text-sm text-[#10243A]">{app.job_title}</div>
                    <div className="text-xs text-slate-600">{app.company_name}</div>
                    <div className="mt-2 flex items-center justify-between">
                      <span className="rounded-full bg-[#16A6A1]/15 text-[#0F766E] px-2.5 py-0.5 text-xs font-semibold capitalize">
                        {app.status}
                      </span>
                      {app.match_score !== null && (
                        <span className="text-xs font-semibold text-[#176B87]">
                          {Math.round(Number(app.match_score))}% Match
                        </span>
                      )}
                    </div>
                    {app.feedback_note && (
                      <p className="mt-2 text-xs text-slate-600 border-t border-slate-200 pt-1.5">
                        Feedback: {app.feedback_note}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Full JD & Requirements Slide-Over Drawer */}
      <JobDetailsDrawer
        job={selectedJob}
        onClose={() => setSelectedJob(null)}
        alreadyApplied={selectedJob ? applicationByJobId.has(selectedJob.id) : false}
        applicationStatus={
          selectedJob ? applicationByJobId.get(selectedJob.id)?.status : undefined
        }
        onApply={handleApply}
      />
    </DashboardLayout>
  );
}
