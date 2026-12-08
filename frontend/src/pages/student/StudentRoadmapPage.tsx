import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Award,
  BookOpen,
  Briefcase,
  CheckCircle2,
  Clock,
  Compass,
  ExternalLink,
  Layers,
  MapPin,
  Sparkles,
  Target,
} from 'lucide-react';
import { apiRequest } from '../../api/client';
import { DashboardLayout } from '../../components/DashboardLayout';
import {
  formatOpportunityType,
  JobDetailsDrawer,
  type JobDetailModel,
} from '../../components/student/JobDetailsDrawer';
import { SlideDrawer } from '../../components/student/SlideDrawer';

interface RoadmapResource {
  id: string;
  skill_id?: string;
  skill_name: string;
  external_id: string;
  skill_group?: string;
  skill_description?: string;
  target_roles?: string[];
  demand_count?: number;
  title: string;
  provider: string;
  url: string;
  resource_type: string;
  difficulty: 'beginner' | 'intermediate' | 'advanced';
  estimated_hours: number;
  progress_status: 'not_started' | 'in_progress' | 'completed';
  step_number?: number;
  why_recommended?: string;
}

interface RecommendedJob extends JobDetailModel {
  matchScore: number;
  explanation: string;
  missingSkills: Array<{ skill_id: string; skill_name: string }>;
  matchedCount?: number;
}

const STATUS_BADGE: Record<
  RoadmapResource['progress_status'],
  { label: string; cls: string }
> = {
  completed: {
    label: 'Completed',
    cls: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  },
  in_progress: {
    label: 'In Progress',
    cls: 'bg-sky-50 text-[#176B87] border border-sky-200',
  },
  not_started: {
    label: 'Not Started',
    cls: 'bg-slate-100 text-slate-600 border border-slate-200',
  },
};

