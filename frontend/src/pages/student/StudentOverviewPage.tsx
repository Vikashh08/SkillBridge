import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Briefcase,
  CheckCircle2,
  Compass,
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
    profileSkillCoverage: number;
    totalSkills: number;
    verifiedOrEvidencedSkills: number;
    verifiedAssessedSkills: number;
    potentialJobMatches: number;
    skillsToDevelop: number;
    projectsCount: number;
    certificationsCount: number;
    achievementsCount: number;
    applicationsCount: number;
    learningCompleted: number;
    learningInProgress: number;
  };
  skillCategories: Array<{ category: string; count: number }>;
  skillTimeline: Array<{ label: string; totalSkills: number; verifiedSkills: number }>;
  roleReadiness: {
    roleTitle: string;
    readinessPct: number;
    matchedCount: number;
    totalCount: number;
  };
  recentActivity: Array<{ id: string; summary: string; created_at: string }>;
  recommendedCourses: Array<{
    id: string;
    title: string;
    provider: string;
    url: string;
    difficulty: string;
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

export function StudentOverviewPage() {
  const { user } = useAuth();
  const [data, setData] = useState<DashboardData | null>(null);
  const [insightTab, setInsightTab] = useState<'categories' | 'timeline' | 'reminders'>('categories');

  useEffect(() => {
    apiRequest<DashboardData>('/api/students/me/dashboard')
      .then(setData)
      .catch(() => setData(null));
  }, []);

  const m = data?.metrics;
  const alertCount = (data?.expiringCerts.length ?? 0) + (data?.upcomingDeadlines.length ?? 0);

  return (
    <DashboardLayout
      title={`Welcome back, ${user?.fullName.split(' ')[0] ?? 'Student'}`}
      subtitle="Here is a quick summary of your profile, skills, and job readiness."
    >
      {/* 1. Primary Recommended Step */}
      {data?.nextAction && (
        <div className="mb-6 rounded-2xl bg-[#12203A] text-white p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1AA097]">
              <Sparkles className="h-3.5 w-3.5" /> Recommended Next Step
            </div>
            <h2 className="text-lg font-bold mt-1">{data.nextAction.title}</h2>
            <p className="text-sm text-slate-300 mt-0.5">{data.nextAction.description}</p>
          </div>
          <Link
            to={data.nextAction.href}
            className="inline-flex items-center gap-2 rounded-xl bg-[#2767B5] hover:bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shrink-0"
          >
            Continue <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      )}

      {/* 2. Progress Bars: Profile + Target Role */}
      <div className="grid md:grid-cols-2 gap-5 mb-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-500">Profile Completeness</span>
            <Link to="/student/profile" className="text-xs font-semibold text-[#2767B5] hover:underline">
              Update Profile →
            </Link>
          </div>
          <div className="text-2xl font-bold text-[#12203A] mb-2">
            {m ? `${m.profileCompletionPct}%` : '—'}
          </div>
          <div className="w-full bg-slate-100 rounded-full h-2.5 overflow-hidden">
            <div
              className="bg-[#2767B5] h-2.5 rounded-full transition-all"
              style={{ width: `${m?.profileCompletionPct ?? 0}%` }}
            />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-500 flex items-center gap-1">
              <Target className="h-3.5 w-3.5 text-[#1AA097]" /> Target Role Readiness
            </span>
            <Link to="/student/career-preferences" className="text-xs font-semibold text-[#1AA097] hover:underline">
              Change Role →
            </Link>
          </div>
          <div className="flex items-baseline gap-2 mb-2">
            <span className="text-2xl font-bold text-[#12203A]">
              {data?.roleReadiness ? `${data.roleReadiness.readinessPct}%` : '—'}
            </span>
            <span className="text-xs text-slate-500 truncate">
              for {data?.roleReadiness?.roleTitle ?? 'Target Role'}
            </span>
          </div>
          <div className="w-full bg-slate-100 rounded-full h-2.5 overflow-hidden">
            <div
              className="bg-[#1AA097] h-2.5 rounded-full transition-all"
              style={{ width: `${data?.roleReadiness?.readinessPct ?? 0}%` }}
            />
          </div>
        </div>
      </div>

      {/* 3. Four Simple KPI Cards */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <Link
          to="/student/skills"
          className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm hover:border-[#2767B5]/40 transition-all"
        >
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>My Skills</span>
            <CheckCircle2 className="h-4 w-4 text-[#1AA097]" />
          </div>
          <div className="text-3xl font-bold text-[#12203A] mt-2">{m ? m.totalSkills : '—'}</div>
          <div className="text-xs text-slate-500 mt-1">
            {m?.verifiedAssessedSkills ?? 0} verified · {m?.verifiedOrEvidencedSkills ?? 0} with proof
          </div>
        </Link>

        <Link
          to="/student/projects"
          className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm hover:border-[#2767B5]/40 transition-all"
        >
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>Portfolio Items</span>
            <FolderGit2 className="h-4 w-4 text-[#2767B5]" />
          </div>
          <div className="text-3xl font-bold text-[#12203A] mt-2">
            {m ? m.projectsCount + m.certificationsCount + m.achievementsCount : '—'}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {m?.projectsCount ?? 0} projects · {m?.certificationsCount ?? 0} certs · {m?.achievementsCount ?? 0} awards
          </div>
        </Link>

        <Link
          to="/student/jobs"
          className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm hover:border-[#2767B5]/40 transition-all"
        >
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>Matching Jobs</span>
            <Briefcase className="h-4 w-4 text-[#1AA097]" />
          </div>
          <div className="text-3xl font-bold text-[#12203A] mt-2">{m ? m.potentialJobMatches : '—'}</div>
          <div className="text-xs text-slate-500 mt-1">
            {m?.applicationsCount ?? 0} active application(s)
          </div>
        </Link>

        <Link
          to="/student/roadmap"
          className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm hover:border-[#2767B5]/40 transition-all"
        >
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>Courses Completed</span>
            <Compass className="h-4 w-4 text-[#2767B5]" />
          </div>
          <div className="text-3xl font-bold text-[#12203A] mt-2">{m ? m.learningCompleted : '—'}</div>
          <div className="text-xs text-slate-500 mt-1">
            {m?.learningInProgress ?? 0} in progress · {m?.skillsToDevelop ?? 0} gaps left
          </div>
        </Link>
      </div>

      {/* 4. Two Clean Columns: Opportunities & Courses | Tabbed Charts & Alerts */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-6">
          <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold text-[#12203A]">Top Matching Opportunities</h2>
              <Link to="/student/jobs" className="text-xs font-semibold text-[#2767B5] hover:underline">
                View All Jobs →
              </Link>
            </div>
            <div className="space-y-3">
              {(data?.topOpportunities ?? []).length === 0 ? (
                <p className="text-sm text-slate-500">No published jobs yet.</p>
              ) : (
                data?.topOpportunities.map((job) => (
                  <div
                    key={job.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200/80"
                  >
                    <div>
                      <div className="font-semibold text-[#12203A] text-sm">{job.title}</div>
                      <div className="text-xs text-slate-500 capitalize">
                        {job.company_name} · {job.opportunity_type.replace('_', ' ')}
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-xs font-semibold text-[#0F766E] bg-teal-50 border border-teal-200 px-2.5 py-1 rounded-full">
                        {job.matched_req}/{job.total_req} skills matched
                      </span>
                      <Link
                        to={`/student/skill-gap?jobId=${job.id}`}
                        className="text-xs font-semibold text-[#2767B5] hover:underline"
                      >
                        Check Gap →
                      </Link>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold text-[#12203A] flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-[#1AA097]" /> Recommended Courses
              </h2>
              <Link to="/student/roadmap" className="text-xs font-semibold text-[#1AA097] hover:underline">
                Full Roadmap →
              </Link>
            </div>
            {(data?.recommendedCourses ?? []).length === 0 ? (
              <p className="text-sm text-slate-500">Great job — you already cover all recommended courses!</p>
            ) : (
              <div className="grid sm:grid-cols-2 gap-3">
                {data?.recommendedCourses.map((c) => (
                  <a
                    key={c.id}
                    href={c.url}
                    target="_blank"
                    rel="noreferrer"
                    className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 hover:border-[#2767B5] transition-colors"
                  >
                    <div className="font-semibold text-[#12203A] text-sm line-clamp-1">{c.title}</div>
                    <div className="text-xs text-slate-500 mt-1">
                      {c.provider} · Teaches <span className="text-[#2767B5] font-medium">{c.skill_name}</span>
                    </div>
                  </a>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right: Single Clean Tabbed Panel for Charts, Reminders, Activity */}
        <div className="lg:col-span-5 bg-white rounded-2xl p-6 border border-slate-200 shadow-sm flex flex-col">
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl mb-5">
            <button
              onClick={() => setInsightTab('categories')}
              className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                insightTab === 'categories' ? 'bg-white text-[#12203A] shadow-xs' : 'text-slate-500'
              }`}
            >
              Skill Mix
            </button>
            <button
              onClick={() => setInsightTab('timeline')}
              className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                insightTab === 'timeline' ? 'bg-white text-[#12203A] shadow-xs' : 'text-slate-500'
              }`}
            >
              Growth
            </button>
            <button
              onClick={() => setInsightTab('reminders')}
              className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                insightTab === 'reminders' ? 'bg-white text-[#12203A] shadow-xs' : 'text-slate-500'
              }`}
            >
              Reminders {alertCount > 0 ? `(${alertCount})` : ''}
            </button>
          </div>

          {insightTab === 'categories' && (
            <div className="flex-1 flex flex-col">
              <p className="text-xs text-slate-500 mb-3">Your confirmed skills grouped by category.</p>
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data?.skillCategories ?? []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="category" tick={{ fontSize: 12 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Bar dataKey="count" name="Skills" fill="#2767B5" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              {data?.resumeSuggestions && data.resumeSuggestions.length > 0 && (
                <div className="mt-4 pt-4 border-t border-slate-100">
                  <div className="text-xs font-bold text-[#12203A] mb-1.5">Quick Profile Tip</div>
                  <p className="text-xs text-slate-600">{data.resumeSuggestions[0]}</p>
                </div>
              )}
            </div>
          )}

          {insightTab === 'timeline' && (
            <div className="flex-1 flex flex-col">
              <p className="text-xs text-slate-500 mb-3">Skills added and verified over time.</p>
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data?.skillTimeline ?? []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Area type="monotone" dataKey="totalSkills" name="Total" stroke="#2767B5" fill="#2767B5" fillOpacity={0.15} />
                    <Area type="monotone" dataKey="verifiedSkills" name="Verified/Proof" stroke="#1AA097" fill="#1AA097" fillOpacity={0.25} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {insightTab === 'reminders' && (
            <div className="space-y-3">
              {data?.expiringCerts.map((cert) => (
                <div key={cert.id} className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs flex items-center gap-2 text-amber-900">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>
                    Certificate <strong>{cert.title}</strong>:{' '}
                    {cert.daysLeft < 0 ? 'Expired' : `expires in ${cert.daysLeft} days`}
                  </span>
                </div>
              ))}
              {data?.upcomingDeadlines.map((d) => (
                <div key={d.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                  <div className="font-semibold text-[#12203A]">{d.title}</div>
                  <div className="text-slate-500">{d.companyName} · Deadline: {d.deadline}</div>
                </div>
              ))}
              {data?.recentActivity.slice(0, 3).map((act) => (
                <div key={act.id} className="p-3 rounded-xl bg-slate-50 text-xs flex items-start gap-2">
                  <Activity className="h-3.5 w-3.5 text-[#1AA097] mt-0.5 shrink-0" />
                  <div>
                    <div className="text-[#12203A] font-medium">{act.summary}</div>
                    <div className="text-[11px] text-slate-400">{new Date(act.created_at).toLocaleDateString()}</div>
                  </div>
                </div>
              ))}
              {alertCount === 0 && (data?.recentActivity.length ?? 0) === 0 && (
                <p className="text-xs text-slate-500">All caught up! No urgent alerts right now.</p>
              )}
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
