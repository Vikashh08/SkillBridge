import React, { useEffect, useMemo, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  BookOpen,
  Briefcase,
  ChevronDown,
  ChevronRight,
  FolderGit2,
  GraduationCap,
  Home,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Palette,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
  User,
  X,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import type { UserRole } from '../types';

export type BrandTheme = 'ocean' | 'indigo' | 'emerald';

interface NavItem {
  label: string;
  to: string;
  icon: React.ReactNode;
  matchPrefixes?: string[];
}

const NAV_BY_ROLE: Record<UserRole, NavItem[]> = {
  student: [
    { label: 'Home', to: '/student', icon: <Home className="h-4 w-4" /> },
    {
      label: 'Profile',
      to: '/student/profile',
      icon: <User className="h-4 w-4" />,
      matchPrefixes: ['/student/profile', '/student/academics', '/student/career-preferences'],
    },
    {
      label: 'Skills',
      to: '/student/skills',
      icon: <Sparkles className="h-4 w-4" />,
      matchPrefixes: ['/student/skills', '/student/verification'],
    },
    {
      label: 'Portfolio',
      to: '/student/projects',
      icon: <FolderGit2 className="h-4 w-4" />,
      matchPrefixes: [
        '/student/resumes',
        '/student/projects',
        '/student/certifications',
        '/student/achievements',
        '/student/portfolio',
      ],
    },
    {
      label: 'Jobs & Growth',
      to: '/student/jobs',
      icon: <Briefcase className="h-4 w-4" />,
      matchPrefixes: ['/student/jobs', '/student/skill-gap', '/student/roadmap'],
    },
    {
      label: 'Settings',
      to: '/student/settings',
      icon: <Settings className="h-4 w-4" />,
      matchPrefixes: ['/student/settings', '/settings/security'],
    },
  ],
  industry: [
    { label: 'Overview', to: '/industry', icon: <LayoutDashboard className="h-4 w-4" /> },
    { label: 'Jobs & Candidates', to: '/industry/jobs', icon: <Briefcase className="h-4 w-4" /> },
    { label: 'Skill Directory', to: '/taxonomy', icon: <Layers className="h-4 w-4" /> },
    { label: 'Settings', to: '/settings/security', icon: <Settings className="h-4 w-4" /> },
  ],
  academician: [
    { label: 'Curriculum', to: '/academician', icon: <BookOpen className="h-4 w-4" /> },
    { label: 'Skill Directory', to: '/taxonomy', icon: <Layers className="h-4 w-4" /> },
    { label: 'Settings', to: '/settings/security', icon: <Settings className="h-4 w-4" /> },
  ],
  institution: [
    { label: 'Analytics', to: '/institution', icon: <BarChart3 className="h-4 w-4" /> },
    { label: 'Curriculum', to: '/academician', icon: <GraduationCap className="h-4 w-4" /> },
    { label: 'Governance', to: '/institution/governance', icon: <ShieldCheck className="h-4 w-4" /> },
    { label: 'Settings', to: '/settings/security', icon: <Settings className="h-4 w-4" /> },
  ],
};

const QUICK_JUMP_ITEMS: Array<{ label: string; to: string }> = [
  { label: 'Dashboard Overview', to: '/student' },
  { label: 'My Profile', to: '/student/profile' },
  { label: 'Academic Details', to: '/student/academics' },
  { label: 'Career Preferences', to: '/student/career-preferences' },
  { label: 'My Skills', to: '/student/skills' },
  { label: 'Skill Verification', to: '/student/verification' },
  { label: 'Resume & AI Analysis', to: '/student/resumes' },
  { label: 'Projects Portfolio', to: '/student/projects' },
  { label: 'Certifications & Achievements', to: '/student/certifications' },
  { label: 'Job Opportunities', to: '/student/jobs' },
  { label: 'Skill Gap Analysis', to: '/student/skill-gap' },
  { label: 'Learning Roadmap', to: '/student/roadmap' },
  { label: 'Student Settings', to: '/student/settings' },
];

const ROUTE_LABELS: Record<string, string> = {
  student: 'Student',
  profile: 'Profile',
  academics: 'Academics',
  skills: 'Skills',
  resumes: 'Resumes',
  projects: 'Projects',
  certifications: 'Certificates',
  achievements: 'Achievements',
  'career-preferences': 'Career Goals',
  verification: 'Verify Skills',
  'skill-gap': 'Skill Gap',
  jobs: 'Jobs',
  roadmap: 'Learning Plan',
  settings: 'Settings',
  industry: 'Industry',
  academician: 'Academician',
  institution: 'Institution',
  governance: 'Governance',
  notifications: 'Notifications',
  taxonomy: 'Skill Directory',
  security: 'Security',
};

const THEME_OPTIONS: Array<{ key: BrandTheme; label: string; swatch: string }> = [
  { key: 'ocean', label: 'Ocean', swatch: '#0F7694' },
  { key: 'indigo', label: 'Indigo', swatch: '#4F46E5' },
  { key: 'emerald', label: 'Emerald', swatch: '#0D9488' },
];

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
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [themeMenuOpen, setThemeMenuOpen] = useState(false);
  const [quickSearch, setQuickSearch] = useState('');

  const [darkMode, setDarkMode] = useState(() => {
    if (typeof window === 'undefined') return false;
    return localStorage.getItem('sb_theme_mode') === 'dark';
  });

  const [brandTheme, setBrandTheme] = useState<BrandTheme>(() => {
    if (typeof window === 'undefined') return 'ocean';
    return (localStorage.getItem('sb_palette') as BrandTheme) || 'ocean';
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', brandTheme);
    localStorage.setItem('sb_palette', brandTheme);
  }, [brandTheme]);

  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add('dark');
      localStorage.setItem('sb_theme_mode', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('sb_theme_mode', 'light');
    }
  }, [darkMode]);

  useEffect(() => {
    if (!user || user.status !== 'active') return;
    apiRequest<{ unreadCount: number }>('/api/notifications')
      .then((d) => setUnreadCount(d.unreadCount))
      .catch(() => setUnreadCount(0));
  }, [user]);

  useEffect(() => {
    setMobileOpen(false);
    setProfileMenuOpen(false);
    setThemeMenuOpen(false);
  }, [location.pathname]);

  const items = user ? NAV_BY_ROLE[user.activeRole] : [];

  const searchMatches = useMemo(() => {
    const q = quickSearch.trim().toLowerCase();
    if (!q) return [];
    const pool = user?.activeRole === 'student' ? QUICK_JUMP_ITEMS : items;
    return pool.filter((it) => it.label.toLowerCase().includes(q)).slice(0, 6);
  }, [quickSearch, items, user?.activeRole]);

  const breadcrumbs = useMemo(() => {
    const parts = location.pathname.split('/').filter(Boolean);
    return parts.map((seg, idx) => ({
      label: ROUTE_LABELS[seg] ?? seg,
      to: '/' + parts.slice(0, idx + 1).join('/'),
      isLast: idx === parts.length - 1,
    }));
  }, [location.pathname]);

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
      <div className="px-5 py-6 flex items-center justify-between">
        <Link to="/" className="flex items-center gap-3">
          <div
            className="h-9 w-9 rounded-xl flex items-center justify-center font-bold text-white shadow-sm"
            style={{ background: 'linear-gradient(135deg, var(--sb-primary), var(--sb-accent))' }}
          >
            SB
          </div>
          <div>
            <div className="font-bold text-base tracking-tight text-white">SkillBridge</div>
            <div className="text-[11px] text-slate-400">Connect Skills</div>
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

      <nav className="flex-1 px-3 py-2 space-y-1.5 overflow-y-auto">
        {items.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === `/${user?.activeRole}`}
            className={({ isActive }) => {
              const active = isNavActive(item, isActive);
              return `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                active
                  ? 'text-white shadow-sm'
                  : 'text-slate-300 hover:bg-white/10 hover:text-white'
              }`;
            }}
            style={({ isActive }) =>
              isNavActive(item, isActive) ? { backgroundColor: 'var(--sb-primary)' } : undefined
            }
          >
            {item.icon}
            <span className="truncate">{item.label}</span>
          </NavLink>
        ))}
      </nav>

      <div className="p-4 border-t border-white/10">
        {user && (
          <div className="mb-3 flex items-center gap-2.5 px-1">
            <div
              className="h-8 w-8 rounded-full text-white flex items-center justify-center text-xs font-bold shrink-0"
              style={{ backgroundColor: 'var(--sb-primary)' }}
            >
              {user.fullName.slice(0, 2).toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-white truncate">{user.fullName}</div>
              <div className="text-[11px] text-slate-400 capitalize">{user.activeRole}</div>
            </div>
          </div>
        )}
        <button
          onClick={handleLogout}
          className="w-full flex items-center justify-center gap-2 rounded-xl border border-white/15 px-3 py-2 text-xs font-medium text-slate-300 hover:bg-white/10 hover:text-white transition-colors"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex" style={{ backgroundColor: 'var(--sb-surface)' }}>
      {/* Desktop Sidebar */}
      <aside
        className="hidden lg:flex w-60 text-slate-100 flex-col shrink-0 sticky top-0 h-screen no-print"
        style={{ backgroundColor: 'var(--sb-sidebar)' }}
      >
        {sidebarContent}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-10 w-64 text-slate-100 h-full" style={{ backgroundColor: 'var(--sb-sidebar)' }}>
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Minimal Clean Top Bar */}
        <div className="bg-white/90 backdrop-blur-md border-b border-slate-200/80 px-5 sm:px-8 h-16 flex items-center justify-between gap-4 sticky top-0 z-20 no-print">
          <div className="flex items-center gap-3 flex-1 max-w-sm relative">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden rounded-xl p-2 border border-slate-200 text-slate-600 hover:bg-slate-50"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="relative flex-1">
              <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-2.5" />
              <input
                value={quickSearch}
                onChange={(e) => setQuickSearch(e.target.value)}
                placeholder="Jump to any section..."
                className="w-full pl-9 pr-3 py-2 rounded-full border border-slate-200 bg-slate-50 text-xs focus:outline-none focus:ring-2 focus:ring-slate-300"
              />
              {searchMatches.length > 0 && (
                <div className="absolute left-0 right-0 mt-1.5 bg-white border border-slate-200 rounded-2xl shadow-xl py-1.5 z-30">
                  {searchMatches.map((m) => (
                    <button
                      key={m.to}
                      type="button"
                      onClick={() => {
                        setQuickSearch('');
                        navigate(m.to);
                      }}
                      className="w-full px-4 py-2 text-left text-xs font-medium text-[#10243A] hover:bg-slate-50"
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Theme Palette Picker */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setThemeMenuOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 transition-colors"
                title="Change color theme"
              >
                <Palette className="h-3.5 w-3.5" />
                <span className="hidden sm:inline capitalize">{brandTheme}</span>
              </button>
              {themeMenuOpen && (
                <div className="absolute right-0 mt-2 w-40 bg-white border border-slate-200 rounded-2xl shadow-xl p-1.5 z-30 space-y-0.5">
                  {THEME_OPTIONS.map((t) => (
                    <button
                      key={t.key}
                      type="button"
                      onClick={() => {
                        setBrandTheme(t.key);
                        setThemeMenuOpen(false);
                      }}
                      className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium ${
                        brandTheme === t.key ? 'bg-slate-100 text-[#10243A] font-semibold' : 'text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <span className="h-3 w-3 rounded-full" style={{ backgroundColor: t.swatch }} />
                        {t.label}
                      </span>
                      {brandTheme === t.key && <span>✓</span>}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Dark / Light Toggle */}
            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              className="p-2 rounded-full border border-slate-200 text-slate-600 hover:bg-slate-50 transition-colors"
              title={darkMode ? 'Light mode' : 'Dark mode'}
            >
              {darkMode ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
            </button>

            {/* Notifications */}
            <Link
              to="/notifications"
              className="relative p-2 rounded-full border border-slate-200 text-slate-600 hover:bg-slate-50 transition-colors"
              title="Notifications"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span
                  className="absolute -top-0.5 -right-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-bold text-white leading-none"
                  style={{ backgroundColor: 'var(--sb-accent)' }}
                >
                  {unreadCount}
                </span>
              )}
            </Link>

            {/* Profile Dropdown */}
            {user && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setProfileMenuOpen((v) => !v)}
                  className="inline-flex items-center gap-2 rounded-full border border-slate-200 pl-1.5 pr-3 py-1 text-xs font-semibold text-[#10243A] hover:bg-slate-50"
                >
                  <span
                    className="h-6 w-6 rounded-full text-white flex items-center justify-center text-[10px] font-bold"
                    style={{ backgroundColor: 'var(--sb-primary)' }}
                  >
                    {user.fullName.slice(0, 2).toUpperCase()}
                  </span>
                  <span className="hidden sm:inline max-w-[100px] truncate">{user.fullName.split(' ')[0]}</span>
                  <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                </button>

                {profileMenuOpen && (
                  <div className="absolute right-0 mt-2 w-44 bg-white border border-slate-200 rounded-2xl shadow-xl py-1.5 z-30 text-xs">
                    {user.activeRole === 'student' && (
                      <Link to="/student/profile" className="block px-4 py-2 font-medium text-[#10243A] hover:bg-slate-50">
                        My Profile
                      </Link>
                    )}
                    <Link
                      to={user.activeRole === 'student' ? '/student/settings' : '/settings/security'}
                      className="block px-4 py-2 font-medium text-[#10243A] hover:bg-slate-50"
                    >
                      Settings
                    </Link>
                    <button
                      onClick={() => void handleLogout()}
                      className="w-full text-left px-4 py-2 font-medium text-rose-600 hover:bg-rose-50"
                    >
                      Sign Out
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Spacious Header + Breadcrumbs */}
        <div className="px-5 sm:px-8 pt-6 pb-2 max-w-5xl w-full mx-auto no-print">
          <nav className="flex items-center gap-1.5 text-xs text-slate-400 mb-2" aria-label="Breadcrumb">
            <Link to="/" className="hover:text-slate-600">
              Home
            </Link>
            {breadcrumbs.map((bc) => (
              <React.Fragment key={bc.to}>
                <ChevronRight className="h-3.5 w-3.5" />
                {bc.isLast ? (
                  <span className="font-medium text-slate-600">{bc.label}</span>
                ) : (
                  <Link to={bc.to} className="hover:text-slate-600">
                    {bc.label}
                  </Link>
                )}
              </React.Fragment>
            ))}
          </nav>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-[#10243A] tracking-tight">{title}</h1>
              {subtitle && <p className="text-sm text-slate-500 mt-1">{subtitle}</p>}
            </div>
            {actions && <div className="flex flex-wrap items-center gap-2.5 shrink-0">{actions}</div>}
          </div>
        </div>

        <main className="flex-1 px-5 sm:px-8 py-6 max-w-5xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