export function StudentRoadmapPage() {
  const [resources, setResources] = useState<RoadmapResource[]>([]);
  const [jobs, setJobs] = useState<RecommendedJob[]>([]);
  const [appliedJobMap, setAppliedJobMap] = useState<Map<string, string>>(new Map());
  const [modelVersion, setModelVersion] = useState<string>('');
  const [selectedStep, setSelectedStep] = useState<RoadmapResource | null>(null);
  const [selectedJob, setSelectedJob] = useState<RecommendedJob | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadRoadmap = useCallback(async () => {
    const [data, appsRes] = await Promise.all([
      apiRequest<{
        learningRoadmap: RoadmapResource[];
        recommendedJobs: RecommendedJob[];
        roadmapModelVersion?: string;
      }>('/api/recommendations/me'),
      apiRequest<{ applications: Array<{ job_id: string; status: string }> }>(
        '/api/jobs/applications/me',
      ).catch(() => ({ applications: [] })),
    ]);
    setResources(data.learningRoadmap);
    setJobs(data.recommendedJobs);
    setModelVersion(data.roadmapModelVersion ?? '');
    setAppliedJobMap(new Map(appsRes.applications.map((a) => [a.job_id, a.status])));
    setSelectedStep((prev) =>
      prev ? (data.learningRoadmap.find((r) => r.id === prev.id) ?? prev) : null,
    );
  }, []);

  useEffect(() => {
    void loadRoadmap();
  }, [loadRoadmap]);

  const updateProgress = async (resourceId: string, status: RoadmapResource['progress_status']) => {
    await apiRequest(`/api/recommendations/progress/${resourceId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    await loadRoadmap();
  };

  const handleApplyFromRoadmap = async (jobId: string, coverNote: string) => {
    await apiRequest(`/api/jobs/${jobId}/applications`, {
      method: 'POST',
      body: JSON.stringify({ coverNote }),
    });
    setNotice('Application submitted from your Learning Roadmap.');
    await loadRoadmap();
  };

  const completedCount = resources.filter((r) => r.progress_status === 'completed').length;
  const inProgressCount = resources.filter((r) => r.progress_status === 'in_progress').length;
  const remainingHours = resources
    .filter((r) => r.progress_status !== 'completed')
    .reduce((acc, r) => acc + (r.estimated_hours ?? 4), 0);
  const pct = resources.length > 0 ? Math.round((completedCount / resources.length) * 100) : 0;

  return (
    <DashboardLayout
      title="Learning Roadmap"
      subtitle="Interactive milestone cards tailored to close your job skill gaps. Click any milestone or job card to inspect full requirements."
    >
      {notice && (
        <div className="mb-5 rounded-2xl bg-[#16A6A1]/15 border border-[#16A6A1]/30 px-4 py-3 text-sm font-medium text-[#10243A] flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-[#16A6A1] shrink-0" />
          {notice}
        </div>
      )}

      {/* Progress Summary Card */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-sm mb-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#16A6A1]">
            <Sparkles className="h-3.5 w-3.5" />
            Personalized Path · {modelVersion || 'SkillBridge AI'}
          </div>
          <div className="text-xl font-bold text-[#10243A]">
            {completedCount} of {resources.length} milestones completed ({pct}%)
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
            <span>{inProgressCount} in progress</span>
            <span>·</span>
            <span>~{remainingHours} hrs remaining</span>
          </div>
        </div>
        <div className="w-full md:w-72 space-y-1.5">
          <div className="flex justify-between text-xs font-semibold text-slate-600">
            <span>Overall Readiness Progress</span>
            <span>{pct}%</span>
          </div>
          <div className="w-full bg-slate-200 rounded-full h-3 overflow-hidden">
            <div
              className="bg-[#16A6A1] h-3 rounded-full transition-all"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Sequenced Learning Path Cards */}
        <div className="lg:col-span-7 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-[#10243A] text-sm flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-[#16A6A1]" />
              Learning Path Milestones ({resources.length})
            </h2>
            <span className="text-xs text-slate-500">Click card for details &amp; requirements</span>
          </div>

          {resources.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
              Add skills or target career roles to generate your personalized learning roadmap.
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 gap-4">
              {resources.map((r, idx) => {
                const statusMeta = STATUS_BADGE[r.progress_status];
                return (
                  <article
                    key={r.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => setSelectedStep(r)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedStep(r);
                      }
                    }}
                    className={`group bg-white rounded-2xl border p-5 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all cursor-pointer flex flex-col justify-between gap-3.5 ${
                      r.progress_status === 'completed'
                        ? 'border-emerald-200/90 hover:border-emerald-400'
                        : 'border-slate-200/90 hover:border-[#176B87]/50'
                    }`}
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-lg bg-[#10243A] text-white px-2.5 py-0.5 text-[11px] font-bold">
                          Step {r.step_number ?? idx + 1}
                        </span>
                        <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${statusMeta.cls}`}>
                          {statusMeta.label}
                        </span>
                      </div>

                      <div>
                        <h3 className="text-sm font-bold text-[#10243A] group-hover:text-[#176B87] transition-colors line-clamp-2">
                          {r.title}
                        </h3>
                        <div className="text-[11px] text-slate-500 mt-1">
                          {r.provider} · <span className="capitalize">{r.resource_type}</span>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        <span className="rounded-full bg-[#16A6A1]/15 text-[#0F766E] px-2.5 py-0.5 text-[11px] font-semibold">
                          {r.skill_name}
                        </span>
                        <span className="rounded-full bg-slate-100 text-slate-600 px-2.5 py-0.5 text-[11px] capitalize">
                          {r.difficulty} · {r.estimated_hours ?? 4}h
                        </span>
                      </div>

                      {r.why_recommended && (
                        <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                          {r.why_recommended}
                        </p>
                      )}
                    </div>

                    <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#176B87] group-hover:gap-1.5 transition-all">
                        View Module <ArrowRight className="h-3.5 w-3.5" />
                      </span>

                      <div onClick={(e) => e.stopPropagation()}>
                        <select
                          aria-label={`Progress for ${r.title}`}
                          value={r.progress_status}
                          onChange={(e) =>
                            void updateProgress(
                              r.id,
                              e.target.value as RoadmapResource['progress_status'],
                            )
                          }
                          className="rounded-lg border border-slate-300 px-2 py-1 text-[11px] font-medium bg-white text-slate-700"
                        >
                          <option value="not_started">Not Started</option>
                          <option value="in_progress">In Progress</option>
                          <option value="completed">Completed</option>
                        </select>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>

        {/* Ranked Opportunity Recommendations Cards */}
        <div className="lg:col-span-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-[#10243A] text-sm flex items-center gap-2">
              <Compass className="h-4 w-4 text-[#176B87]" />
              Target Opportunities ({jobs.length})
            </h2>
            <span className="text-xs text-slate-500">Click card for Full JD</span>
          </div>

          <div className="space-y-3">
            {jobs.map((job) => {
              const isApplied = appliedJobMap.has(job.id);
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
                  className="group bg-white rounded-2xl border border-slate-200/90 p-4 shadow-sm hover:shadow-md hover:border-[#176B87]/50 hover:-translate-y-0.5 transition-all cursor-pointer space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="font-bold text-sm text-[#10243A] group-hover:text-[#176B87] transition-colors truncate">
                          {job.title}
                        </h3>
                        {isApplied && (
                          <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 shrink-0">
                            Applied
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1">
                          <Briefcase className="h-3 w-3" /> {job.organization_name}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3 w-3" /> {job.location} ({job.work_mode})
                        </span>
                      </div>
                    </div>
                    <span className="rounded-full bg-[#16A6A1]/15 text-[#0F766E] px-2.5 py-1 text-xs font-bold shrink-0">
                      {Math.round(job.matchScore)}% Match
                    </span>
                  </div>

                  <p className="text-xs text-slate-600 line-clamp-2">{job.explanation}</p>

                  {job.missingSkills.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {job.missingSkills.slice(0, 3).map((m) => (
                        <span
                          key={m.skill_id}
                          className="rounded-full bg-amber-50 border border-amber-200 text-amber-800 px-2 py-0.5 text-[10px] font-medium"
                        >
                          Gap: {m.skill_name}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
                    <span className="text-slate-500">
                      {formatOpportunityType(job.opportunity_type)} · {job.skills?.length ?? 0} skills
                    </span>
                    <span className="inline-flex items-center gap-1 font-semibold text-[#176B87] group-hover:gap-1.5 transition-all">
                      View Full JD <ArrowRight className="h-3.5 w-3.5" />
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </div>

      {/* Full Learning Milestone Detail Drawer */}
      <SlideDrawer
        open={Boolean(selectedStep)}
        onClose={() => setSelectedStep(null)}
        size="lg"
        title={selectedStep?.title ?? 'Learning Milestone'}
        subtitle={
          selectedStep
            ? `Step ${selectedStep.step_number ?? 1} · ${selectedStep.provider} · ${selectedStep.estimated_hours ?? 4} hours`
            : undefined
        }
      >
        {selectedStep && (
          <div className="space-y-6">
            {/* Meta Badges */}
            <div className="rounded-2xl border border-slate-200 bg-gradient-to-br from-[#F2F5F8] to-white p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-lg bg-[#10243A] text-white px-2.5 py-1 text-xs font-bold">
                    Step {selectedStep.step_number ?? 1}
                  </span>
                  <span className="rounded-full bg-[#16A6A1]/15 text-[#0F766E] px-3 py-1 text-xs font-semibold">
                    {selectedStep.skill_name}
                  </span>
                  {selectedStep.skill_group && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-white border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700">
                      <Layers className="h-3 w-3 text-[#176B87]" />
                      {selectedStep.skill_group}
                    </span>
                  )}
                </div>
                <span className="text-[11px] text-slate-500">ID {selectedStep.external_id}</span>
              </div>

              <div className="grid grid-cols-3 gap-2.5 pt-2 border-t border-slate-200/80 text-xs">
                <div className="rounded-xl bg-white border border-slate-200/80 p-2.5">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                    Difficulty
                  </div>
                  <div className="font-semibold text-[#10243A] capitalize mt-0.5">
                    {selectedStep.difficulty}
                  </div>
                </div>
                <div className="rounded-xl bg-white border border-slate-200/80 p-2.5">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold flex items-center gap-1">
                    <Clock className="h-3 w-3" /> Effort
                  </div>
                  <div className="font-semibold text-[#10243A] mt-0.5">
                    {selectedStep.estimated_hours ?? 4} hours
                  </div>
                </div>
                <div className="rounded-xl bg-white border border-slate-200/80 p-2.5">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                    Format
                  </div>
                  <div className="font-semibold text-[#10243A] capitalize mt-0.5">
                    {selectedStep.resource_type}
                  </div>
                </div>
              </div>
            </div>

            {/* Interactive Status Switcher */}
            <div>
              <div className="text-xs font-bold text-[#10243A] mb-2">Milestone Progress</div>
              <div className="grid grid-cols-3 gap-2">
                {(['not_started', 'in_progress', 'completed'] as const).map((st) => {
                  const active = selectedStep.progress_status === st;
                  const label = STATUS_BADGE[st].label;
                  return (
                    <button
                      key={st}
                      type="button"
                      onClick={() => void updateProgress(selectedStep.id, st)}
                      className={`rounded-xl px-3 py-2 text-xs font-semibold border transition-colors ${
                        active
                          ? 'bg-[#10243A] text-white border-[#10243A]'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Competency & Mastery Requirements */}
            {selectedStep.skill_description && (
              <div>
                <h3 className="text-sm font-bold text-[#10243A] mb-2 flex items-center gap-1.5">
                  <Target className="h-4 w-4 text-[#176B87]" />
                  Skill Outcome &amp; Competency Scope
                </h3>
                <p className="text-sm text-slate-700 leading-relaxed bg-slate-50/70 rounded-xl border border-slate-200 p-4">
                  {selectedStep.skill_description}
                </p>
              </div>
            )}

            {/* Why Recommended & Target Roles */}
            <div className="rounded-2xl border border-[#16A6A1]/30 bg-teal-50/50 p-4 space-y-2.5">
              <div className="text-xs font-bold text-[#10243A] flex items-center gap-1.5">
                <Sparkles className="h-4 w-4 text-[#176B87]" />
                Why This Step Was Recommended
              </div>
              <p className="text-xs text-slate-700 leading-relaxed">
                {selectedStep.why_recommended ||
                  `Completing this ${selectedStep.difficulty} module builds verified readiness in ${selectedStep.skill_name}.`}
              </p>
              {selectedStep.target_roles && selectedStep.target_roles.length > 0 && (
                <div className="pt-1">
                  <div className="text-[11px] font-semibold text-slate-600 mb-1.5">
                    Required by these matching roles:
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {selectedStep.target_roles.map((role) => (
                      <span
                        key={role}
                        className="rounded-full bg-white border border-teal-200 px-2.5 py-0.5 text-[11px] font-medium text-[#0F766E]"
                      >
                        {role}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Action Footer */}
            <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Link
                  to="/student/verification"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-semibold text-[#10243A] hover:bg-slate-50"
                >
                  <Award className="h-3.5 w-3.5 text-[#176B87]" />
                  Verify Skill
                </Link>
                <Link
                  to="/student/skills"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-semibold text-[#10243A] hover:bg-slate-50"
                >
                  Update My Skills
                </Link>
              </div>

              <a
                href={selectedStep.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-xs font-semibold text-white"
                style={{ backgroundColor: 'var(--sb-primary)' }}
              >
                Open Learning Resource <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>
        )}
      </SlideDrawer>

      {/* Full JD Drawer when clicking a Target Opportunity card */}
      <JobDetailsDrawer
        job={selectedJob}
        onClose={() => setSelectedJob(null)}
        alreadyApplied={selectedJob ? appliedJobMap.has(selectedJob.id) : false}
        applicationStatus={selectedJob ? appliedJobMap.get(selectedJob.id) : undefined}
        onApply={handleApplyFromRoadmap}
      />
    </DashboardLayout>
  );
}
