import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, CheckCircle2, KeyRound, Shield } from 'lucide-react';
import { API_BASE, apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import type { AuthUser, UserRole } from '../types';

const DEMO_PERSONAS = [
  { email: 'maya.patel@stateuniversity.edu', label: 'Maya Patel (Student)', role: 'student' as UserRole },
  { email: 'alex.rivera@novatech.io', label: 'Alex Rivera (Industry Recruiter)', role: 'industry' as UserRole },
  { email: 'elena.chen@stateuniversity.edu', label: 'Dr. Elena Chen (Academician)', role: 'academician' as UserRole },
  { email: 'marcus.cole@stateuniversity.edu', label: 'Dean Marcus Cole (Institution Admin)', role: 'institution' as UserRole },
];

export function LoginPage() {
  const { setUser } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [oidcConfig, setOidcConfig] = useState<{
    oidcMode: 'oidc' | 'dev-oidc';
    providerName: string;
  } | null>(null);
  const [email, setEmail] = useState(DEMO_PERSONAS[0].email);
  const [error, setError] = useState<string | null>(searchParams.get('error'));
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    apiRequest<{ oidcMode: 'oidc' | 'dev-oidc'; providerName: string }>('/api/auth/config')
      .then(setOidcConfig)
      .catch(() => setOidcConfig({ oidcMode: 'dev-oidc', providerName: 'Local Dev OIDC' }));
  }, []);

  const handleDevLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const data = await apiRequest<{ user: AuthUser }>('/api/auth/dev-login', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
      setUser(data.user);
      navigate(`/${data.user.activeRole}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F1F5F9] flex flex-col justify-center py-12 px-4">
      <div className="max-w-md w-full mx-auto bg-white rounded-2xl shadow-sm border border-slate-200 p-8">
        <Link to="/" className="flex items-center gap-2.5 mb-6">
          <div className="h-9 w-9 rounded-lg bg-[#12203A] text-white flex items-center justify-center font-bold">
            SB
          </div>
          <div>
            <div className="font-bold text-lg text-[#12203A]">SkillBridge</div>
            <div className="text-xs text-slate-500">Secure Role-Based Sign In</div>
          </div>
        </Link>

        {error && (
          <div className="mb-4 flex items-start gap-2 rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-700">
            <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="space-y-4">
          <a
            href={`${API_BASE}/api/auth/login`}
            className="w-full flex items-center justify-center gap-2 rounded-lg bg-[#2767B5] hover:bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors"
          >
            <KeyRound className="h-4 w-4" />
            Continue with {oidcConfig?.providerName ?? 'OpenID Connect'}
          </a>

          {oidcConfig?.oidcMode === 'dev-oidc' && (
            <form onSubmit={handleDevLogin} className="pt-4 border-t border-slate-200 space-y-3">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Local Development OIDC Personas
              </div>
              <select
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                {DEMO_PERSONAS.map((p) => (
                  <option key={p.email} value={p.email}>
                    {p.label}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-lg bg-[#12203A] hover:bg-[#1B2E52] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
              >
                {submitting ? 'Signing in...' : 'Sign In with Dev Persona'}
              </button>
            </form>
          )}
        </div>

        <p className="mt-6 text-center text-sm text-slate-600">
          Need an account?{' '}
          <Link to="/register" className="font-semibold text-[#2767B5] hover:underline">
            Register &amp; Select Role
          </Link>
        </p>
      </div>
    </div>
  );
}

export function RegisterPage() {
  const { setUser } = useAuth();
  const navigate = useNavigate();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<UserRole>('student');
  const [organizationName, setOrganizationName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const data = await apiRequest<{ user: AuthUser }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          fullName,
          email,
          role,
          organizationName: organizationName.trim() || undefined,
        }),
      });
      setUser(data.user);
      navigate('/onboarding');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F1F5F9] flex flex-col justify-center py-12 px-4">
      <div className="max-w-lg w-full mx-auto bg-white rounded-2xl shadow-sm border border-slate-200 p-8">
        <h1 className="text-2xl font-bold text-[#12203A]">Create Your SkillBridge Account</h1>
        <p className="text-sm text-slate-600 mt-1">
          Privileged roles (Industry, Academician, Institution) require administrator verification before activation.
        </p>

        {error && (
          <div className="mt-4 rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Full Name</label>
            <input
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g., Jordan Lee"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Institutional or Work Email</label>
            <input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="jordan.lee@stateuniversity.edu"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Select Role</label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as UserRole)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="student">Student (Develop employable skills)</option>
              <option value="industry">Industry / Recruiter (Requires verification)</option>
              <option value="academician">Academician (Requires verification)</option>
              <option value="institution">Institution Administrator (Requires verification)</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              University or Company Name (Optional)
            </label>
            <input
              value={organizationName}
              onChange={(e) => setOrganizationName(e.target.value)}
              placeholder="State University of Technology"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-[#2767B5] hover:bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white"
          >
            {submitting ? 'Creating Account...' : 'Continue to Setup Wizard'}
          </button>
        </form>

        <p className="mt-5 text-center text-sm text-slate-600">
          Already registered?{' '}
          <Link to="/login" className="font-semibold text-[#2767B5] hover:underline">
            Sign In
          </Link>
        </p>
      </div>
    </div>
  );
}

export function OnboardingPage() {
  const { user, refreshUser } = useAuth();
  const navigate = useNavigate();
  const [education, setEducation] = useState('B.S. in Computer Science');
  const [department, setDepartment] = useState('Computer Science');
  const [graduationYear, setGraduationYear] = useState(2027);
  const [careerGoals, setCareerGoals] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/api/auth/onboarding', {
        method: 'POST',
        body: JSON.stringify({ education, department, graduationYear, careerGoals }),
      });
      await refreshUser();
      if (user?.status === 'pending_verification') {
        navigate('/pending-verification');
      } else {
        navigate(`/${user?.activeRole ?? 'student'}`);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F1F5F9] flex items-center justify-center p-6">
      <div className="max-w-lg w-full bg-white rounded-2xl border border-slate-200 p-8 shadow-sm">
        <div className="flex items-center gap-2 text-[#1AA097] text-xs font-semibold uppercase tracking-wider">
          <CheckCircle2 className="h-4 w-4" /> Profile Setup Wizard
        </div>
        <h1 className="text-2xl font-bold text-[#12203A] mt-2">Complete Your Profile</h1>
        <p className="text-sm text-slate-600 mt-1">
          Tell SkillBridge about your academic or professional context to personalize your dashboard.
        </p>

        <form onSubmit={handleSave} className="mt-6 space-y-4">
          {user?.activeRole === 'student' && (
            <>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Degree / Education</label>
                <input
                  value={education}
                  onChange={(e) => setEducation(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Department</label>
                  <input
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Graduation Year</label>
                  <input
                    type="number"
                    value={graduationYear}
                    onChange={(e) => setGraduationYear(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Career Goals</label>
                <textarea
                  rows={3}
                  value={careerGoals}
                  onChange={(e) => setCareerGoals(e.target.value)}
                  placeholder="Target roles, industries, or skills you want to develop..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </>
          )}
          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-lg bg-[#2767B5] hover:bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white"
          >
            {saving ? 'Saving...' : 'Finish Setup'}
          </button>
        </form>
      </div>
    </div>
  );
}

export function PendingVerificationPage() {
  const { user, logout } = useAuth();
  return (
    <div className="min-h-screen bg-[#F1F5F9] flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200 p-8 text-center shadow-sm">
        <div className="h-12 w-12 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center mx-auto">
          <Shield className="h-6 w-6" />
        </div>
        <h1 className="text-xl font-bold text-[#12203A] mt-4">Role Verification Pending</h1>
        <p className="text-sm text-slate-600 mt-2">
          Your account ({user?.email}) has a privileged role awaiting institution administrator approval.
          Backend authorization blocks protected endpoints until approved.
        </p>
        <button
          onClick={() => void logout()}
          className="mt-6 px-5 py-2 rounded-lg bg-[#12203A] text-white text-sm font-semibold"
        >
          Sign Out
        </button>
      </div>
    </div>
  );
}
