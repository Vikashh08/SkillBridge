import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bell,
  Eye,
  Github,
  KeyRound,
  Laptop,
  Link2,
  Lock,
  Save,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { apiRequest } from '../../api/client';
import { DashboardLayout } from '../../components/DashboardLayout';
import { useAuth } from '../../context/AuthContext';

type SettingsTab =
  | 'account'
  | 'privacy'
  | 'visibility'
  | 'notifications'
  | 'security'
  | 'connected'
  | 'sessions';

interface VisibilitySettings {
  showEmail: boolean;
  showPhone: boolean;
  showCgpa: boolean;
  showBacklogs: boolean;
  showLinkedin: boolean;
  showGithub: boolean;
  showPortfolio: boolean;
  showDocuments: boolean;
}

interface SessionRow {
  id: string;
  user_agent: string;
  ip_address: string | null;
  last_seen_at: string;
  revoked_at: string | null;
}

const DEFAULT_VIS: VisibilitySettings = {
  showEmail: false,
  showPhone: false,
  showCgpa: true,
  showBacklogs: false,
  showLinkedin: true,
  showGithub: true,
  showPortfolio: true,
  showDocuments: true,
};

const TABS: Array<{ key: SettingsTab; label: string; icon: React.ReactNode }> = [
  { key: 'account', label: 'Account settings', icon: <UserCheck className="h-4 w-4" /> },
  { key: 'privacy', label: 'Privacy settings', icon: <Lock className="h-4 w-4" /> },
  { key: 'visibility', label: 'Profile visibility', icon: <Eye className="h-4 w-4" /> },
  { key: 'notifications', label: 'Notification preferences', icon: <Bell className="h-4 w-4" /> },
  { key: 'security', label: 'Password and security', icon: <KeyRound className="h-4 w-4" /> },
  { key: 'connected', label: 'Connected accounts', icon: <Link2 className="h-4 w-4" /> },
  { key: 'sessions', label: 'Active sessions', icon: <Laptop className="h-4 w-4" /> },
];

