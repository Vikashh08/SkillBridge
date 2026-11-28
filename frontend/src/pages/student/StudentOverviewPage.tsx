import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Briefcase, CheckCircle2, Compass, FileText, Sparkles } from 'lucide-react';
import { apiRequest } from '../../api/client';
import { DashboardLayout } from '../../components/DashboardLayout';
import { useAuth } from '../../context/AuthContext';

interface DashboardData {
  metrics: {
    profileSkillCoverage: number;
    potentialJobMatches: number;
    skillsToDevelop: number;
    portfolioItems: number;
    applicationsCount: number;
    pendingReviewCount: number;
  };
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
      subtitle="Real-time overview calculated from your confirmed O*NET skills, portfolio, and opportunities"
    >
      {/* Prominent Next Recommended Action */}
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

      {/* KPI Cards */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5 mb-8">
        <div className="bg-white rounded-xl p-5 border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>Profile Skill Coverage</span>
            <CheckCircle2 className="h-4 w-4 text-[#1AA097]" />
          </div>
          <div className="text-3xl font-bold text-[#12203A] mt-2">
            {m ? `${m.profileSkillCoverage}%` : '—'}
          </div>
          <div className="text-xs text-slate-500 mt-1">Across required skills in active postings</div>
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

        <div className="bg-white rounded-xl p-5 border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>Skills to Develop</span>
            <Compass className="h-4 w-4 text-[#1AA097]" />
          </div>
          <div className="text-3xl font-bold text-[#12203A] mt-2">
            {m ? m.skillsToDevelop : '—'}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {m?.pendingReviewCount ?? 0} extracted skill(s) pending review
          </div>
        </div>

        <div className="bg-white rounded-xl p-5 border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>Portfolio Items</span>
            <FileText className="h-4 w-4 text-[#2767B5]" />
          </div>
          <div className="text-3xl font-bold text-[#12203A] mt-2">
            {m ? m.portfolioItems : '—'}
          </div>
          <div className="text-xs text-slate-500 mt-1">Projects &amp; verified/uploaded documents</div>
        </div>
      </div>

      {/* Matching Opportunities Preview */}
      <div className="bg-white rounded-xl p-6 border border-slate-200 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-[#12203A]">Opportunities vs. Your Confirmed Skills</h2>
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
    </DashboardLayout>
  );
}
