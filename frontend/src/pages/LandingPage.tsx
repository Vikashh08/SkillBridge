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
    <div id="home" className="min-h-screen bg-[#F6F8FB] text-slate-900">
      {/* Clean Sticky Glass Navbar */}
      <header className="bg-white/85 backdrop-blur-md sticky top-0 z-30 border-b border-slate-200/80">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-[#0F7694] to-[#14B8A6] flex items-center justify-center font-bold text-white shadow-sm">
              SB
            </div>
            <span className="font-bold text-lg tracking-tight text-[#0F1E33]">SkillBridge</span>
          </Link>

          <nav className="hidden md:flex items-center gap-8 text-sm font-medium text-slate-600">
            <a href="#home" className="hover:text-[#0F1E33] transition-colors">Home</a>
            <a href="#roles" className="hover:text-[#0F1E33] transition-colors">About</a>
            <a href="#how-it-works" className="hover:text-[#0F1E33] transition-colors">Features</a>
            <a href="#contact" className="hover:text-[#0F1E33] transition-colors">Contact</a>
          </nav>

          <div className="flex items-center gap-3">
            <Link to="/login" className="px-4 py-2 text-sm font-semibold text-slate-700 hover:text-[#0F1E33]">
              Login
            </Link>
            <Link
              to="/select-role"
              className="px-4 py-2 rounded-full bg-[#0F1E33] hover:bg-[#0F7694] text-sm font-semibold text-white transition-colors shadow-sm"
            >
              Get Started
            </Link>
          </div>
        </div>
      </header>

      {/* Airy Modern Hero */}
      <section className="relative overflow-hidden bg-gradient-to-b from-[#0F1E33] via-[#122944] to-[#133854] text-white py-24 px-6">
        <div className="max-w-4xl mx-auto text-center">
          <span className="inline-flex items-center gap-2 rounded-full bg-white/10 border border-white/15 px-4 py-1.5 text-xs font-semibold text-[#5EEAD4] mb-6">
            <Sparkles className="h-3.5 w-3.5" />
            Connect Skills. Build Careers.
          </span>
          <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight leading-tight">
            Bridge the Gap Between Education and Industry.
          </h1>
          <p className="mt-5 text-lg text-slate-300 max-w-2xl mx-auto leading-relaxed">
            An intelligent platform connecting student capabilities, academic learning, and real-world industry requirements.
          </p>
          <div className="mt-9 flex flex-wrap justify-center gap-4">
            <Link
              to="/select-role"
              className="inline-flex items-center gap-2 px-7 py-3.5 rounded-full bg-[#14B8A6] hover:bg-teal-400 font-semibold text-[#0F1E33] shadow-lg transition-all"
            >
              Get Started <ArrowRight className="h-4 w-4" />
            </Link>
            <a
              href="#how-it-works"
              className="inline-flex items-center gap-2 px-7 py-3.5 rounded-full border border-white/25 hover:bg-white/10 font-semibold text-white transition-colors"
            >
              Explore Platform
            </a>
          </div>

          {/* Floating Real Stats Bar */}
          <div className="mt-14 grid grid-cols-2 sm:grid-cols-4 gap-4 bg-white/5 border border-white/10 backdrop-blur-md rounded-2xl p-5">
            <div>
              <div className="text-2xl font-bold text-white">{insights?.counts.onet_skills ?? '—'}</div>
              <div className="text-xs text-slate-300 mt-0.5">Standardized Skills</div>
            </div>
            <div>
              <div className="text-2xl font-bold text-white">{insights?.counts.onet_occupations ?? '—'}</div>
              <div className="text-xs text-slate-300 mt-0.5">Career Paths</div>
            </div>
            <div>
              <div className="text-2xl font-bold text-[#5EEAD4]">{insights?.counts.published_jobs ?? '—'}</div>
              <div className="text-xs text-slate-300 mt-0.5">Active Jobs</div>
            </div>
            <div>
              <div className="text-2xl font-bold text-white">{insights?.counts.mapped_courses ?? '—'}</div>
              <div className="text-xs text-slate-300 mt-0.5">Mapped Courses</div>
            </div>
          </div>
        </div>
      </section>

      {/* Four Stakeholder Portals */}
      <section id="roles" className="max-w-6xl mx-auto px-6 py-20">
        <div className="text-center max-w-xl mx-auto mb-12">
          <h2 className="text-3xl font-bold text-[#0F1E33] tracking-tight">Designed for Clarity</h2>
          <p className="mt-2.5 text-slate-600 text-sm">
            Every user gets a clean, focused workspace tailored to their goals.
          </p>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {[
            {
              title: 'Students',
              icon: <GraduationCap className="h-6 w-6 text-[#0F7694]" />,
              desc: 'Build a verified skill portfolio, spot job gaps, and follow a guided learning plan.',
            },
            {
              title: 'Industry',
              icon: <Briefcase className="h-6 w-6 text-[#14B8A6]" />,
              desc: 'Publish internships & jobs and discover candidates backed by verified skills.',
            },
            {
              title: 'Academicians',
              icon: <BookOpen className="h-6 w-6 text-[#0F7694]" />,
              desc: 'Align course outcomes with real industry demand effortlessly.',
            },
            {
              title: 'Institutions',
              icon: <Building2 className="h-6 w-6 text-[#14B8A6]" />,
              desc: 'Track placement readiness, approve accounts, and verify academic credentials.',
            },
          ].map((role) => (
            <div key={role.title} className="sb-card p-6 hover:-translate-y-0.5 transition-all">
              <div className="h-11 w-11 rounded-xl bg-slate-100 flex items-center justify-center mb-4">
                {role.icon}
              </div>
              <h3 className="text-lg font-bold text-[#0F1E33]">{role.title}</h3>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">{role.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Simple 4-Step Flow */}
      <section id="how-it-works" className="bg-white border-y border-slate-200/80 py-20 px-6">
        <div className="max-w-6xl mx-auto">
          <div className="text-center max-w-xl mx-auto mb-12">
            <h2 className="text-3xl font-bold text-[#0F1E33] tracking-tight">How SkillBridge Works</h2>
            <p className="mt-2 text-sm text-slate-600">Simple steps from resume upload to career readiness.</p>
          </div>
          <div className="grid md:grid-cols-4 gap-6">
            {[
              { step: '01', title: 'Create Profile', desc: 'Add education, projects, and upload a resume.', icon: <Layers className="h-5 w-5 text-[#0F7694]" /> },
              { step: '02', title: 'Review AI Skills', desc: 'Approve skills spotted by AI on your profile.', icon: <Compass className="h-5 w-5 text-[#14B8A6]" /> },
              { step: '03', title: 'Verify & Check Gaps', desc: 'Attach proof and see what jobs ask for.', icon: <CheckCircle2 className="h-5 w-5 text-[#0F7694]" /> },
              { step: '04', title: 'Apply With Confidence', desc: 'Get matched with roles and close missing gaps.', icon: <ShieldCheck className="h-5 w-5 text-[#14B8A6]" /> },
            ].map((item) => (
              <div key={item.step} className="rounded-2xl bg-[#F6F8FB] p-6 border border-slate-200/70">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-bold text-[#0F7694]">STEP {item.step}</span>
                  {item.icon}
                </div>
                <h3 className="font-bold text-[#0F1E33]">{item.title}</h3>
                <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <footer id="contact" className="bg-[#0F1E33] text-slate-400 py-10 px-6">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-sm">
          <div className="font-medium text-slate-300">SkillBridge — Connect Skills. Build Careers.</div>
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
