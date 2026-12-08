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
    <div id="home" className="min-h-screen bg-[#F4F7FA] text-slate-900">
      {/* Sticky Navbar */}
      <header className="bg-white/90 backdrop-blur-md sticky top-0 z-30 border-b border-slate-200/80">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-[#176B87] to-[#16A6A1] flex items-center justify-center font-bold text-white shadow-sm">
              SB
            </div>
            <div>
              <span className="font-display font-bold text-lg tracking-tight text-[#10243A] block leading-none">
                SkillBridge
              </span>
              <span className="text-[10px] font-semibold text-[#176B87]">
                Connect Skills. Build Careers.
              </span>
            </div>
          </Link>

          <nav className="hidden md:flex items-center gap-8 text-sm font-medium text-slate-600">
            <a href="#home" className="hover:text-[#10243A] transition-colors">Home</a>
            <a href="#roles" className="hover:text-[#10243A] transition-colors">About</a>
            <a href="#features" className="hover:text-[#10243A] transition-colors">Features</a>
            <a href="#contact" className="hover:text-[#10243A] transition-colors">Contact</a>
          </nav>

          <div className="flex items-center gap-3">
            <Link to="/login" className="px-4 py-2 text-sm font-semibold text-slate-700 hover:text-[#10243A]">
              Login
            </Link>
            <Link
              to="/select-role"
              className="px-5 py-2 rounded-full bg-gradient-to-r from-[#176B87] to-[#16A6A1] hover:opacity-95 text-sm font-semibold text-white shadow-sm transition-all"
            >
              Get Started
            </Link>
          </div>
        </div>
      </header>

      {/* Modern Gradient Hero */}
      <section className="relative overflow-hidden bg-gradient-to-br from-[#0E1E33] via-[#122D48] to-[#15526B] text-white py-20 px-6">
        <div className="max-w-7xl mx-auto grid lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-7">
            <span className="inline-flex items-center gap-2 rounded-full bg-white/10 border border-white/15 px-4 py-1.5 text-xs font-semibold text-[#5EEAD4] mb-5">
              <Sparkles className="h-3.5 w-3.5" />
              Connect Skills. Build Careers.
            </span>
            <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight leading-tight">
              Bridge the Gap Between Education and Industry.
            </h1>
            <p className="mt-5 text-lg text-slate-200 max-w-2xl leading-relaxed">
              An intelligent platform connecting student capabilities, academic learning, and real-world industry requirements.
            </p>
            <div className="mt-8 flex flex-wrap gap-4">
              <a
                href="#how-it-works"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-full border border-white/25 hover:bg-white/10 font-semibold text-white transition-colors"
              >
                Explore Platform
              </a>
              <Link
                to="/select-role"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-gradient-to-r from-[#16A6A1] to-[#14B8A6] hover:opacity-95 font-semibold text-[#0F1E33] shadow-lg transition-all"
              >
                Get Started <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="bg-white/10 border border-white/15 backdrop-blur-md rounded-2xl p-6 shadow-xl">
              <div className="text-xs font-bold uppercase tracking-wider text-[#5EEAD4]">
                Live Platform Statistics
              </div>
              <div className="mt-4 grid grid-cols-2 gap-4">
                <div className="bg-[#0E1E33]/80 rounded-xl p-4 border border-white/10">
                  <div className="font-display text-2xl font-bold text-white">
                    {insights?.counts.onet_skills ?? '—'}
                  </div>
                  <div className="text-xs text-slate-300 mt-1">Standardized Skills</div>
                </div>
                <div className="bg-[#0E1E33]/80 rounded-xl p-4 border border-white/10">
                  <div className="font-display text-2xl font-bold text-white">
                    {insights?.counts.onet_occupations ?? '—'}
                  </div>
                  <div className="text-xs text-slate-300 mt-1">Career Occupations</div>
                </div>
                <div className="bg-[#0E1E33]/80 rounded-xl p-4 border border-white/10">
                  <div className="font-display text-2xl font-bold text-[#5EEAD4]">
                    {insights?.counts.published_jobs ?? '—'}
                  </div>
                  <div className="text-xs text-slate-300 mt-1">Active Opportunities</div>
                </div>
                <div className="bg-[#0E1E33]/80 rounded-xl p-4 border border-white/10">
                  <div className="font-display text-2xl font-bold text-white">
                    {insights?.counts.mapped_courses ?? '—'}
                  </div>
                  <div className="text-xs text-slate-300 mt-1">Mapped Courses</div>
                </div>
              </div>
              <p className="mt-4 text-xs text-slate-300">
                Real counts pulled live from SkillBridge PostgreSQL records.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Platform Overview — 4 Stakeholder Cards */}
      <section id="roles" className="max-w-7xl mx-auto px-6 py-16">
        <div className="text-center max-w-2xl mx-auto mb-10">
          <h2 className="font-display text-3xl font-bold text-[#10243A]">Built for Every Stakeholder</h2>
          <p className="mt-2 text-slate-600 text-sm">
            Separate role-based workspaces keep student portfolios, industry hiring, and academic planning organized.
          </p>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {[
            {
              title: 'Students',
              icon: <GraduationCap className="h-6 w-6 text-[#176B87]" />,
              desc: 'Build your profile, showcase skills and verified projects, analyze skill gaps, and apply to matching roles.',
            },
            {
              title: 'Industry',
              icon: <Briefcase className="h-6 w-6 text-[#16A6A1]" />,
              desc: 'Publish jobs and internships, discover skilled candidates transparently, and review shared portfolios.',
            },
            {
              title: 'Academicians',
              icon: <BookOpen className="h-6 w-6 text-[#176B87]" />,
              desc: 'Manage courses and learning outcomes, map coursework to industry standards, and guide student growth.',
            },
            {
              title: 'Institutions',
              icon: <Building2 className="h-6 w-6 text-[#16A6A1]" />,
              desc: 'Monitor academic and industry alignment, verify institutional records, and oversee account approvals.',
            },
          ].map((role) => (
            <div key={role.title} className="sb-card p-6 hover:-translate-y-0.5 transition-all">
              <div className="h-11 w-11 rounded-xl bg-gradient-to-br from-sky-50 to-teal-50 flex items-center justify-center mb-4">
                {role.icon}
              </div>
              <h3 className="font-display text-lg font-bold text-[#10243A]">{role.title}</h3>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">{role.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="bg-white border-y border-slate-200/80 py-16 px-6">
        <div className="max-w-7xl mx-auto">
          <h2 className="font-display text-3xl font-bold text-[#10243A] text-center">How It Works</h2>
          <p className="mt-2 text-slate-600 text-center max-w-2xl mx-auto text-sm">
            Four transparent steps from uploading your resume to closing skill gaps and landing roles.
          </p>
          <div className="mt-10 grid md:grid-cols-4 gap-6">
            {[
              {
                step: '01',
                title: 'Build Your Profile',
                desc: 'Add academics, skills, projects, and resumes in one structured place.',
                icon: <Layers className="h-5 w-5 text-[#176B87]" />,
              },
              {
                step: '02',
                title: 'AI Skill Mapping',
                desc: 'AI extracts skills from resumes and maps them to O*NET standards for your review.',
                icon: <Compass className="h-5 w-5 text-[#16A6A1]" />,
              },
              {
                step: '03',
                title: 'Compare & Verify',
                desc: 'Verify skills with project proof or quizzes and spot missing skills for target jobs.',
                icon: <CheckCircle2 className="h-5 w-5 text-[#176B87]" />,
              },
              {
                step: '04',
                title: 'Match & Grow',
                desc: 'Get matched with internships and follow a clear learning roadmap.',
                icon: <ShieldCheck className="h-5 w-5 text-[#16A6A1]" />,
              },
            ].map((item) => (
              <div key={item.step} className="rounded-2xl bg-[#F4F7FA] p-6 border border-slate-200/80">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#176B87]">STEP {item.step}</span>
                  {item.icon}
                </div>
                <h3 className="font-display mt-3 font-bold text-[#10243A]">{item.title}</h3>
                <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Featured Opportunities + Key Features + Top Demanded Skills */}
      <section id="features" className="max-w-7xl mx-auto px-6 py-16 grid lg:grid-cols-12 gap-8">
        <div className="lg:col-span-7 sb-card p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-display text-lg font-bold text-[#10243A]">Featured Opportunities</h3>
            <Link to="/login" className="text-sm font-semibold text-[#176B87] hover:underline">
              Sign in to apply →
            </Link>
          </div>
          <div className="space-y-3">
            {insights?.featuredOpportunities.map((opp) => (
              <div
                key={opp.id}
                className="flex items-center justify-between p-4 rounded-xl bg-[#F4F7FA] border border-slate-200/70"
              >
                <div>
                  <div className="font-semibold text-[#10243A]">{opp.title}</div>
                  <div className="text-xs text-slate-600 mt-0.5">
                    {opp.organization_name} · {opp.location} · {opp.work_mode}
                  </div>
                </div>
                <span className="rounded-full bg-white border border-slate-200 px-3 py-1 text-xs font-semibold text-[#176B87] capitalize">
                  {opp.opportunity_type.replace('_', ' ')}
                </span>
              </div>
            )) ?? <div className="text-sm text-slate-500">Connecting to live platform listings...</div>}
          </div>
        </div>

        <div className="lg:col-span-5 space-y-6">
          <div className="sb-card p-6">
            <h3 className="font-display text-lg font-bold text-[#10243A] mb-3">Key Capabilities</h3>
            <div className="space-y-2.5">
              {[
                { title: 'AI Skill Mapping', desc: 'Extracts technical & soft skills from resumes with student review.' },
                { title: 'Explainable Job Matching', desc: 'Shows matched skills vs. missing skills for every role.' },
                { title: 'Curriculum Alignment', desc: 'Connects academic coursework directly to industry demand.' },
              ].map((feat) => (
                <div key={feat.title} className="p-3 rounded-xl bg-[#F4F7FA] border border-slate-200/70">
                  <div className="font-semibold text-sm text-[#10243A]">{feat.title}</div>
                  <div className="text-xs text-slate-600 mt-0.5">{feat.desc}</div>
                </div>
              ))}
            </div>
          </div>

          {insights?.topDemandedSkills && insights.topDemandedSkills.length > 0 && (
            <div className="sb-card p-6">
              <h3 className="font-display text-base font-bold text-[#10243A] mb-3">In-Demand Skills</h3>
              <div className="space-y-2.5">
                {insights.topDemandedSkills.map((sk) => (
                  <div key={sk.external_id} className="flex items-center justify-between text-xs">
                    <div>
                      <span className="font-semibold text-[#10243A]">{sk.name}</span>{' '}
                      <span className="text-slate-400">({sk.external_id})</span>
                    </div>
                    <span className="rounded-full bg-teal-50 text-[#176B87] px-2.5 py-0.5 font-semibold">
                      {sk.demand_count} role{sk.demand_count === 1 ? '' : 's'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      <footer id="contact" className="bg-[#0E1E33] text-slate-400 py-8 px-6 border-t border-white/10">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-sm">
          <div>SkillBridge — Connect Skills. Build Careers.</div>
          <div className="flex gap-6">
            <a href="#roles" className="hover:text-white">About</a>
            <a href="#contact" className="hover:text-white">Contact</a>
            <Link to="/login" className="hover:text-white">Privacy</Link>
            <Link to="/select-role" className="hover:text-white">Terms</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
