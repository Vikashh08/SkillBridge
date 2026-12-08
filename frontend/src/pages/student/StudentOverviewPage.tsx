import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  Briefcase,
  FolderGit2,
  Sparkles,
  Target,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiRequest } from '../../api/client';
import { DashboardLayout } from '../../components/DashboardLayout';
import { useAuth } from '../../context/AuthContext';

interface DashboardData {
  metrics: {
    profileCompletionPct: number;
    totalSkills: number;
    verifiedAssessedSkills: number;
    potentialJobMatches: number;
    projectsCount: number;
    certificationsCount: number;
    applicationsCount: number;
  };
  skillCategories: Array<{ category: string; count: number }>;
  roleReadiness: {
    roleTitle: string;
    readinessPct: number;
  };
  recommendedCourses: Array<{
    id: string;
    title: string;
    provider: string;
    url: string;
    skill_name: string;
  }>;
  nextAction: {
    title: string;
    description: string;
    href: string;
  };
  topOpportunities: Array<{
    id: string;
    title: string;
    opportunity_type: string;
    company_name: string;
    total_req: number;
    matched_req: number;
  }>;
}

function getTimeGreeting() {
  const hr = new Date().getHours();
  if (hr < 12) return 'Good morning';
  if (hr < 17) return 'Good afternoon';
  return 'Good evening';
}

