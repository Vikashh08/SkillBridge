import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, CheckCircle2, KeyRound, Lock, MailCheck, Shield } from 'lucide-react';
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
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mfaCode, setMfaCode] = useState('');
  const [mfaRequired, setMfaRequired] = useState(false);
  const [devEmail, setDevEmail] = useState(DEMO_PERSONAS[0].email);
  const [error, setError] = useState<string | null>(searchParams.get('error'));
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    apiRequest<{ oidcMode: 'oidc' | 'dev-oidc'; providerName: string }>('/api/auth/config')
      .then(setOidcConfig)
      .catch(() => setOidcConfig({ oidcMode: 'dev-oidc', providerName: 'Local Dev OIDC' }));
  }, []);

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const data = await apiRequest<{ user?: AuthUser; mfaRequired?: boolean }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email,
          password,
          ...(mfaRequired && mfaCode ? { mfaCode } : {}),
        }),
      });
      if (data.mfaRequired) {
        setMfaRequired(true);
        return;
      }
      if (data.user) {
        setUser(data.user);
        if (data.user.status === 'pending_verification') {
          navigate('/pending-verification');
        } else {
          navigate(`/${data.user.activeRole}`);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDevLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const data = await apiRequest<{ user: AuthUser }>('/api/auth/dev-login', {
        method: 'POST',
        body: JSON.stringify({ email: devEmail }),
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

        {/* Email & Password Form */}
        <form onSubmit={handlePasswordLogin} className="space-y-3 mb-5">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Email Address</label>
            <input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="maya.patel@stateuniversity.edu"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-medium text-slate-700">Password</label>
              <Link to="/forgot-password" className="text-xs font-medium text-[#2767B5] hover:underline">
                Forgot password?
              </Link>
            </div>
            <input
              required
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          {mfaRequired && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                6-Digit Authenticator or Recovery Code
              </label>
              <input
                required
                value={mfaCode}
                onChange={(e) => setMfaCode(e.target.value)}
                placeholder="123456"
                className="w-full rounded-lg border border-[#1AA097] px-3 py-2 text-sm"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full flex items-center justify-center gap-2 rounded-lg bg-[#12203A] hover:bg-[#1B2E52] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
          >
            <Lock className="h-4 w-4" />
            {submitting ? 'Signing in...' : mfaRequired ? 'Verify MFA & Sign In' : 'Sign In with Email'}
          </button>
        </form>

        {/* OIDC / Google SSO */}
        <div className="pt-4 border-t border-slate-200 space-y-2.5">
          <a
            href={`${API_BASE}/api/auth/login`}
            className="w-full flex items-center justify-center gap-2 rounded-lg bg-[#2767B5] hover:bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors"
          >
            <KeyRound className="h-4 w-4" />
            Continue with {oidcConfig?.providerName ?? 'OpenID Connect'}
          </a>

          <a
            href={`${API_BASE}/api/auth/login?kc_idp_hint=google`}
            className="w-full flex items-center justify-center gap-2 rounded-lg border border-slate-300 hover:bg-slate-50 px-4 py-2 text-sm font-medium text-slate-700 transition-colors"
          >
            Continue with Google (OIDC)
          </a>

          {oidcConfig?.oidcMode === 'dev-oidc' && (
            <form onSubmit={handleDevLogin} className="pt-3 border-t border-slate-200 space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Local Development Personas
              </div>
              <select
                value={devEmail}
                onChange={(e) => setDevEmail(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs bg-white"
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
                className="w-full rounded-lg bg-slate-800 hover:bg-slate-700 px-3 py-2 text-xs font-semibold text-white"
              >
                Quick Dev Sign In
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
  const [role, setRole] = useState<UserRole>('student');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [organizationName, setOrganizationName] = useState('');
  const [website, setWebsite] = useState('');
  const [industry, setIndustry] = useState('');
  const [education, setEducation] = useState('');
  const [department, setDepartment] = useState('');
  const [specialization, setSpecialization] = useState('');
  const [graduationYear, setGraduationYear] = useState(2027);
  const [semester, setSemester] = useState('');
  const [companySize, setCompanySize] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [designation, setDesignation] = useState('');
  const [institutionType, setInstitutionType] = useState('University');
  const [address, setAddress] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [verifyUrl, setVerifyUrl] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const data = await apiRequest<{ user: AuthUser; devVerificationUrl?: string }>(
        '/api/auth/register',
        {
          method: 'POST',
          body: JSON.stringify({
            fullName,
            email,
            password,
            phone: phone.trim() || undefined,
            role,
            organizationName: organizationName.trim() || undefined,
            website: website.trim() || undefined,
            industry: industry.trim() || undefined,
            education: education.trim() || undefined,
            department: department.trim() || undefined,
            specialization: specialization.trim() || undefined,
            graduationYear: role === 'student' ? Number(graduationYear) : undefined,
            semester: semester.trim() || undefined,
            companySize: companySize.trim() || undefined,
            contactPerson: contactPerson.trim() || undefined,
            designation: designation.trim() || undefined,
            institutionType: role === 'institution' ? institutionType : undefined,
            address: address.trim() || undefined,
          }),
        },
      );
      setUser(data.user);
      if (data.devVerificationUrl) {
        setVerifyUrl(data.devVerificationUrl);
      } else {
        navigate('/onboarding');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F1F5F9] flex flex-col justify-center py-10 px-4">
      <div className="max-w-xl w-full mx-auto bg-white rounded-2xl shadow-sm border border-slate-200 p-8">
        <h1 className="text-2xl font-bold text-[#12203A]">Create Your SkillBridge Account</h1>
        <p className="text-sm text-slate-600 mt-1">
          Students activate immediately after email verification. Industry, Academician, and Institution accounts require administrator approval.
        </p>

        {error && (
          <div className="mt-4 rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {verifyUrl ? (
          <div className="mt-6 rounded-xl bg-[#1AA097]/10 border border-[#1AA097]/30 p-5 space-y-3">
            <div className="font-bold text-[#12203A] flex items-center gap-2">
              <MailCheck className="h-5 w-5 text-[#1AA097]" /> Account Created — Verify Your Email
            </div>
            <p className="text-xs text-slate-600">
              In development mode, you can open the generated verification link directly below:
            </p>
            <div className="flex flex-wrap gap-3">
              <a
                href={verifyUrl}
                className="rounded-lg bg-[#2767B5] text-white px-4 py-2 text-xs font-semibold"
              >
                Verify Email Now
              </a>
              <button
                type="button"
                onClick={() => navigate('/onboarding')}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-[#12203A]"
              >
                Continue to Onboarding
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {/* Role Selector Cards */}
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                Choose Account Type
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(['student', 'industry', 'academician', 'institution'] as UserRole[]).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setRole(r)}
                    className={`rounded-lg border px-3 py-2 text-xs font-semibold capitalize transition-colors ${
                      role === r
                        ? 'bg-[#12203A] text-white border-[#12203A]'
                        : 'bg-[#F1F5F9] text-slate-700 border-slate-200 hover:bg-slate-200'
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
                <input
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Jordan Lee"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Email Address</label>
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="jordan@university.edu"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Password (min 8 characters)
                </label>
                <input
                  required
                  minLength={8}
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Phone (Optional)</label>
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+1-555-0140"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            {/* Role-Specific Registration Fields */}
            {role === 'student' && (
              <div className="grid sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200">
                <input
                  value={organizationName}
                  onChange={(e) => setOrganizationName(e.target.value)}
                  placeholder="College / University"
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  value={education}
                  onChange={(e) => setEducation(e.target.value)}
                  placeholder="Degree Programme (e.g., B.S. CS)"
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  value={specialization}
                  onChange={(e) => setSpecialization(e.target.value)}
                  placeholder="Branch / Specialisation"
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    value={graduationYear}
                    onChange={(e) => setGraduationYear(Number(e.target.value))}
                    placeholder="Grad Year"
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <input
                    value={semester}
                    onChange={(e) => setSemester(e.target.value)}
                    placeholder="Semester"
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
            )}

            {role === 'industry' && (
              <div className="grid sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200">
                <input
                  required
                  value={organizationName}
                  onChange={(e) => setOrganizationName(e.target.value)}
                  placeholder="Company Name"
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                  placeholder="https://company.com"
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  value={industry}
                  onChange={(e) => setIndustry(e.target.value)}
                  placeholder="Industry Category"
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  value={companySize}
                  onChange={(e) => setCompanySize(e.target.value)}
                  placeholder="Company Size (e.g., 50-200)"
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  value={contactPerson}
                  onChange={(e) => setContactPerson(e.target.value)}
                  placeholder="Primary Contact Person"
                  className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            )}

            {role === 'academician' && (
              <div className="grid sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200">
                <input
                  required
                  value={organizationName}
                  onChange={(e) => setOrganizationName(e.target.value)}
                  placeholder="Institution Name"
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  placeholder="Department"
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  value={designation}
                  onChange={(e) => setDesignation(e.target.value)}
                  placeholder="Designation (e.g., Associate Professor)"
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  value={specialization}
                  onChange={(e) => setSpecialization(e.target.value)}
                  placeholder="Area of Specialisation"
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            )}

            {role === 'institution' && (
              <div className="grid sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200">
                <input
                  required
                  value={organizationName}
                  onChange={(e) => setOrganizationName(e.target.value)}
                  placeholder="Institution Name"
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <select
                  value={institutionType}
                  onChange={(e) => setInstitutionType(e.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  <option value="University">University</option>
                  <option value="Institute of Technology">Institute of Technology</option>
                  <option value="College">College</option>
                </select>
                <input
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                  placeholder="https://institution.edu"
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Campus Address"
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-[#2767B5] hover:bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white"
            >
              {submitting ? 'Creating Account...' : 'Create Account'}
            </button>
          </form>
        )}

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

export function VerifyEmailPage() {
  const [searchParams] = useSearchParams();
  const [status, setStatus] = useState<'verifying' | 'success' | 'error'>('verifying');
  const [message, setMessage] = useState('Verifying your email token...');

  useEffect(() => {
    const token = searchParams.get('token');
    if (!token) {
      setStatus('error');
      setMessage('Missing verification token.');
      return;
    }
    apiRequest<{ message: string }>('/api/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify({ token }),
    })
      .then((res) => {
        setStatus('success');
        setMessage(res.message);
      })
      .catch((err) => {
        setStatus('error');
        setMessage(err instanceof Error ? err.message : 'Verification failed');
      });
  }, [searchParams]);

  return (
    <div className="min-h-screen bg-[#F1F5F9] flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200 p-8 text-center shadow-sm">
        <MailCheck
          className={`h-10 w-10 mx-auto ${status === 'error' ? 'text-red-500' : 'text-[#1AA097]'}`}
        />
        <h1 className="text-xl font-bold text-[#12203A] mt-4">Email Verification</h1>
        <p className="text-sm text-slate-600 mt-2">{message}</p>
        <Link
          to="/login"
          className="mt-6 inline-block rounded-lg bg-[#2767B5] text-white px-5 py-2 text-sm font-semibold"
        >
          Continue to Sign In
        </Link>
      </div>
    </div>
  );
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [result, setResult] = useState<{ message: string; devResetUrl?: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiRequest<{ message: string; devResetUrl?: string }>(
      '/api/auth/forgot-password',
      { method: 'POST', body: JSON.stringify({ email }) },
    );
    setResult(res);
  };

  return (
    <div className="min-h-screen bg-[#F1F5F9] flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200 p-8 shadow-sm">
        <h1 className="text-xl font-bold text-[#12203A]">Forgot Password</h1>
        <p className="text-sm text-slate-600 mt-1">
          Enter your email address to receive a time-limited password reset link.
        </p>
        <form onSubmit={handleSubmit} className="mt-5 space-y-3">
          <input
            required
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.edu"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <button
            type="submit"
            className="w-full rounded-lg bg-[#2767B5] text-white py-2.5 text-sm font-semibold"
          >
            Send Reset Link
          </button>
        </form>
        {result && (
          <div className="mt-4 rounded-lg bg-[#1AA097]/15 p-3 text-xs text-[#12203A] space-y-2">
            <div>{result.message}</div>
            {result.devResetUrl && (
              <a href={result.devResetUrl} className="block font-semibold text-[#2767B5] underline">
                Open Dev Password Reset Link →
              </a>
            )}
          </div>
        )}
        <Link to="/login" className="mt-4 inline-block text-xs font-semibold text-[#2767B5] hover:underline">
          ← Back to Sign In
        </Link>
      </div>
    </div>
  );
}

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const [newPassword, setNewPassword] = useState('');
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const token = searchParams.get('token') ?? '';
    try {
      const res = await apiRequest<{ message: string }>('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token, newPassword }),
      });
      setStatus(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Password reset failed');
    }
  };

  return (
    <div className="min-h-screen bg-[#F1F5F9] flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200 p-8 shadow-sm">
        <h1 className="text-xl font-bold text-[#12203A]">Reset Your Password</h1>
        {error && <div className="mt-3 rounded bg-red-50 p-2.5 text-xs text-red-700">{error}</div>}
        {status ? (
          <div className="mt-4 space-y-3">
            <div className="rounded bg-[#1AA097]/15 p-3 text-xs text-[#12203A]">{status}</div>
            <Link to="/login" className="inline-block rounded-lg bg-[#2767B5] text-white px-4 py-2 text-xs font-semibold">
              Sign In with New Password
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-4 space-y-3">
            <input
              required
              minLength={8}
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="New password (min 8 chars)"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              className="w-full rounded-lg bg-[#2767B5] text-white py-2.5 text-sm font-semibold"
            >
              Update Password
            </button>
          </form>
        )}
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
