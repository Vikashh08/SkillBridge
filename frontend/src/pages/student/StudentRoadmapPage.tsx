import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Compass, ExternalLink, Sparkles } from 'lucide-react';
import { apiRequest } from '../../api/client';
import { DashboardLayout } from '../../components/DashboardLayout';
import { StudentHubTabs } from '../../components/student/StudentHubTabs';

interface RoadmapResource {
  id: string;
  skill_name: string;
  external_id: string;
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

interface RecommendedJob {
  id: string;
  title: string;
  organization_name: string;
  opportunity_type: string;
  location: string;
  work_mode: string;
  matchScore: number;
  explanation: string;
  missingSkills: Array<{ skill_id: string; skill_name: string }>;
}

export function StudentRoadmapPage() {
  const [resources, setResources] = useState<RoadmapResource[]>([]);
  const [jobs, setJobs] = useState<RecommendedJob[]>([]);
  const [modelVersion, setModelVersion] = useState<string>('');

  const loadRoadmap = useCallback(async () => {
    const data = await apiRequest<{
      learningRoadmap: RoadmapResource[];
      recommendedJobs: RecommendedJob[];
      roadmapModelVersion?: string;
    }>('/api/recommendations/me');
    setResources(data.learningRoadmap);
    setJobs(data.recommendedJobs);
    setModelVersion(data.roadmapModelVersion ?? '');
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

  const completedCount = resources.filter((r) => r.progress_status === 'completed').length;
  const pct = resources.length > 0 ? Math.round((completedCount / resources.length) * 100) : 0;

  return (
    <DashboardLayout
      title="Jobs & Skill Gap"
      subtitle="Follow your step-by-step learning milestones to close missing job skills."
    >
      <StudentHubTabs hub="career" />
      {/* Progress Summary */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-[#1AA097]">
            Roadmap Completion · {modelVersion || 'SkillBridge AI'}
          </div>
          <div className="text-xl font-bold text-[#12203A] mt-1">
            {completedCount} of {resources.length} learning milestones completed ({pct}%)
          </div>
        </div>
        <div className="w-full sm:w-64 bg-slate-200 rounded-full h-3 overflow-hidden">
          <div
            className="bg-[#1AA097] h-3 rounded-full transition-all"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Sequenced Learning Roadmap */}
        <div className="lg:col-span-7 space-y-4">
          <h2 className="font-bold text-[#12203A] flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[#1AA097]" /> Sequenced Learning Path
          </h2>
          {resources.map((r, idx) => (
            <div
              key={r.id}
              className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded bg-[#12203A] text-white px-2 py-0.5 text-[11px] font-bold">
                    Step {r.step_number ?? idx + 1}
                  </span>
                  <span className="rounded-full bg-[#1AA097]/15 text-[#1AA097] px-2.5 py-0.5 text-xs font-semibold">
                    {r.skill_name} (O*NET {r.external_id})
                  </span>
                  <span className="rounded-full bg-slate-100 text-slate-700 px-2.5 py-0.5 text-xs capitalize">
                    {r.difficulty} · {r.estimated_hours ?? 4}h
                  </span>
                </div>
                <a
                  href={r.url}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-2 inline-flex items-center gap-1.5 text-base font-bold text-[#2767B5] hover:underline"
                >
                  {r.title} <ExternalLink className="h-3.5 w-3.5" />
                </a>
                {r.why_recommended && (
                  <p className="text-xs text-slate-600 mt-1">Why recommended: {r.why_recommended}</p>
                )}
                <div className="text-[11px] text-slate-400 mt-0.5">Provider: {r.provider}</div>
              </div>

              <select
                value={r.progress_status}
                onChange={(e) =>
                  void updateProgress(r.id, e.target.value as RoadmapResource['progress_status'])
                }
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white shrink-0"
              >
                <option value="not_started">Not Started</option>
                <option value="in_progress">In Progress</option>
                <option value="completed">Completed</option>
              </select>
            </div>
          ))}
        </div>

        {/* Personalized Job Recommendations */}
        <div className="lg:col-span-5 space-y-4">
          <h2 className="font-bold text-[#12203A] flex items-center gap-2">
            <Compass className="h-4 w-4 text-[#2767B5]" /> Ranked Opportunity Recommendations
          </h2>
          {jobs.map((job) => (
            <div key={job.id} className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-semibold text-[#12203A]">{job.title}</div>
                  <div className="text-xs text-slate-500">
                    {job.organization_name} · {job.location} ({job.work_mode})
                  </div>
                </div>
                <span className="rounded-full bg-[#1AA097]/15 text-[#1AA097] px-2.5 py-0.5 text-xs font-bold shrink-0">
                  {Math.round(job.matchScore)}% Match
                </span>
              </div>
              <p className="text-xs text-slate-600 mt-2">{job.explanation}</p>
              <div className="mt-3 flex items-center justify-between">
                <span className="text-[11px] text-slate-500">
                  {job.missingSkills.length} unsubmitted skill gap(s)
                </span>
                <Link
                  to={`/student/skill-gap?jobId=${job.id}`}
                  className="text-xs font-semibold text-[#2767B5] hover:underline"
                >
                  Inspect Match →
                </Link>
              </div>
            </div>
          ))}
        </div>
      </div>
    </DashboardLayout>
  );
}