export function StudentOverviewPage() {
  const { user } = useAuth();
  const [data, setData] = useState<DashboardData | null>(null);
  const [rightTab, setRightTab] = useState<'role' | 'skills'>('role');

  useEffect(() => {
    apiRequest<DashboardData>('/api/students/me/dashboard')
      .then(setData)
      .catch(() => setData(null));
  }, []);

  const m = data?.metrics;
  const firstName = user?.fullName.split(' ')[0] ?? 'Student';

  return (
    <DashboardLayout
      title={`${getTimeGreeting()}, ${firstName}`}
      subtitle="Your simple overview of skills, portfolio, and job readiness."
    >
      {/* 1. Calm Hero Action Card */}
      <div
        className="rounded-2xl text-white p-7 mb-7 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-6"
        style={{
          background: 'linear-gradient(135deg, var(--sb-sidebar) 0%, var(--sb-primary) 100%)',
        }}
      >
        <div className="space-y-1.5 max-w-xl">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-200">
            <Sparkles className="h-3.5 w-3.5" /> Recommended Next Step
          </div>
          <h2 className="text-xl font-bold tracking-tight">
            {data?.nextAction?.title ?? 'Complete your SkillBridge profile'}
          </h2>
          <p className="text-sm text-slate-200 leading-relaxed">
            {data?.nextAction?.description ??
              'Add your education, confirm skills, and attach projects to unlock tailored job matches.'}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row md:flex-col items-start sm:items-center md:items-end gap-3 shrink-0">
          <div className="text-xs text-slate-200">
            Profile <strong className="text-white text-sm ml-1">{m ? `${m.profileCompletionPct}%` : '—'}</strong>
          </div>
          <Link
            to={data?.nextAction?.href ?? '/student/profile'}
            className="inline-flex items-center gap-2 rounded-full bg-white text-[#0F1E33] hover:bg-slate-100 px-5 py-2.5 text-sm font-semibold shadow-sm transition-colors"
          >
            Continue <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>

      {/* 2. Three Spacious Summary Cards */}
      <div className="grid sm:grid-cols-3 gap-5 mb-7">
        <Link to="/student/skills" className="sb-card p-6 hover:-translate-y-0.5 transition-all">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-slate-500">Confirmed Skills</span>
            <div className="h-9 w-9 rounded-xl bg-teal-50 text-teal-600 flex items-center justify-center">
              <Sparkles className="h-4 w-4" />
            </div>
          </div>
          <div className="text-3xl font-bold text-[#10243A]">{m ? m.totalSkills : '—'}</div>
          <div className="text-xs text-slate-500 mt-1">{m?.verifiedAssessedSkills ?? 0} verified by quiz</div>
        </Link>

        <Link to="/student/projects" className="sb-card p-6 hover:-translate-y-0.5 transition-all">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-slate-500">Portfolio &amp; Certs</span>
            <div className="h-9 w-9 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center">
              <FolderGit2 className="h-4 w-4" />
            </div>
          </div>
          <div className="text-3xl font-bold text-[#10243A]">
            {m ? m.projectsCount + m.certificationsCount : '—'}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {m?.projectsCount ?? 0} projects · {m?.certificationsCount ?? 0} certificates
          </div>
        </Link>

        <Link to="/student/jobs" className="sb-card p-6 hover:-translate-y-0.5 transition-all">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-slate-500">Job Matches</span>
            <div className="h-9 w-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Briefcase className="h-4 w-4" />
            </div>
          </div>
          <div className="text-3xl font-bold text-[#10243A]">{m ? m.potentialJobMatches : '—'}</div>
          <div className="text-xs text-slate-500 mt-1">{m?.applicationsCount ?? 0} submitted application(s)</div>
        </Link>
      </div>

      {/* 3. Calm Two-Column Workspace */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 sb-card p-6">
          <div className="flex items-center justify-between mb-5">
            <h2 className="text-base font-bold text-[#10243A]">Top Jobs for You</h2>
            <Link to="/student/jobs" className="text-xs font-semibold hover:underline" style={{ color: 'var(--sb-primary)' }}>
              See all →
            </Link>
          </div>
          <div className="space-y-3">
            {(data?.topOpportunities ?? []).length === 0 ? (
              <p className="text-sm text-slate-500 py-4">No opportunities available yet.</p>
            ) : (
              data?.topOpportunities.slice(0, 3).map((job) => (
                <div
                  key={job.id}
                  className="flex items-center justify-between gap-4 p-4 rounded-xl bg-slate-50/90 hover:bg-slate-100/70 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-[#10243A] text-sm truncate">{job.title}</div>
                    <div className="text-xs text-slate-500 mt-0.5 capitalize">
                      {job.company_name} · {job.opportunity_type.replace('_', ' ')}
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="rounded-full bg-white border border-slate-200 px-3 py-1 text-xs font-semibold text-slate-700">
                      {job.matched_req}/{job.total_req} fit
                    </span>
                    <Link
                      to={`/student/skill-gap?jobId=${job.id}`}
                      className="text-xs font-semibold hover:underline"
                      style={{ color: 'var(--sb-primary)' }}
                    >
                      Check
                    </Link>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="lg:col-span-5 sb-card p-6 flex flex-col">
          <div className="flex items-center justify-between mb-5">
            <h2 className="text-base font-bold text-[#10243A]">Focus</h2>
            <div className="inline-flex rounded-xl bg-slate-100 p-1 text-xs">
              <button
                onClick={() => setRightTab('role')}
                className={`px-3 py-1 rounded-lg font-semibold ${
                  rightTab === 'role' ? 'bg-white text-[#10243A] shadow-xs' : 'text-slate-500'
                }`}
              >
                Target Role
              </button>
              <button
                onClick={() => setRightTab('skills')}
                className={`px-3 py-1 rounded-lg font-semibold ${
                  rightTab === 'skills' ? 'bg-white text-[#10243A] shadow-xs' : 'text-slate-500'
                }`}
              >
                Skill Mix
              </button>
            </div>
          </div>

          {rightTab === 'role' ? (
            <div className="space-y-5 flex-1 flex flex-col justify-between">
              <div className="p-4 rounded-xl bg-slate-50 space-y-2.5">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                  <span className="flex items-center gap-1.5">
                    <Target className="h-3.5 w-3.5 text-teal-600" /> Target Role Readiness
                  </span>
                  <span className="text-[#10243A] font-bold">{data?.roleReadiness?.readinessPct ?? 0}%</span>
                </div>
                <div className="text-base font-bold text-[#10243A]">
                  {data?.roleReadiness?.roleTitle ?? 'Software Developer'}
                </div>
                <div className="w-full bg-slate-200 rounded-full h-2 overflow-hidden">
                  <div
                    className="h-2 rounded-full transition-all"
                    style={{
                      width: `${data?.roleReadiness?.readinessPct ?? 0}%`,
                      backgroundColor: 'var(--sb-accent)',
                    }}
                  />
                </div>
              </div>

              {data?.recommendedCourses && data.recommendedCourses.length > 0 && (
                <div>
                  <div className="text-xs font-bold text-slate-500 mb-2 flex items-center gap-1.5">
                    <BookOpen className="h-3.5 w-3.5" /> Recommended Next Course
                  </div>
                  <a
                    href={data.recommendedCourses[0].url}
                    target="_blank"
                    rel="noreferrer"
                    className="block p-3.5 rounded-xl bg-slate-50 hover:bg-slate-100 transition-colors text-xs"
                  >
                    <div className="font-semibold text-[#10243A]">{data.recommendedCourses[0].title}</div>
                    <div className="text-slate-500 mt-0.5">
                      {data.recommendedCourses[0].provider} · Builds {data.recommendedCourses[0].skill_name}
                    </div>
                  </a>
                </div>
              )}
            </div>
          ) : (
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data?.skillCategories ?? []}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="category" tick={{ fontSize: 12 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Bar dataKey="count" name="Skills" fill="#0F7694" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
