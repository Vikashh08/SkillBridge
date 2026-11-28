import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  Briefcase,
  Building2,
  CheckCircle2,
  Compass,
  GraduationCap,
  Layers,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { apiRequest } from '../api/client';

interface PublicInsights {
  counts: {
    published_jobs: number;
    onet_skills: number;
    onet_occupations: number;
    mapped_courses: number;
  };
  topDemandedSkills: Array<{ name: string; external_id: string; demand_count: number }>;
  featuredOpportunities: Array<{
    id: string;
    title: string;
    opportunity_type: string;
    location: string;
    work_mode: string;
    organization_name: string;
  }>;
}

export function LandingPage() {
  const [insights, setInsights] = useState<PublicInsights | null>(null);

  useEffect(() => {
    apiRequest<PublicInsights>('/api/analytics/public-insights')
      .then(setInsights)
      .catch(() => setInsights(null));
  }, []);

  return (
    <div className="min-h-screen bg-[#F1F5F9] text-slate-900">
      {/* Top Navbar */}
      <header className="bg-[#12203A] text-white sticky top-0 z-30 border-b border-white/10">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-lg bg-[#2767B5] flex items-center justify-center font-bold">
              SB
            </div>
            <span className="font-bold text-lg tracking-tight">SkillBridge</span>
          </Link>
          <nav className="hidden md:flex items-center gap-7 text-sm text-slate-300">
            <a href="#features" className="hover:text-white transition-colors">Features</a>
            <a href="#how-it-works" className="hover:text-white transition-colors">How It Works</a>
            <a href="#roles" className="hover:text-white transition-colors">For Students</a>
            <a href="#opportunities" className="hover:text-white transition-colors">For Industry</a>
          </nav>
          <div className="flex items-center gap-3">
            <Link
              to="/login"
              className="px-4 py-2 text-sm font-medium text-slate-200 hover:text-white transition-colors"
            >
              Sign In
            </Link>
            <Link
              to="/register"
              className="px-4 py-2 rounded-lg bg-[#2767B5] hover:bg-blue-600 text-sm font-semibold text-white transition-colors"
            >
              Get Started
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="bg-[#12203A] text-white py-20 px-6">
        <div className="max-w-7xl mx-auto grid lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-7">
            <span className="inline-flex items-center gap-2 rounded-full bg-[#1AA097]/20 border border-[#1AA097]/40 px-3.5 py-1 text-xs font-semibold text-[#1AA097] mb-5">
              <Sparkles className="h-3.5 w-3.5" />
              O*NET Taxonomy Mapping &amp; Explainable AI
            </span>
            <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight leading-tight">
              Bridge Your Skills to Your Future.
            </h1>
            <p className="mt-5 text-lg text-slate-300 max-w-2xl leading-relaxed">
              SkillBridge connects Students, Industry Recruiters, Academicians, and Institutions
              through secure role-based access, O*NET-standardized skill mapping, transparent
              skill-gap analysis, and verified digital portfolios.
            </p>
            <div className="mt-8 flex flex-wrap gap-4">
              <Link
                to="/register"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#2767B5] hover:bg-blue-600 font-semibold text-white shadow-sm transition-colors"
              >
                Get Started <ArrowRight className="h-4 w-4" />
              </Link>
              <a
                href="#how-it-works"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg border border-white/25 hover:bg-white/10 font-semibold text-white transition-colors"
              >
                Explore How It Works
              </a>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="bg-[#1B2E52] border border-white/10 rounded-2xl p-6 shadow-xl">
              <div className="text-xs font-semibold uppercase tracking-wider text-[#1AA097]">
                Live Platform Coverage
              </div>
              <div className="mt-4 grid grid-cols-2 gap-4">
                <div className="bg-[#12203A] rounded-xl p-4 border border-white/5">
                  <div className="text-2xl font-bold text-white">
                    {insights?.counts.onet_skills ?? '—'}
                  </div>
                  <div className="text-xs text-slate-300 mt-1">O*NET Skill Concepts</div>
                </div>
                <div className="bg-[#12203A] rounded-xl p-4 border border-white/5">
                  <div className="text-2xl font-bold text-white">
                    {insights?.counts.onet_occupations ?? '—'}
                  </div>
                  <div className="text-xs text-slate-300 mt-1">O*NET Target Roles</div>
                </div>
                <div className="bg-[#12203A] rounded-xl p-4 border border-white/5">
                  <div className="text-2xl font-bold text-[#1AA097]">
                    {insights?.counts.published_jobs ?? '—'}
                  </div>
                  <div className="text-xs text-slate-300 mt-1">Active Opportunities</div>
                </div>
                <div className="bg-[#12203A] rounded-xl p-4 border border-white/5">
                  <div className="text-2xl font-bold text-white">
                    {insights?.counts.mapped_courses ?? '—'}
                  </div>
                  <div className="text-xs text-slate-300 mt-1">Mapped Courses</div>
                </div>
              </div>
              <p className="mt-4 text-xs text-slate-400">
                Metrics reflect real records stored in the SkillBridge PostgreSQL database.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Four Role Cards */}
      <section id="roles" className="max-w-7xl mx-auto px-6 py-16">
        <div className="text-center max-w-2xl mx-auto">
          <h2 className="text-3xl font-bold text-[#12203A]">Four Role-Based Portals</h2>
          <p className="mt-2 text-slate-600">
            Default-deny backend authorization ensures every stakeholder accesses only permitted data and workflows.
          </p>
        </div>
        <div className="mt-10 grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {[
            {
              title: 'Students',
              icon: <GraduationCap className="h-6 w-6 text-[#2767B5]" />,
              desc: 'Build O*NET-mapped skill profiles, review resume extractions, manage portfolio privacy, and close skill gaps.',
            },
            {
              title: 'Industry & Recruiters',
              icon: <Briefcase className="h-6 w-6 text-[#1AA097]" />,
              desc: 'Publish jobs and internships, inspect transparent skill-match explanations, and review approved portfolios.',
            },
            {
              title: 'Academicians',
              icon: <BookOpen className="h-6 w-6 text-[#2767B5]" />,
              desc: 'Map course learning outcomes to O*NET skills, visualize curriculum heatmaps, and review advisory gap reports.',
            },
            {
              title: 'Institutions',
              icon: <Building2 className="h-6 w-6 text-[#1AA097]" />,
              desc: 'Monitor department skill coverage, industry demand trends, privileged role approvals, and audit trails.',
            },
          ].map((role) => (
            <div key={role.title} className="bg-white rounded-xl p-6 border border-slate-200 shadow-sm">
              <div className="h-11 w-11 rounded-lg bg-[#F1F5F9] flex items-center justify-center mb-4">
                {role.icon}
              </div>
              <h3 className="text-lg font-semibold text-[#12203A]">{role.title}</h3>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">{role.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="bg-white border-y border-slate-200 py-16 px-6">
        <div className="max-w-7xl mx-auto">
          <h2 className="text-3xl font-bold text-[#12203A] text-center">
            Transparent AI Skill-Matching Pipeline
          </h2>
          <p className="mt-2 text-slate-600 text-center max-w-2xl mx-auto">
            AI proposals are always separated from confirmed competence and require human review.
          </p>
          <div className="mt-10 grid md:grid-cols-4 gap-6">
            {[
              {
                step: '01',
                title: 'Extract & Retain Evidence',
                desc: 'Resumes, job descriptions, and course outcomes are parsed while keeping exact supporting text spans.',
                icon: <Layers className="h-5 w-5 text-[#2767B5]" />,
              },
              {
                step: '02',
                title: 'Map to O*NET Concepts',
                desc: 'Phrases normalize to O*NET 29.1 identifiers with confidence scores and user review status.',
                icon: <Compass className="h-5 w-5 text-[#1AA097]" />,
              },
              {
                step: '03',
                title: 'Explainable Gap Scoring',
                desc: 'Required vs. preferred skills combine with vector similarity to highlight matches and unsubmitted gaps.',
                icon: <CheckCircle2 className="h-5 w-5 text-[#2767B5]" />,
              },
              {
                step: '04',
                title: 'Actionable Roadmaps',
                desc: 'Students receive curated learning milestones; faculty receive advisory curriculum insights.',
                icon: <ShieldCheck className="h-5 w-5 text-[#1AA097]" />,
              },
            ].map((item) => (
              <div key={item.step} className="rounded-xl bg-[#F1F5F9] p-5 border border-slate-200">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#2767B5]">STEP {item.step}</span>
                  {item.icon}
                </div>
                <h3 className="mt-3 font-semibold text-[#12203A]">{item.title}</h3>
                <p className="mt-1.5 text-sm text-slate-600">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Featured Opportunities & Live Skill Demand */}
      <section id="opportunities" className="max-w-7xl mx-auto px-6 py-16 grid lg:grid-cols-12 gap-8">
        <div className="lg:col-span-7 bg-white rounded-xl p-6 border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-bold text-[#12203A]">Featured Opportunities</h3>
            <Link to="/login" className="text-sm font-medium text-[#2767B5] hover:underline">
              Sign in to apply
            </Link>
          </div>
          <div className="space-y-3">
            {insights?.featuredOpportunities.map((opp) => (
              <div
                key={opp.id}
                className="flex items-center justify-between p-4 rounded-lg bg-[#F1F5F9] border border-slate-200"
              >
                <div>
                  <div className="font-semibold text-[#12203A]">{opp.title}</div>
                  <div className="text-xs text-slate-600 mt-0.5">
                    {opp.organization_name} · {opp.location} · {opp.work_mode}
                  </div>
                </div>
                <span className="rounded-full bg-white border border-slate-200 px-3 py-1 text-xs font-medium text-[#2767B5] capitalize">
                  {opp.opportunity_type.replace('_', ' ')}
                </span>
              </div>
            )) ?? <div className="text-sm text-slate-500">Connect backend API to view live postings.</div>}
          </div>
        </div>

        <div id="features" className="lg:col-span-5 bg-white rounded-xl p-6 border border-slate-200 shadow-sm">
          <h3 className="text-lg font-bold text-[#12203A] mb-4">In-Demand O*NET Skills</h3>
          <div className="space-y-3">
            {insights?.topDemandedSkills.map((sk) => (
              <div key={sk.external_id} className="flex items-center justify-between">
                <div>
                  <div className="text-sm font-medium text-[#12203A]">{sk.name}</div>
                  <div className="text-xs text-slate-500">O*NET {sk.external_id}</div>
                </div>
                <span className="rounded-md bg-[#1AA097]/15 text-[#1AA097] px-2.5 py-1 text-xs font-semibold">
                  {sk.demand_count} posting{sk.demand_count === 1 ? '' : 's'}
                </span>
              </div>
            )) ?? <div className="text-sm text-slate-500">Loading skill demand...</div>}
          </div>
        </div>
      </section>

      <footer className="bg-[#12203A] text-slate-400 py-8 px-6 border-t border-white/10">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-sm">
          <div>SkillBridge — Academia–Industry Collaboration with O*NET Skill Taxonomy</div>
          <div className="flex gap-6">
            <a href="#how-it-works" className="hover:text-white">About</a>
            <a href="#roles" className="hover:text-white">Contact</a>
            <Link to="/login" className="hover:text-white">Privacy &amp; Security</Link>
            <Link to="/register" className="hover:text-white">Terms</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
