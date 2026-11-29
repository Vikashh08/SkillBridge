import React, { useCallback, useEffect, useState } from 'react';
import { History, Laptop, MailCheck, ShieldCheck } from 'lucide-react';
import { apiRequest } from '../api/client';
import { DashboardLayout } from '../components/DashboardLayout';
import { useAuth } from '../context/AuthContext';

interface SessionRow {
  id: string;
  user_agent: string;
  ip_address: string | null;
  last_seen_at: string;
  revoked_at: string | null;
  expires_at: string;
}

interface LoginAttemptRow {
  id: string;
  ip_address: string | null;
  user_agent: string | null;
  success: boolean;
  reason: string | null;
  created_at: string;
}

export function SecuritySettingsPage() {
  const { user, refreshUser } = useAuth();
  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);
  const [attempts, setAttempts] = useState<LoginAttemptRow[]>([]);
  const [mfaSetup, setMfaSetup] = useState<{
    secret: string;
    otpauthUri: string;
    recoveryCodes: string[];
  } | null>(null);
  const [totpInput, setTotpInput] = useState('');
  const [msg, setMsg] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    const [sRes, hRes] = await Promise.all([
      apiRequest<{ currentSessionId: string | null; sessions: SessionRow[] }>('/api/auth/sessions'),
      apiRequest<{ attempts: LoginAttemptRow[] }>('/api/auth/login-history'),
    ]);
    setCurrentSessionId(sRes.currentSessionId);
    setSessions(sRes.sessions);
    setAttempts(hRes.attempts);
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const revokeSession = async (id: string) => {
    await apiRequest(`/api/auth/sessions/${id}`, { method: 'DELETE' });
    setMsg('Session revoked.');
    await loadAll();
  };

  const resendVerification = async () => {
    const res = await apiRequest<{ devVerificationUrl?: string }>('/api/auth/resend-verification', {
      method: 'POST',
    });
    setMsg(
      res.devVerificationUrl
        ? `Verification link generated: ${res.devVerificationUrl}`
        : 'Verification email sent.',
    );
  };

  const startMfaSetup = async () => {
    const data = await apiRequest<typeof mfaSetup>('/api/auth/mfa/setup', { method: 'POST' });
    setMfaSetup(data);
  };

  const enableMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest('/api/auth/mfa/enable', {
      method: 'POST',
      body: JSON.stringify({ code: totpInput }),
    });
    setMfaSetup(null);
    setTotpInput('');
    setMsg('Two-factor authentication (TOTP) enabled.');
    await refreshUser();
  };

  const disableMfa = async () => {
    await apiRequest('/api/auth/mfa/disable', { method: 'POST' });
    setMsg('Two-factor authentication disabled.');
    await refreshUser();
  };

  return (
    <DashboardLayout
      title="Account Security, Sessions & MFA"
      subtitle="Manage active devices, TOTP two-factor authentication, email verification, and login history"
    >
      {msg && (
        <div className="mb-6 rounded-lg bg-[#1AA097]/15 border border-[#1AA097]/30 px-4 py-2.5 text-xs font-medium text-[#12203A] break-all">
          {msg}
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-6 mb-6">
        {/* Email Verification & TOTP MFA */}
        <div className="lg:col-span-6 bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-bold text-[#12203A]">
              <MailCheck className="h-4 w-4 text-[#1AA097]" /> Email Verification
            </div>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                user?.emailVerified
                  ? 'bg-[#1AA097]/15 text-[#1AA097]'
                  : 'bg-amber-100 text-amber-800'
              }`}
            >
              {user?.emailVerified ? 'Verified' : 'Unverified'}
            </span>
          </div>
          {!user?.emailVerified && (
            <button
              onClick={() => void resendVerification()}
              className="rounded-lg bg-[#2767B5] text-white px-3.5 py-1.5 text-xs font-semibold"
            >
              Send Verification Link
            </button>
          )}

          <div className="pt-4 border-t border-slate-200 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-[#12203A]">
                <ShieldCheck className="h-4 w-4 text-[#2767B5]" /> TOTP Multi-Factor Authentication
              </div>
              <span className="text-xs font-semibold text-slate-600">
                {user?.mfaEnabled ? 'Enabled' : 'Disabled'}
              </span>
            </div>

            {user?.mfaEnabled ? (
              <button
                onClick={() => void disableMfa()}
                className="rounded-lg border border-red-300 text-red-700 px-3.5 py-1.5 text-xs font-semibold"
              >
                Disable MFA
              </button>
            ) : !mfaSetup ? (
              <button
                onClick={() => void startMfaSetup()}
                className="rounded-lg bg-[#12203A] text-white px-4 py-2 text-xs font-semibold"
              >
                Configure Authenticator App (TOTP)
              </button>
            ) : (
              <form onSubmit={enableMfa} className="space-y-2.5 bg-[#F1F5F9] p-3.5 rounded-lg text-xs">
                <div className="font-semibold text-[#12203A]">Secret Key (Base32):</div>
                <div className="font-mono bg-white p-2 rounded border border-slate-200 break-all">
                  {mfaSetup.secret}
                </div>
                <div className="font-semibold text-[#12203A]">Save Recovery Codes:</div>
                <div className="grid grid-cols-3 gap-1.5 font-mono">
                  {mfaSetup.recoveryCodes.map((c) => (
                    <span key={c} className="bg-white px-2 py-1 rounded border border-slate-200 text-center">
                      {c}
                    </span>
                  ))}
                </div>
                <div className="flex gap-2 pt-1">
                  <input
                    required
                    value={totpInput}
                    onChange={(e) => setTotpInput(e.target.value)}
                    placeholder="Enter 6-digit code"
                    className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 bg-white"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-[#1AA097] text-white px-3.5 py-1.5 font-semibold"
                  >
                    Enable MFA
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>

        {/* Active Sessions & Devices */}
        <div className="lg:col-span-6 bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <h2 className="font-bold text-[#12203A] mb-3 flex items-center gap-2">
            <Laptop className="h-4 w-4 text-[#2767B5]" /> Active Sessions &amp; Devices ({sessions.length})
          </h2>
          <div className="space-y-2.5">
            {sessions.map((s) => (
              <div
                key={s.id}
                className="p-3 rounded-lg bg-[#F1F5F9] border border-slate-200 flex items-center justify-between gap-3 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-[#12203A] truncate">
                    {s.user_agent} {s.id === currentSessionId ? '(Current)' : ''}
                  </div>
                  <div className="text-slate-500 mt-0.5">
                    IP: {s.ip_address ?? '—'} · Last seen: {new Date(s.last_seen_at).toLocaleString()}
                  </div>
                </div>
                {s.revoked_at ? (
                  <span className="text-slate-400 font-medium">Revoked</span>
                ) : (
                  <button
                    onClick={() => void revokeSession(s.id)}
                    className="rounded border border-slate-300 bg-white px-2.5 py-1 font-semibold text-red-600 hover:bg-red-50 shrink-0"
                  >
                    Revoke
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Login History */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
        <h2 className="font-bold text-[#12203A] mb-3 flex items-center gap-2">
          <History className="h-4 w-4 text-[#1AA097]" /> Recent Login Activity
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-slate-500 border-b border-slate-200">
                <th className="py-2">Time</th>
                <th className="py-2">Outcome</th>
                <th className="py-2">Reason</th>
                <th className="py-2">IP Address</th>
                <th className="py-2">Client</th>
              </tr>
            </thead>
            <tbody>
              {attempts.map((a) => (
                <tr key={a.id} className="border-b border-slate-100">
                  <td className="py-2 text-slate-500">{new Date(a.created_at).toLocaleString()}</td>
                  <td className="py-2 font-semibold">
                    <span className={a.success ? 'text-[#1AA097]' : 'text-red-600'}>
                      {a.success ? 'Success' : 'Failed'}
                    </span>
                  </td>
                  <td className="py-2 font-mono text-slate-600">{a.reason ?? '—'}</td>
                  <td className="py-2 text-slate-600">{a.ip_address ?? '—'}</td>
                  <td className="py-2 text-slate-500 max-w-xs truncate">{a.user_agent ?? '—'}</td>
                </tr>
              ))}
              {attempts.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-4 text-center text-slate-500">
                    No password login attempts recorded yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </DashboardLayout>
  );
}
