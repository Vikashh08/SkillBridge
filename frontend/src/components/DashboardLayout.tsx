import React, { useEffect, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  BookOpen,
  Briefcase,
  Compass,
  FileText,
  GraduationCap,
  Layers,
  LayoutDashboard,
  Lock,
  LogOut,
  Map,
  ShieldCheck,
  Sparkles,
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
}

const NAV_BY_ROLE: Record<UserRole, NavItem[]> = {
  student: [
    { label: 'Overview', to: '/student', icon: <LayoutDashboard className="h-4 w-4" /> },
    { label: 'My Profile', to: '/student/profile', icon: <UserCheck className="h-4 w-4" /> },
    { label: 'My Skills', to: '/student/skills', icon: <Sparkles className="h-4 w-4" /> },
    { label: 'Resume & Portfolio', to: '/student/portfolio', icon: <FileText className="h-4 w-4" /> },
    { label: 'Skill Gap Analysis', to: '/student/skill-gap', icon: <Compass className="h-4 w-4" /> },
    { label: 'Find Jobs & Internships', to: '/student/jobs', icon: <Briefcase className="h-4 w-4" /> },
    { label: 'Learning Roadmap', to: '/student/roadmap', icon: <Map className="h-4 w-4" /> },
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
  children,
}: {
  title: string;
  subtitle?: string;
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
            <div className="h-8 w-8 rounded-lg bg-[#2767B5] flex items-center justify-center font-bold text-white">
              SB
            </div>
            <div>
              <div className="font-semibold text-base tracking-tight text-white">SkillBridge</div>
              <div className="text-[11px] text-[#1AA097] font-medium uppercase tracking-wider">
                O*NET Career Portal
              </div>
            </div>
          </Link>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {items.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === `/${user?.activeRole}`}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-[#2767B5] text-white shadow-sm'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`
              }
            >
              {item.icon}
              <span>{item.label}</span>
            </NavLink>
          ))}
          <NavLink
            to="/notifications"
            className={({ isActive }) =>
              `flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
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
              `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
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
        <header className="bg-white border-b border-slate-200 px-8 py-5">
          <h1 className="text-2xl font-bold text-[#12203A]">{title}</h1>
          {subtitle && <p className="text-sm text-slate-600 mt-0.5">{subtitle}</p>}
        </header>
        <main className="flex-1 p-8 max-w-7xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
