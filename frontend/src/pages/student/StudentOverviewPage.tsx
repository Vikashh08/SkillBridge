import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BadgeCheck,
  BookOpen,
  Briefcase,
  FolderGit2,
  Sparkles,
  Target,
} from 'lucide-react';
import {
  Area,
  AreaChart,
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
    verifiedOrEvidencedSkills: number;
    verifiedAssessedSkills: number;
    potentialJobMatches: number;
    skillsToDevelop: number;
    projectsCount: number;
    certificationsCount: number;
    achievementsCount: number;
    applicationsCount: number;
  };
  skillCategories: Array<{ category: string; count: number }>;
  skillTimeline: Array<{ label: string; totalSkills: number; verifiedSkills: number }>;
  roleReadiness: {
    roleTitle: string;
    readinessPct: number;
  };
  recentActivity: Array<{ id: string; summary: string; created_at: string }>;
  recommendedCourses: Array<{
    id: string;
    title: string;
    provider: string;
    url: string;
    skill_name: string;
  }>;
  resumeSuggestions: string[];
  upcomingDeadlines: Array<{ id: string; title: string; companyName: string; deadline: string }>;
  expiringCerts: Array<{ id: string; title: string; expiryDate: string; daysLeft: number }>;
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
  const [chartTab, setChartTab] = useState<'mix' | 'timeline'>('mix');

  useEffect(() => {
    apiRequest<DashboardData>('/api/students/me/dashboard')
      .then(setData)
      .catch(() => setData(null));
  }, []);

  const m = data?.metrics;
  const firstName = user?.fullName.split(' ')[0] ?? 'Student';

  return (
    <DashboardLayout
      title={`${getTimeGreeting()}, ${firstName} 👋`}
      subtitle="Here's your career development overview."
    >
      {/* 4 Clean KPI Cards matching Blueprint */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <Link
          to="/student/skills"
          className="bg-white rounded-xl p-5 border border-slate-200 shadow-sm hover:border-[#176B87] transition-colors"
        >
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Total Skills</span>
            <Sparkles className="h-4 w-4 text-[#16A6A1]" />
          </div>
          <div className="text-3xl font-bold text-[#10243A] mt-2">{m ? m.totalSkills : '—'}</div>
          <div className="text-xs text-slate-500 mt-1">
            {m?.verifiedAssessedSkills ?? 0} assessed · {m?.verifiedOrEvidencedSkills ?? 0} evidenced
          </div>
        </Link>

        <Link
          to="/student/projects"
          className="bg-white rounded-xl p-5 border border-slate-200 shadow-sm hover:border-[#176B87] transition-colors"
        >
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Projects</span>
            <FolderGit2 className="h-4 w-4 text-[#176B87]" />
          </div>
          <div className="text-3xl font-bold text-[#10243A] mt-2">{m ? m.projectsCount : '—'}</div>
          <div className="text-xs text-slate-500 mt-1">Showcase practical builds</div>
        </Link>

        <Link
          to="/student/certifications"
          className="bg-white rounded-xl p-5 border border-slate-200 shadow-sm hover:border-[#176B87] transition-colors"
        >
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Certificates</span>
            <BadgeCheck className="h-4 w-4 text-[#16A6A1]" />
          </div>
          <div className="text-3xl font-bold text-[#10243A] mt-2">{m ? m.certificationsCount : '—'}</div>
          <div className="text-xs text-slate-500 mt-1">{m?.achievementsCount ?? 0} achievement(s)</div>
        </Link>

        <Link
          to="/student/jobs"
          className="bg-white rounded-xl p-5 border border-slate-200 shadow-sm hover:border-[#176B87] transition-colors"
        >
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Job Matches</span>
            <Briefcase className="h-4 w-4 text-[#176B87]" />
          </div>
          <div className="text-3xl font-bold text-[#10243A] mt-2">{m ? m.potentialJobMatches : '—'}</div>
          <div className="text-xs text-slate-500 mt-1">{m?.applicationsCount ?? 0} active application(s)</div>
        </Link>
      </div>

      {/* Profile Completion + AI Skill Insights + Recommended Role */}
      <div className="grid lg:grid-cols-12 gap-5 mb-6">
        <div className="lg:col-span-4 bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-[#176B87]">
                Profile Completion
              </span>
              <span className="text-sm font-bold text-[#10243A]">
                {m ? `${m.profileCompletionPct}%` : '—'}
              </span>
            </div>
            <div className="w-full bg-slate-100 rounded-full h-2.5 mt-3 overflow-hidden">
              <div
                className="bg-gradient-to-r from-[#176B87] to-[#16A6A1] h-2.5 rounded-full transition-all"
                style={{ width: `${m?.profileCompletionPct ?? 0}%` }}
              />
            </div>
          </div>
          <Link
            to="/student/profile"
            className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-[#176B87] hover:underline"
          >
            View &amp; Edit Profile <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="lg:col-span-4 bg-[#10243A] text-white rounded-xl p-5 shadow-sm flex flex-col justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#16A6A1]">
              <Sparkles className="h-3.5 w-3.5" /> AI Skill Insights
            </div>
            <p className="text-sm font-semibold mt-2">
              {data?.nextAction?.title ?? 'Strengthen Your Verified Skills'}
            </p>
            <p className="text-xs text-slate-300 mt-1">
              {data?.resumeSuggestions?.[0] ??
                'Complete your profile and add project evidence to improve your skill assessment.'}
            </p>
          </div>
          <Link
            to={data?.nextAction?.href ?? '/student/verification'}
            className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-[#16A6A1] hover:underline"
          >
            Improve Now <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="lg:col-span-4 bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#176B87]">
              <Target className="h-3.5 w-3.5" /> Recommended For You
            </div>
            <div className="text-lg font-bold text-[#10243A] mt-1.5">
              {data?.roleReadiness?.roleTitle ?? 'Full Stack Developer'}
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Current readiness: <strong className="text-[#16A6A1]">{data?.roleReadiness?.readinessPct ?? 0}%</strong> ·
              Explore job requirements and identify your skill gaps.
            </p>
          </div>
          <Link
            to="/student/skill-gap"
            className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-[#176B87] hover:underline"
          >
            Analyze Skill Gap <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {/* Main Content Grid: Career Activity + Opportunities | Analytics Chart */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-6">
          <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold text-[#10243A]">Recommended Job Opportunities</h2>
              <Link to="/student/jobs" className="text-xs font-semibold text-[#176B87] hover:underline">
                Browse All →
              </Link>
            </div>
            <div className="space-y-3">
              {(data?.topOpportunities ?? []).length === 0 ? (
                <p className="text-sm text-slate-500">No published jobs yet.</p>
              ) : (
                data?.topOpportunities.map((job) => (
                  <div
                    key={job.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl bg-[#F2F5F8] border border-slate-200/80"
                  >
                    <div>
                      <div className="font-semibold text-[#10243A] text-sm">{job.title}</div>
                      <div className="text-xs text-slate-500 capitalize">
                        {job.company_name} · {job.opportunity_type.replace('_', ' ')}
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-xs font-semibold text-[#176B87] bg-white border border-slate-200 px-2.5 py-1 rounded-full">
                        {job.matched_req}/{job.total_req} skills matched
                      </span>
                      <Link
                        to={`/student/skill-gap?jobId=${job.id}`}
                        className="text-xs font-semibold text-[#16A6A1] hover:underline"
                      >
                        Gap Check →
                      </Link>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold text-[#10243A] flex items-center gap-2">
                <Activity className="h-4 w-4 text-[#16A6A1]" /> Your Career Activity &amp; Courses
              </h2>
              <Link to="/student/roadmap" className="text-xs font-semibold text-[#176B87] hover:underline">
                Learning Roadmap →
              </Link>
            </div>

            <div className="space-y-2.5">
              {data?.expiringCerts.map((cert) => (
                <div key={cert.id} className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs flex items-center gap-2 text-amber-900">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>Certificate <strong>{cert.title}</strong> expires in {cert.daysLeft} day(s)</span>
                </div>
              ))}
              {data?.recommendedCourses.slice(0, 2).map((c) => (
                <a
                  key={c.id}
                  href={c.url}
                  target="_blank"
                  rel="noreferrer"
                  className="p-3 rounded-xl bg-[#F2F5F8] border border-slate-200/80 hover:border-[#176B87] flex items-center justify-between gap-2 text-xs transition-colors"
                >
                  <div className="flex items-center gap-2">
                    <BookOpen className="h-4 w-4 text-[#176B87]" />
                    <span className="font-semibold text-[#10243A]">{c.title}</span>
                  </div>
                  <span className="text-[#16A6A1] font-medium">{c.skill_name}</span>
                </a>
              ))}
              {data?.recentActivity.slice(0, 3).map((act) => (
                <div key={act.id} className="p-3 rounded-xl bg-[#F2F5F8] text-xs flex items-center justify-between gap-2">
                  <span className="text-[#10243A] font-medium">{act.summary}</span>
                  <span className="text-slate-400">{new Date(act.created_at).toLocaleDateString()}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Clean Toggle Chart */}
        <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 p-6 shadow-sm flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold text-[#10243A]">Skill Analytics</h2>
            <div className="flex gap-1 bg-[#F2F5F8] p-1 rounded-xl text-xs">
              <button
                onClick={() => setChartTab('mix')}
                className={`px-3 py-1 rounded-lg font-semibold ${
                  chartTab === 'mix' ? 'bg-white text-[#10243A] shadow-xs' : 'text-slate-500'
                }`}
              >
                Categories
              </button>
              <button
                onClick={() => setChartTab('timeline')}
                className={`px-3 py-1 rounded-lg font-semibold ${
                  chartTab === 'timeline' ? 'bg-white text-[#10243A] shadow-xs' : 'text-slate-500'
                }`}
              >
                Growth
              </button>
            </div>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              {chartTab === 'mix' ? (
                <BarChart data={data?.skillCategories ?? []}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="category" tick={{ fontSize: 12 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Bar dataKey="count" name="Skills" fill="#176B87" radius={[6, 6, 0, 0]} />
                </BarChart>
              ) : (
                <AreaChart data={data?.skillTimeline ?? []}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Area type="monotone" dataKey="totalSkills" name="Total" stroke="#176B87" fill="#176B87" fillOpacity={0.15} />
                  <Area type="monotone" dataKey="verifiedSkills" name="Verified/Proof" stroke="#16A6A1" fill="#16A6A1" fillOpacity={0.25} />
                </AreaChart>
              )}
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