export function StudentSettingsPage() {
  const { user, refreshUser } = useAuth();
  const [activeTab, setActiveTab] = useState<SettingsTab>('account');
  const [msg, setMsg] = useState<string | null>(null);

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [location, setLocation] = useState('');
  const [githubUrl, setGithubUrl] = useState('');
  const [linkedinUrl, setLinkedinUrl] = useState('');
  const [visibilityMode, setVisibilityMode] = useState<'private' | 'applied_recruiters' | 'recruiters'>('applied_recruiters');
  const [visSettings, setVisSettings] = useState<VisibilitySettings>(DEFAULT_VIS);

  // Notification preferences stored cleanly in local state + user preference feedback
  const [notifPrefs, setNotifPrefs] = useState({
    jobMatches: true,
    applicationUpdates: true,
    deadlines: true,
    certExpiry: true,
  });

  // Security & Sessions
  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);
  const [mfaSetup, setMfaSetup] = useState<{ secret: string; recoveryCodes: string[] } | null>(null);
  const [totpCode, setTotpCode] = useState('');

  const loadAll = useCallback(async () => {
    const [pRes, sRes] = await Promise.all([
      apiRequest<{
        profile: {
          full_name: string;
          phone: string | null;
          location: string | null;
          github_url: string | null;
          linkedin_url: string | null;
          portfolio_visibility: 'private' | 'applied_recruiters' | 'recruiters';
          visibility_settings?: VisibilitySettings;
        };
      }>('/api/students/me'),
      apiRequest<{ currentSessionId: string | null; sessions: SessionRow[] }>('/api/auth/sessions'),
    ]);
    if (pRes.profile) {
      setFullName(pRes.profile.full_name ?? '');
      setPhone(pRes.profile.phone ?? '');
      setLocation(pRes.profile.location ?? '');
      setGithubUrl(pRes.profile.github_url ?? '');
      setLinkedinUrl(pRes.profile.linkedin_url ?? '');
      setVisibilityMode(pRes.profile.portfolio_visibility ?? 'applied_recruiters');
      setVisSettings({ ...DEFAULT_VIS, ...(pRes.profile.visibility_settings ?? {}) });
    }
    setCurrentSessionId(sRes.currentSessionId);
    setSessions(sRes.sessions);
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const saveProfileSettings = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setMsg(null);
    await apiRequest('/api/students/me/profile', {
      method: 'PUT',
      body: JSON.stringify({
        fullName,
        phone,
        location,
        githubUrl,
        linkedinUrl,
        portfolioVisibility: visibilityMode,
        visibilitySettings: visSettings,
      }),
    });
    setMsg('Settings saved cleanly.');
    await loadAll();
  };

  const revokeSession = async (id: string) => {
    await apiRequest(`/api/auth/sessions/${id}`, { method: 'DELETE' });
    setMsg('Session revoked.');
    await loadAll();
  };

  const startMfa = async () => {
    const data = await apiRequest<{ secret: string; recoveryCodes: string[] }>('/api/auth/mfa/setup', {
      method: 'POST',
    });
    setMfaSetup(data);
  };

  const confirmMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest('/api/auth/mfa/enable', {
      method: 'POST',
      body: JSON.stringify({ code: totpCode }),
    });
    setMfaSetup(null);
    setTotpCode('');
    setMsg('Two-factor authentication enabled.');
    await refreshUser();
  };

  const disableMfa = async () => {
    await apiRequest('/api/auth/mfa/disable', { method: 'POST' });
    setMsg('Two-factor authentication disabled.');
    await refreshUser();
  };

  return (
    <DashboardLayout
      title="Settings"
      subtitle="Manage your account details, privacy controls, notifications, connected accounts, and active sessions."
    >
      {msg && (
        <div className="mb-5 rounded-xl bg-teal-50 border border-teal-200 px-4 py-3 text-sm font-medium text-[#176B87]">
          {msg}
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Left Settings Tabs */}
        <div className="lg:col-span-4 bg-white rounded-xl border border-slate-200 p-3 shadow-sm h-fit space-y-1">
          {TABS.map((t) => (
            <button
              key={t.key}
              onClick={() => setActiveTab(t.key)}
              className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors text-left ${
                activeTab === t.key
                  ? 'bg-[#176B87] text-white'
                  : 'text-slate-600 hover:bg-[#F2F5F8] hover:text-[#10243A]'
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          ))}
        </div>

        {/* Right Tab Content */}
        <div className="lg:col-span-8 bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
          {activeTab === 'account' && (
            <form onSubmit={saveProfileSettings} className="space-y-4">
              <h2 className="font-bold text-lg text-[#10243A]">Account Settings</h2>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Full Name</label>
                <input value={fullName} onChange={(e) => setFullName(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Email Address</label>
                <input disabled value={user?.email ?? ''} className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-500" />
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Phone</label>
                  <input value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Location</label>
                  <input value={location} onChange={(e) => setLocation(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm" />
                </div>
              </div>
              <button type="submit" className="inline-flex items-center gap-2 rounded-xl bg-[#176B87] hover:bg-[#16A6A1] px-5 py-2.5 text-sm font-semibold text-white">
                <Save className="h-4 w-4" /> Save Account
              </button>
            </form>
          )}

          {activeTab === 'privacy' && (
            <form onSubmit={saveProfileSettings} className="space-y-4">
              <h2 className="font-bold text-lg text-[#10243A]">Privacy Settings</h2>
              <p className="text-xs text-slate-500">Choose which personal details recruiters can see.</p>
              <div className="space-y-2">
                {(
                  [
                    ['showEmail', 'Show my email address'],
                    ['showPhone', 'Show my phone number'],
                    ['showCgpa', 'Show my CGPA / percentage'],
                    ['showBacklogs', 'Include backlogs disclosure'],
                    ['showLinkedin', 'Show LinkedIn link'],
                    ['showGithub', 'Show GitHub profile'],
                    ['showPortfolio', 'Show personal website'],
                    ['showDocuments', 'Allow viewing uploaded resumes & certificates'],
                  ] as Array<[keyof VisibilitySettings, string]>
                ).map(([key, label]) => (
                  <label key={key} className="flex items-center justify-between p-3 rounded-xl bg-[#F2F5F8] text-sm cursor-pointer">
                    <span>{label}</span>
                    <input
                      type="checkbox"
                      checked={Boolean(visSettings[key])}
                      onChange={() => setVisSettings((prev) => ({ ...prev, [key]: !prev[key] }))}
                      className="h-4 w-4 rounded border-slate-300 text-[#176B87]"
                    />
                  </label>
                ))}
              </div>
              <button type="submit" className="inline-flex items-center gap-2 rounded-xl bg-[#176B87] hover:bg-[#16A6A1] px-5 py-2.5 text-sm font-semibold text-white">
                <Save className="h-4 w-4" /> Save Privacy
              </button>
            </form>
          )}

          {activeTab === 'visibility' && (
            <form onSubmit={saveProfileSettings} className="space-y-4">
              <h2 className="font-bold text-lg text-[#10243A]">Profile Visibility</h2>
              <select
                value={visibilityMode}
                onChange={(e) => setVisibilityMode(e.target.value as typeof visibilityMode)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white"
              >
                <option value="private">Private — Only visible to you and institution administrators</option>
                <option value="applied_recruiters">Applied Recruiters Only — Only companies where you submit an application</option>
                <option value="recruiters">Verified Recruiters — Discoverable by all approved companies</option>
              </select>
              <button type="submit" className="inline-flex items-center gap-2 rounded-xl bg-[#176B87] hover:bg-[#16A6A1] px-5 py-2.5 text-sm font-semibold text-white">
                <Save className="h-4 w-4" /> Update Visibility
              </button>
            </form>
          )}

          {activeTab === 'notifications' && (
            <div className="space-y-4">
              <h2 className="font-bold text-lg text-[#10243A]">Notification Preferences</h2>
              {(
                [
                  ['jobMatches', 'New matching jobs & internships'],
                  ['applicationUpdates', 'Recruiter feedback & shortlist updates'],
                  ['deadlines', 'Upcoming application deadline reminders'],
                  ['certExpiry', 'Certificate expiration alerts'],
                ] as Array<[keyof typeof notifPrefs, string]>
              ).map(([key, label]) => (
                <label key={key} className="flex items-center justify-between p-3 rounded-xl bg-[#F2F5F8] text-sm cursor-pointer">
                  <span>{label}</span>
                  <input
                    type="checkbox"
                    checked={notifPrefs[key]}
                    onChange={() => {
                      setNotifPrefs((p) => ({ ...p, [key]: !p[key] }));
                      setMsg('Notification preference updated.');
                    }}
                    className="h-4 w-4 rounded border-slate-300 text-[#176B87]"
                  />
                </label>
              ))}
            </div>
          )}

          {activeTab === 'security' && (
            <div className="space-y-5">
              <h2 className="font-bold text-lg text-[#10243A]">Password and Security</h2>
              <div className="p-4 rounded-xl bg-[#F2F5F8] flex items-center justify-between gap-3">
                <div>
                  <div className="font-semibold text-sm text-[#10243A]">Password Management</div>
                  <div className="text-xs text-slate-500">Reset or rotate your account password via email link.</div>
                </div>
                <Link to="/forgot-password" className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#10243A]">
                  Reset Password
                </Link>
              </div>

              <div className="p-4 rounded-xl bg-[#F2F5F8] space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-sm text-[#10243A] flex items-center gap-1.5">
                      <ShieldCheck className="h-4 w-4 text-[#16A6A1]" /> Two-Factor Authentication (MFA)
                    </div>
                    <div className="text-xs text-slate-500">
                      Status: {user?.mfaEnabled ? 'Enabled' : 'Not enabled'}
                    </div>
                  </div>
                  {user?.mfaEnabled ? (
                    <button onClick={() => void disableMfa()} className="rounded-xl bg-rose-600 text-white px-3 py-1.5 text-xs font-semibold">
                      Disable MFA
                    </button>
                  ) : (
                    <button onClick={() => void startMfa()} className="rounded-xl bg-[#176B87] text-white px-3 py-1.5 text-xs font-semibold">
                      Enable MFA
                    </button>
                  )}
                </div>

                {mfaSetup && (
                  <form onSubmit={confirmMfa} className="pt-3 border-t border-slate-200 space-y-2 text-xs">
                    <div>Authenticator Secret: <code className="bg-white px-2 py-0.5 rounded font-mono">{mfaSetup.secret}</code></div>
                    <div className="flex gap-2">
                      <input
                        required
                        value={totpCode}
                        onChange={(e) => setTotpCode(e.target.value)}
                        placeholder="Enter 6-digit code"
                        className="rounded-xl border border-slate-300 px-3 py-1.5"
                      />
                      <button type="submit" className="rounded-xl bg-[#16A6A1] text-white px-3 py-1.5 font-semibold">
                        Verify &amp; Activate
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>
          )}

          {activeTab === 'connected' && (
            <form onSubmit={saveProfileSettings} className="space-y-4">
              <h2 className="font-bold text-lg text-[#10243A]">Connected Accounts</h2>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1 flex items-center gap-1.5">
                  <Github className="h-3.5 w-3.5" /> GitHub Profile
                </label>
                <input value={githubUrl} onChange={(e) => setGithubUrl(e.target.value)} placeholder="https://github.com/username" className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">LinkedIn Profile</label>
                <input value={linkedinUrl} onChange={(e) => setLinkedinUrl(e.target.value)} placeholder="https://linkedin.com/in/username" className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm" />
              </div>
              <button type="submit" className="inline-flex items-center gap-2 rounded-xl bg-[#176B87] hover:bg-[#16A6A1] px-5 py-2.5 text-sm font-semibold text-white">
                <Save className="h-4 w-4" /> Save Links
              </button>
            </form>
          )}

          {activeTab === 'sessions' && (
            <div className="space-y-3">
              <h2 className="font-bold text-lg text-[#10243A]">Active Sessions &amp; Devices</h2>
              {sessions.length === 0 ? (
                <p className="text-sm text-slate-500">No active sessions recorded.</p>
              ) : (
                sessions.map((s) => (
                  <div key={s.id} className="p-3.5 rounded-xl bg-[#F2F5F8] border border-slate-200 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <div className="font-semibold text-[#10243A] truncate">
                        {s.user_agent || 'Web Session'} {s.id === currentSessionId && '(Current Device)'}
                      </div>
                      <div className="text-slate-500">
                        IP: {s.ip_address ?? '—'} · Last active {new Date(s.last_seen_at).toLocaleString()}
                      </div>
                    </div>
                    {!s.revoked_at && s.id !== currentSessionId && (
                      <button
                        onClick={() => void revokeSession(s.id)}
                        className="rounded-lg border border-rose-200 bg-white text-rose-600 hover:bg-rose-50 px-3 py-1 font-semibold shrink-0"
                      >
                        Revoke
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
