import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Award, Briefcase, CheckCircle2, Compass, FileText, FolderGit2, Sparkles } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { apiRequest } from '../../api/client';
import { DashboardLayout } from '../../components/DashboardLayout';
import { useAuth } from '../../context/AuthContext';

interface DashboardData {
  metrics: {
    profileCompletionPct: number;
    profileSkillCoverage: number;
    totalSkills: number;
    verifiedOrEvidencedSkills: number;
    potentialJobMatches: number;
    skillsToDevelop: number;
    portfolioItems: number;
    projectsCount: number;
    certificationsCount: number;
    achievementsCount: number;
    applicationsCount: number;
    pendingReviewCount: number;
  };
  skillCategories: Array<{ category: string; count: number }>;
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
      subtitle="Real-time overview calculated from your confirmed O*NET skills, projects, credentials, and opportunities"
    >
      {/* Next Recommended Action */}
      {data?.nextAction && (
        <div className="mb-6 rounded-xl bg-[#12203A] text-white p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#1AA097]">
              <Sparkles className="h-3.5 w-3.5" /> Next Recommended Action
            </div>
            <h2 className="text-lg font-bold mt-1">{data.nextAction.title}</h2>
            <p className="text-sm text-slate-300 mt-1">{data.nextAction.description}</p>
          </div>
          <Link
            to={data.nextAction.href}
            className="inline-flex items-center gap-2 rounded-lg bg-[#2767B5] hover:bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shrink-0"
          >
            Take Action <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      )}

      {/* Profile Completion Meter */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-[#2767B5]">
            Student Profile Completeness
          </div>
          <div className="text-lg font-bold text-[#12203A] mt-0.5">
            {m ? `${m.profileCompletionPct}%` : '—'} Complete
          </div>
          <div className="text-xs text-slate-500">
            Includes personal links, education records, 3+ O*NET skills, projects, resume, and career preferences.
          </div>
        </div>
        <div className="w-full sm:w-72 bg-slate-200 rounded-full h-3 overflow-hidden">
          <div
            className="bg-[#1AA097] h-3 rounded-full transition-all"
            style={{ width: `${m?.profileCompletionPct ?? 0}%` }}
          />
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5 mb-8">
        <div className="bg-white rounded-xl p-5 border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>Confirmed Skills</span>
            <CheckCircle2 className="h-4 w-4 text-[#1AA097]" />
          </div>
          <div className="text-3xl font-bold text-[#12203A] mt-2">{m ? m.totalSkills : '—'}</div>
          <div className="text-xs text-slate-500 mt-1">
            {m?.verifiedOrEvidencedSkills ?? 0} with project/verified evidence
          </div>
        </div>

        <div className="bg-white rounded-xl p-5 border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>Profile Skill Coverage</span>
            <Compass className="h-4 w-4 text-[#2767B5]" />
          </div>
          <div className="text-3xl font-bold text-[#12203A] mt-2">
            {m ? `${m.profileSkillCoverage}%` : '—'}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {m?.skillsToDevelop ?? 0} in-demand skill(s) to develop
          </div>
        </div>

        <div className="bg-white rounded-xl p-5 border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>Projects &amp; Credentials</span>
            <FolderGit2 className="h-4 w-4 text-[#1AA097]" />
          </div>
          <div className="text-3xl font-bold text-[#12203A] mt-2">
            {m ? m.projectsCount + m.certificationsCount : '—'}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {m?.projectsCount ?? 0} projects · {m?.certificationsCount ?? 0} certs · {m?.achievementsCount ?? 0} awards
          </div>
        </div>

        <div className="bg-white rounded-xl p-5 border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>Potential Job Matches</span>
            <Briefcase className="h-4 w-4 text-[#2767B5]" />
          </div>
          <div className="text-3xl font-bold text-[#12203A] mt-2">
            {m ? m.potentialJobMatches : '—'}
          </div>
          <div className="text-xs text-slate-500 mt-1">{m?.applicationsCount ?? 0} active application(s)</div>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Skill Categories Chart */}
        <div className="lg:col-span-5 bg-white rounded-xl p-6 border border-slate-200 shadow-sm">
          <h2 className="text-base font-bold text-[#12203A] mb-1 flex items-center gap-2">
            <Award className="h-4 w-4 text-[#1AA097]" /> Skill Category Distribution
          </h2>
          <p className="text-xs text-slate-500 mb-4">Confirmed skills grouped by O*NET category.</p>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.skillCategories ?? []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="category" tick={{ fontSize: 12 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="count" name="Skills" fill="#2767B5" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Matching Opportunities Preview */}
        <div className="lg:col-span-7 bg-white rounded-xl p-6 border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold text-[#12203A] flex items-center gap-2">
              <FileText className="h-4 w-4 text-[#2767B5]" /> Opportunities vs. Your Confirmed Skills
            </h2>
            <Link to="/student/skill-gap" className="text-sm font-medium text-[#2767B5] hover:underline">
              Run Detailed Gap Analysis
            </Link>
          </div>
          <div className="space-y-3">
            {data?.topOpportunities.map((job) => (
              <div
                key={job.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-lg bg-[#F1F5F9] border border-slate-200"
              >
                <div>
                  <div className="font-semibold text-[#12203A]">{job.title}</div>
                  <div className="text-xs text-slate-600">
                    {job.company_name} · {job.opportunity_type.replace('_', ' ')}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-xs font-semibold text-[#1AA097] bg-[#1AA097]/15 px-2.5 py-1 rounded-full">
                    {job.matched_req}/{job.total_req} required O*NET skills matched
                  </span>
                  <Link
                    to={`/student/skill-gap?jobId=${job.id}`}
                    className="text-xs font-semibold text-[#2767B5] hover:underline"
                  >
                    Analyze Gap →
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
