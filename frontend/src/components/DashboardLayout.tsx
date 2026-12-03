import React, { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  BookOpen,
  Briefcase,
  FileText,
  GraduationCap,
  Layers,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import type { UserRole } from '../types';

interface NavItem {
  label: string;
  to: string;
  icon: React.ReactNode;
  matchPrefixes?: string[];
}

const NAV_BY_ROLE: Record<UserRole, NavItem[]> = {
  student: [
    { label: 'Dashboard', to: '/student', icon: <LayoutDashboard className="h-4 w-4" /> },
    {
      label: 'Profile & Academics',
      to: '/student/profile',
      icon: <UserCheck className="h-4 w-4" />,
      matchPrefixes: ['/student/profile', '/student/academics', '/student/career-preferences'],
    },
    {
      label: 'Skills & Proof',
      to: '/student/skills',
      icon: <Sparkles className="h-4 w-4" />,
      matchPrefixes: ['/student/skills', '/student/verification'],
    },
    {
      label: 'Resume & Portfolio',
      to: '/student/resumes',
      icon: <FileText className="h-4 w-4" />,
      matchPrefixes: [
        '/student/resumes',
        '/student/projects',
        '/student/certifications',
        '/student/achievements',
        '/student/portfolio',
      ],
    },
    {
      label: 'Jobs & Skill Gap',
      to: '/student/jobs',
      icon: <Briefcase className="h-4 w-4" />,
      matchPrefixes: ['/student/jobs', '/student/skill-gap', '/student/roadmap'],
    },
    { label: 'Explore Skills', to: '/taxonomy', icon: <Layers className="h-4 w-4" /> },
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
  const location = useLocation();
  const [unreadCount, setUnreadCount] = useState(0);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (!user || user.status !== 'active') return;
    apiRequest<{ unreadCount: number }>('/api/notifications')
      .then((d) => setUnreadCount(d.unreadCount))
      .catch(() => setUnreadCount(0));
  }, [user]);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  const items = user ? NAV_BY_ROLE[user.activeRole] : [];

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const isNavActive = (item: NavItem, routerActive: boolean) => {
    if (item.matchPrefixes) {
      return item.matchPrefixes.some((prefix) => location.pathname.startsWith(prefix));
    }
    return routerActive;
  };

  const sidebarContent = (
    <div className="flex flex-col h-full">
      <div className="px-5 py-5 border-b border-white/10 flex items-center justify-between">
        <Link to="/" className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-[#2767B5] to-[#1AA097] flex items-center justify-center font-bold text-white shadow-sm">
            SB
          </div>
          <div>
            <div className="font-semibold text-base tracking-tight text-white">SkillBridge</div>
            <div className="text-[10px] text-[#1AA097] font-semibold uppercase tracking-wider">
              Career Workspace
            </div>
          </div>
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden p-1.5 rounded-lg text-slate-300 hover:bg-white/10"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {items.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === `/${user?.activeRole}`}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                isNavActive(item, isActive)
                  ? 'bg-[#2767B5] text-white shadow-sm'
                  : 'text-slate-300 hover:bg-white/10 hover:text-white'
              }`
            }
          >
            {item.icon}
            <span className="truncate">{item.label}</span>
          </NavLink>
        ))}

        <div className="pt-4 mt-4 border-t border-white/10 space-y-1">
          <NavLink
            to="/notifications"
            className={({ isActive }) =>
              `flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-[#2767B5] text-white shadow-sm'
                  : 'text-slate-300 hover:bg-white/10 hover:text-white'
              }`
            }
          >
            <span className="flex items-center gap-3">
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
              `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-[#2767B5] text-white shadow-sm'
                  : 'text-slate-300 hover:bg-white/10 hover:text-white'
              }`
            }
          >
            <Lock className="h-4 w-4" />
            <span>Account Security</span>
          </NavLink>
        </div>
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
          className="w-full flex items-center justify-center gap-2 rounded-xl border border-white/15 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-white/10 transition-colors"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F8FAFC]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-64 bg-[#12203A] text-slate-100 flex-col shrink-0 sticky top-0 h-screen no-print">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div className="fixed inset-0 bg-slate-900/60" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-10 w-64 bg-[#12203A] text-slate-100 h-full">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-white border-b border-slate-200/80 px-5 sm:px-8 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
          <div className="flex items-start gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden mt-0.5 rounded-lg p-2 border border-slate-200 text-slate-600 hover:bg-slate-50"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-[#12203A] tracking-tight">{title}</h1>
              {subtitle && <p className="text-sm text-slate-500 mt-0.5">{subtitle}</p>}
            </div>
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2.5 shrink-0">{actions}</div>}
        </header>
        <main className="flex-1 p-5 sm:p-8 max-w-6xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
