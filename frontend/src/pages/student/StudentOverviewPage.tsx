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
      {/* 4 Clean KPI Cards */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5 mb-6">
        <Link to="/student/skills" className="sb-card p-5 hover:-translate-y-0.5 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Total Skills</span>
            <div className="h-8 w-8 rounded-xl bg-teal-50 text-teal-600 flex items-center justify-center">
              <Sparkles className="h-4 w-4" />
            </div>
          </div>
          <div className="font-display text-3xl font-bold text-[#10243A] mt-2">{m ? m.totalSkills : '—'}</div>
          <div className="text-xs text-slate-500 mt-1">
            {m?.verifiedAssessedSkills ?? 0} assessed · {m?.verifiedOrEvidencedSkills ?? 0} evidenced
          </div>
        </Link>

        <Link to="/student/projects" className="sb-card p-5 hover:-translate-y-0.5 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Projects</span>
            <div className="h-8 w-8 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center">
              <FolderGit2 className="h-4 w-4" />
            </div>
          </div>
          <div className="font-display text-3xl font-bold text-[#10243A] mt-2">{m ? m.projectsCount : '—'}</div>
          <div className="text-xs text-slate-500 mt-1">Portfolio builds</div>
        </Link>

        <Link to="/student/certifications" className="sb-card p-5 hover:-translate-y-0.5 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Certificates</span>
            <div className="h-8 w-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <BadgeCheck className="h-4 w-4" />
            </div>
          </div>
          <div className="font-display text-3xl font-bold text-[#10243A] mt-2">{m ? m.certificationsCount : '—'}</div>
          <div className="text-xs text-slate-500 mt-1">{m?.achievementsCount ?? 0} achievement(s)</div>
        </Link>

        <Link to="/student/jobs" className="sb-card p-5 hover:-translate-y-0.5 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Job Matches</span>
            <div className="h-8 w-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Briefcase className="h-4 w-4" />
            </div>
          </div>
          <div className="font-display text-3xl font-bold text-[#10243A] mt-2">{m ? m.potentialJobMatches : '—'}</div>
          <div className="text-xs text-slate-500 mt-1">{m?.applicationsCount ?? 0} active application(s)</div>
        </Link>
      </div>

      {/* Profile Completion + AI Skill Insights + Recommended Role */}
      <div className="grid lg:grid-cols-12 gap-5 mb-6">
        <div className="lg:col-span-4 sb-card p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--sb-primary)' }}>
                Profile Completion
              </span>
              <span className="font-display text-sm font-bold text-[#10243A]">
                {m ? `${m.profileCompletionPct}%` : '—'}
              </span>
            </div>
            <div className="w-full bg-slate-100 rounded-full h-2.5 mt-3 overflow-hidden">
              <div
                className="h-2.5 rounded-full transition-all"
                style={{
                  width: `${m?.profileCompletionPct ?? 0}%`,
                  background: 'linear-gradient(90deg, var(--sb-primary), var(--sb-accent))',
                }}
              />
            </div>
          </div>
          <Link
            to="/student/profile"
            className="mt-4 inline-flex items-center gap-1 text-xs font-semibold hover:underline"
            style={{ color: 'var(--sb-primary)' }}
          >
            Update Profile <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div
          className="lg:col-span-4 rounded-2xl text-white p-6 shadow-sm flex flex-col justify-between"
          style={{ background: 'linear-gradient(135deg, var(--sb-sidebar) 0%, var(--sb-primary) 100%)' }}
        >
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-teal-200">
              <Sparkles className="h-3.5 w-3.5" /> AI Skill Insights
            </div>
            <p className="font-display text-base font-bold mt-2">
              {data?.nextAction?.title ?? 'Strengthen Your Verified Skills'}
            </p>
            <p className="text-xs text-slate-200 mt-1 leading-relaxed">
              {data?.resumeSuggestions?.[0] ??
                'Complete your profile and add project evidence to improve your skill assessment.'}
            </p>
          </div>
          <Link
            to={data?.nextAction?.href ?? '/student/verification'}
            className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-teal-200 hover:underline"
          >
            Take Action <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="lg:col-span-4 sb-card p-6 flex flex-col justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-bold" style={{ color: 'var(--sb-primary)' }}>
              <Target className="h-3.5 w-3.5" /> Recommended For You
            </div>
            <div className="font-display text-lg font-bold text-[#10243A] mt-1.5">
              {data?.roleReadiness?.roleTitle ?? 'Full Stack Developer'}
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Readiness: <strong style={{ color: 'var(--sb-accent)' }}>{data?.roleReadiness?.readinessPct ?? 0}%</strong> ·
              Explore job requirements and identify your skill gaps.
            </p>
          </div>
          <Link
            to="/student/skill-gap"
            className="mt-4 inline-flex items-center gap-1 text-xs font-semibold hover:underline"
            style={{ color: 'var(--sb-primary)' }}
          >
            Analyze Skill Gap <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {/* Main Content Grid: Career Activity + Opportunities | Skill Analytics */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-6">
          <div className="sb-card p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-base font-bold text-[#10243A]">Recommended Job Opportunities</h2>
              <Link to="/student/jobs" className="text-xs font-semibold hover:underline" style={{ color: 'var(--sb-primary)' }}>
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
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200/70 hover:border-slate-300 transition-colors"
                  >
                    <div>
                      <div className="font-semibold text-[#10243A] text-sm">{job.title}</div>
                      <div className="text-xs text-slate-500 capitalize">
                        {job.company_name} · {job.opportunity_type.replace('_', ' ')}
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-xs font-semibold bg-white border border-slate-200 px-2.5 py-1 rounded-full" style={{ color: 'var(--sb-primary)' }}>
                        {job.matched_req}/{job.total_req} skills matched
                      </span>
                      <Link
                        to={`/student/skill-gap?jobId=${job.id}`}
                        className="text-xs font-semibold hover:underline"
                        style={{ color: 'var(--sb-accent)' }}
                      >
                        Gap Check →
                      </Link>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="sb-card p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-base font-bold text-[#10243A] flex items-center gap-2">
                <Activity className="h-4 w-4" style={{ color: 'var(--sb-accent)' }} /> Your Career Activity &amp; Courses
              </h2>
              <Link to="/student/roadmap" className="text-xs font-semibold hover:underline" style={{ color: 'var(--sb-primary)' }}>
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
                  className="p-3 rounded-xl bg-slate-50 border border-slate-200/70 hover:border-slate-300 flex items-center justify-between gap-2 text-xs transition-colors"
                >
                  <div className="flex items-center gap-2">
                    <BookOpen className="h-4 w-4" style={{ color: 'var(--sb-primary)' }} />
                    <span className="font-semibold text-[#10243A]">{c.title}</span>
                  </div>
                  <span className="font-medium" style={{ color: 'var(--sb-accent)' }}>{c.skill_name}</span>
                </a>
              ))}
              {data?.recentActivity.slice(0, 3).map((act) => (
                <div key={act.id} className="p-3 rounded-xl bg-slate-50 text-xs flex items-center justify-between gap-2">
                  <span className="text-[#10243A] font-medium">{act.summary}</span>
                  <span className="text-slate-400">{new Date(act.created_at).toLocaleDateString()}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Skill Analytics */}
        <div className="lg:col-span-5 sb-card p-6 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-base font-bold text-[#10243A]">Skill Analytics</h2>
            <div className="flex gap-1 bg-slate-100 p-1 rounded-xl text-xs">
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
