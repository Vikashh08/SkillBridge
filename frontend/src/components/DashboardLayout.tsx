import React, { useEffect, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Award,
  BadgeCheck,
  BarChart3,
  Bell,
  BookOpen,
  Briefcase,
  Compass,
  FileSpreadsheet,
  FileText,
  FolderGit2,
  GraduationCap,
  Layers,
  LayoutDashboard,
  Lock,
  LogOut,
  Map,
  ShieldCheck,
  Sparkles,
  Target,
  Trophy,
  UserCheck,
  Users,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import type { UserRole } from '../types';

interface NavItem {
  label: string;
  to: string;
  icon: React.ReactNode;
  section?: string;
}

const NAV_BY_ROLE: Record<UserRole, NavItem[]> = {
  student: [
    { label: 'Student Dashboard', to: '/student', icon: <LayoutDashboard className="h-4 w-4" />, section: 'Student Portal' },
    { label: 'Student Profile', to: '/student/profile', icon: <UserCheck className="h-4 w-4" /> },
    { label: 'Academic Details', to: '/student/academics', icon: <GraduationCap className="h-4 w-4" /> },
    { label: 'Skills Management', to: '/student/skills', icon: <Sparkles className="h-4 w-4" /> },
    { label: 'Resume Management', to: '/student/resumes', icon: <FileSpreadsheet className="h-4 w-4" /> },
    { label: 'Project Portfolio', to: '/student/projects', icon: <FolderGit2 className="h-4 w-4" /> },
    { label: 'Certifications', to: '/student/certifications', icon: <BadgeCheck className="h-4 w-4" /> },
    { label: 'Achievements', to: '/student/achievements', icon: <Trophy className="h-4 w-4" /> },
    { label: 'Career Preferences', to: '/student/career-preferences', icon: <Target className="h-4 w-4" /> },
    { label: 'Skill Verification', to: '/student/verification', icon: <Award className="h-4 w-4" /> },
    { label: 'Skill Gap Analysis', to: '/student/skill-gap', icon: <Compass className="h-4 w-4" />, section: 'Opportunities & AI' },
    { label: 'Jobs & Internships', to: '/student/jobs', icon: <Briefcase className="h-4 w-4" /> },
    { label: 'Learning Roadmap', to: '/student/roadmap', icon: <Map className="h-4 w-4" /> },
    { label: 'Portfolio Summary', to: '/student/portfolio', icon: <FileText className="h-4 w-4" /> },
    { label: 'O*NET Taxonomy', to: '/taxonomy', icon: <Layers className="h-4 w-4" /> },
  ],
  industry: [
    { label: 'Overview', to: '/industry', icon: <LayoutDashboard className="h-4 w-4" /> },
    { label: 'Jobs & Candidates', to: '/industry/jobs', icon: <Briefcase className="h-4 w-4" /> },
    { label: 'O*NET Taxonomy', to: '/taxonomy', icon: <Layers className="h-4 w-4" /> },
  ],
  academician: [
    { label: 'Curriculum Overview', to: '/academician', icon: <BookOpen className="h-4 w-4" /> },
    { label: 'O*NET Taxonomy', to: '/taxonomy', icon: <Layers className="h-4 w-4" /> },
  ],
  institution: [
    { label: 'Institution Analytics', to: '/institution', icon: <BarChart3 className="h-4 w-4" /> },
    { label: 'Curriculum Heatmap', to: '/academician', icon: <GraduationCap className="h-4 w-4" /> },
    { label: 'Access & Governance', to: '/institution/governance', icon: <ShieldCheck className="h-4 w-4" /> },
    { label: 'O*NET Taxonomy', to: '/taxonomy', icon: <Layers className="h-4 w-4" /> },
  ],
};

export function DashboardLayout({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    if (!user || user.status !== 'active') return;
    apiRequest<{ unreadCount: number }>('/api/notifications')
      .then((d) => setUnreadCount(d.unreadCount))
      .catch(() => setUnreadCount(0));
  }, [user]);

  const items = user ? NAV_BY_ROLE[user.activeRole] : [];

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen flex bg-[#F1F5F9]">
      {/* Deep Navy Sidebar (#12203A) */}
      <aside className="w-64 bg-[#12203A] text-slate-100 flex flex-col shrink-0">
        <div className="px-5 py-5 border-b border-white/10">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-[#2767B5] to-[#1AA097] flex items-center justify-center font-bold text-white shadow-sm">
              SB
            </div>
            <div>
              <div className="font-semibold text-base tracking-tight text-white">SkillBridge</div>
              <div className="text-[10px] text-[#1AA097] font-semibold uppercase tracking-wider">
                O*NET Career Portal
              </div>
            </div>
          </Link>
        </div>

        <nav className="flex-1 px-3 py-3 space-y-0.5 overflow-y-auto">
          {items.map((item) => (
            <React.Fragment key={item.to}>
              {item.section && (
                <div className="px-3 pt-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  {item.section}
                </div>
              )}
              <NavLink
                to={item.to}
                end={item.to === `/${user?.activeRole}`}
                className={({ isActive }) =>
                  `flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium transition-all ${
                    isActive
                      ? 'bg-[#2767B5] text-white shadow-sm'
                      : 'text-slate-300 hover:bg-white/10 hover:text-white'
                  }`
                }
              >
                {item.icon}
                <span className="truncate">{item.label}</span>
              </NavLink>
            </React.Fragment>
          ))}

          <div className="px-3 pt-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Account
          </div>
          <NavLink
            to="/notifications"
            className={({ isActive }) =>
              `flex items-center justify-between px-3 py-2 rounded-lg text-[13px] font-medium transition-colors ${
                isActive
                  ? 'bg-[#2767B5] text-white shadow-sm'
                  : 'text-slate-300 hover:bg-white/10 hover:text-white'
              }`
            }
          >
            <span className="flex items-center gap-2.5">
              <Bell className="h-4 w-4" />
              <span>Notifications</span>
            </span>
            {unreadCount > 0 && (
              <span className="rounded-full bg-[#1AA097] px-2 py-0.5 text-[11px] font-bold text-white">
                {unreadCount}
              </span>
            )}
          </NavLink>
          <NavLink
            to="/settings/security"
            className={({ isActive }) =>
              `flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium transition-colors ${
                isActive
                  ? 'bg-[#2767B5] text-white shadow-sm'
                  : 'text-slate-300 hover:bg-white/10 hover:text-white'
              }`
            }
          >
            <Lock className="h-4 w-4" />
            <span>Security &amp; Sessions</span>
          </NavLink>
        </nav>

        <div className="p-4 border-t border-white/10">
          {user && (
            <div className="mb-3">
              <div className="text-sm font-medium text-white truncate">{user.fullName}</div>
              <div className="text-xs text-slate-400 truncate">{user.email}</div>
              <span className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-[#1AA097]/20 px-2.5 py-0.5 text-[11px] font-medium text-[#1AA097] capitalize">
                <Users className="h-3 w-3" />
                {user.activeRole}
              </span>
            </div>
          )}
          <button
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 rounded-lg border border-white/15 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-white/10 transition-colors"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-white border-b border-slate-200 px-6 lg:px-8 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
          <div>
            <h1 className="text-xl lg:text-2xl font-bold text-[#12203A] tracking-tight">{title}</h1>
            {subtitle && <p className="text-sm text-slate-600 mt-0.5">{subtitle}</p>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2.5 shrink-0">{actions}</div>}
        </header>
        <main className="flex-1 p-6 lg:p-8 max-w-7xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
