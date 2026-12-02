import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Award,
  BookOpen,
  Briefcase,
  Calendar,
  CheckCircle2,
  Compass,
  FileText,
  FolderGit2,
  Sparkles,
  Target,
  TrendingUp,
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
    portfolioItems: number;
    projectsCount: number;
    certificationsCount: number;
    achievementsCount: number;
    applicationsCount: number;
    pendingReviewCount: number;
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

  useEffect(() => {
    apiRequest<DashboardData>('/api/students/me/dashboard')
      .then(setData)
      .catch(() => setData(null));
  }, []);

  const m = data?.metrics;

  return (
    <DashboardLayout
      title={`Welcome back, ${user?.fullName.split(' ')[0] ?? 'Student'}!`}
      subtitle="Unified Student Portal Dashboard — real-time O*NET skill readiness, timeline growth, recommended opportunities, and reminders"
    >
      {/* Next Recommended Action */}
      {data?.nextAction && (
        <div className="mb-6 rounded-2xl bg-gradient-to-r from-[#12203A] to-[#1B3159] text-white p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#1AA097]">
              <Sparkles className="h-3.5 w-3.5" /> Next Recommended Action
            </div>
            <h2 className="text-lg font-bold mt-1">{data.nextAction.title}</h2>
            <p className="text-sm text-slate-300 mt-1">{data.nextAction.description}</p>
          </div>
          <Link
            to={data.nextAction.href}
            className="inline-flex items-center gap-2 rounded-xl bg-[#2767B5] hover:bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shrink-0"
          >
            Take Action <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      )}

      {/* Profile Completion + Target-Role Readiness */}
      <div className="grid lg:grid-cols-2 gap-5 mb-6">
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-[#2767B5]">
                Profile Completeness
              </div>
              <div className="text-2xl font-bold text-[#12203A] mt-0.5">
                {m ? `${m.profileCompletionPct}%` : '—'} Complete
              </div>
            </div>
            <Link to="/student/profile" className="text-xs font-semibold text-[#2767B5] hover:underline">
              Complete Profile →
            </Link>
          </div>
          <div className="w-full bg-slate-200 rounded-full h-3 overflow-hidden">
            <div
              className="bg-gradient-to-r from-[#2767B5] to-[#1AA097] h-3 rounded-full transition-all"
              style={{ width: `${m?.profileCompletionPct ?? 0}%` }}
            />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-[#1AA097] flex items-center gap-1">
                <Target className="h-3.5 w-3.5" /> Target-Role Readiness
              </div>
              <div className="text-2xl font-bold text-[#12203A] mt-0.5">
                {data?.roleReadiness ? `${data.roleReadiness.readinessPct}%` : '—'}{' '}
                <span className="text-sm font-medium text-slate-500">
                  ({data?.roleReadiness?.roleTitle ?? 'Target Role'})
                </span>
              </div>
            </div>
            <Link to="/student/career-preferences" className="text-xs font-semibold text-[#1AA097] hover:underline">
              Compare Paths →
            </Link>
          </div>
          <div className="w-full bg-slate-200 rounded-full h-3 overflow-hidden">
            <div
              className="bg-[#1AA097] h-3 rounded-full transition-all"
              style={{ width: `${data?.roleReadiness?.readinessPct ?? 0}%` }}
            />
          </div>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <Link to="/student/skills" className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm hover:border-[#2767B5]/40 transition-colors">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>Total &amp; Verified Skills</span>
            <CheckCircle2 className="h-4 w-4 text-[#1AA097]" />
          </div>
          <div className="text-3xl font-bold text-[#12203A] mt-2">{m ? m.totalSkills : '—'}</div>
          <div className="text-xs text-slate-500 mt-1">
            {m?.verifiedOrEvidencedSkills ?? 0} evidenced · {m?.verifiedAssessedSkills ?? 0} assessed
          </div>
        </Link>

        <Link to="/student/projects" className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm hover:border-[#2767B5]/40 transition-colors">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>Projects &amp; Credentials</span>
            <FolderGit2 className="h-4 w-4 text-[#2767B5]" />
          </div>
          <div className="text-3xl font-bold text-[#12203A] mt-2">
            {m ? m.projectsCount + m.certificationsCount : '—'}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {m?.projectsCount ?? 0} projects · {m?.certificationsCount ?? 0} certs · {m?.achievementsCount ?? 0} awards
          </div>
        </Link>

        <Link to="/student/jobs" className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm hover:border-[#2767B5]/40 transition-colors">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>Job Matches &amp; Gaps</span>
            <Briefcase className="h-4 w-4 text-[#1AA097]" />
          </div>
          <div className="text-3xl font-bold text-[#12203A] mt-2">{m ? m.potentialJobMatches : '—'}</div>
          <div className="text-xs text-slate-500 mt-1">
            {m?.skillsToDevelop ?? 0} skill gap(s) · {m?.applicationsCount ?? 0} applied
          </div>
        </Link>

        <Link to="/student/roadmap" className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm hover:border-[#2767B5]/40 transition-colors">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>Learning Progress</span>
            <Compass className="h-4 w-4 text-[#2767B5]" />
          </div>
          <div className="text-3xl font-bold text-[#12203A] mt-2">{m ? m.learningCompleted : '—'}</div>
          <div className="text-xs text-slate-500 mt-1">
            {m?.learningCompleted ?? 0} completed · {m?.learningInProgress ?? 0} in progress
          </div>
        </Link>
      </div>

      {/* Charts Row */}
      <div className="grid lg:grid-cols-12 gap-6 mb-6">
        <div className="lg:col-span-6 bg-white rounded-2xl p-6 border border-slate-200/80 shadow-sm">
          <h2 className="text-base font-bold text-[#12203A] mb-1 flex items-center gap-2">
            <Award className="h-4 w-4 text-[#1AA097]" /> Skill Category Distribution
          </h2>
          <p className="text-xs text-slate-500 mb-4">Confirmed O*NET skills across categories.</p>
          <div className="h-52 w-full">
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
        </div>

        <div className="lg:col-span-6 bg-white rounded-2xl p-6 border border-slate-200/80 shadow-sm">
          <h2 className="text-base font-bold text-[#12203A] mb-1 flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-[#2767B5]" /> Skill Development Timeline
          </h2>
          <p className="text-xs text-slate-500 mb-4">Cumulative confirmed vs verified/evidenced growth.</p>
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data?.skillTimeline ?? []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Area type="monotone" dataKey="totalSkills" name="Total Skills" stroke="#2767B5" fill="#2767B5" fillOpacity={0.15} />
                <Area type="monotone" dataKey="verifiedSkills" name="Evidenced/Verified" stroke="#1AA097" fill="#1AA097" fillOpacity={0.25} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Opportunities + Recommended Courses */}
      <div className="grid lg:grid-cols-12 gap-6 mb-6">
        <div className="lg:col-span-7 bg-white rounded-2xl p-6 border border-slate-200/80 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold text-[#12203A] flex items-center gap-2">
              <FileText className="h-4 w-4 text-[#2767B5]" /> Recommended Jobs &amp; Internships
            </h2>
            <Link to="/student/skill-gap" className="text-xs font-semibold text-[#2767B5] hover:underline">
              Detailed Gap Analysis →
            </Link>
          </div>
          <div className="space-y-3">
            {data?.topOpportunities.map((job) => (
              <div
                key={job.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl bg-[#F1F5F9] border border-slate-200"
              >
                <div>
                  <div className="font-semibold text-[#12203A] text-sm">{job.title}</div>
                  <div className="text-xs text-slate-600">
                    {job.company_name} · {job.opportunity_type.replace('_', ' ')}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-xs font-semibold text-[#1AA097] bg-[#1AA097]/15 px-2.5 py-1 rounded-full">
                    {job.matched_req}/{job.total_req} skills matched
                  </span>
                  <Link
                    to={`/student/skill-gap?jobId=${job.id}`}
                    className="text-xs font-semibold text-[#2767B5] hover:underline"
                  >
                    Analyze →
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 bg-white rounded-2xl p-6 border border-slate-200/80 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[#12203A] flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-[#1AA097]" /> Recommended Courses
            </h2>
            <Link to="/student/roadmap" className="text-xs font-semibold text-[#1AA097] hover:underline">
              Open Roadmap →
            </Link>
          </div>
          {(data?.recommendedCourses ?? []).length === 0 ? (
            <p className="text-xs text-slate-500">All seeded target skill resources are covered!</p>
          ) : (
            data?.recommendedCourses.map((c) => (
              <a
                key={c.id}
                href={c.url}
                target="_blank"
                rel="noreferrer"
                className="block p-3 rounded-xl bg-[#F1F5F9] border border-slate-200 hover:border-[#1AA097] transition-colors text-xs"
              >
                <div className="font-semibold text-[#12203A]">{c.title}</div>
                <div className="text-slate-600 mt-0.5">
                  {c.provider} · {c.difficulty} · Targets <span className="text-[#2767B5] font-medium">{c.skill_name}</span>
                </div>
              </a>
            ))
          )}
        </div>
      </div>

      {/* Bottom Row: Resume Suggestions, Deadlines & Reminders, Recent Activity */}
      <div className="grid md:grid-cols-3 gap-6">
        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-sm text-[#12203A] flex items-center gap-1.5">
              <Sparkles className="h-4 w-4 text-amber-500" /> Resume &amp; Profile Tips
            </h3>
            <Link to="/student/resumes" className="text-xs text-[#2767B5] font-semibold hover:underline">
              Resumes →
            </Link>
          </div>
          {(data?.resumeSuggestions ?? []).length === 0 ? (
            <p className="text-xs text-[#1AA097] font-medium">Your profile &amp; resume look complete!</p>
          ) : (
            <ul className="space-y-1.5 text-xs text-slate-600 list-disc list-inside">
              {data?.resumeSuggestions.slice(0, 4).map((tip, i) => <li key={i}>{tip}</li>)}
            </ul>
          )}
        </div>

        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm space-y-2.5">
          <h3 className="font-bold text-sm text-[#12203A] flex items-center gap-1.5">
            <Calendar className="h-4 w-4 text-[#2767B5]" /> Deadlines &amp; Expiry Alerts
          </h3>
          {(data?.expiringCerts ?? []).map((cert) => (
            <div key={cert.id} className="p-2 rounded-lg bg-amber-50 border border-amber-200 text-xs flex items-center gap-2 text-amber-900">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              <span>
                {cert.title}: {cert.daysLeft < 0 ? 'Expired' : `${cert.daysLeft}d left`}
              </span>
            </div>
          ))}
          {(data?.upcomingDeadlines ?? []).length === 0 && (data?.expiringCerts ?? []).length === 0 ? (
            <p className="text-xs text-slate-500">No urgent deadlines or expiring certificates.</p>
          ) : (
            data?.upcomingDeadlines.map((d) => (
              <div key={d.id} className="p-2 rounded-lg bg-[#F1F5F9] text-xs">
                <div className="font-semibold text-[#12203A]">{d.title}</div>
                <div className="text-slate-500">
                  {d.companyName} · Closes {d.deadline}
                </div>
              </div>
            ))
          )}
        </div>

        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm space-y-2.5">
          <h3 className="font-bold text-sm text-[#12203A] flex items-center gap-1.5">
            <Activity className="h-4 w-4 text-[#1AA097]" /> Recent Profile Activity
          </h3>
          {(data?.recentActivity ?? []).length === 0 ? (
            <p className="text-xs text-slate-500">No recent profile edits logged.</p>
          ) : (
            <div className="space-y-2">
              {data?.recentActivity.map((act) => (
                <div key={act.id} className="text-xs p-2 rounded-lg bg-[#F1F5F9]">
                  <div className="font-medium text-[#12203A]">{act.summary}</div>
                  <div className="text-[11px] text-slate-500">{new Date(act.created_at).toLocaleDateString()}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
