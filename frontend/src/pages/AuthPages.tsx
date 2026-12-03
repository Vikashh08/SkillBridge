import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Briefcase,
  Building2,
  CheckCircle2,
  GraduationCap,
  KeyRound,
  Lock,
  MailCheck,
  Shield,
  Sparkles,
} from 'lucide-react';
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
  const [rememberMe, setRememberMe] = useState(true);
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
          rememberMe,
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
          navigate('/account-pending');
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
    <div className="min-h-screen bg-[#F2F5F8] flex items-center justify-center p-4 sm:p-8">
      <div className="max-w-5xl w-full bg-white rounded-2xl shadow-lg border border-slate-200 overflow-hidden grid lg:grid-cols-12">
        {/* Left Branding Panel */}
        <div className="lg:col-span-5 bg-[#10243A] text-white p-8 sm:p-10 flex flex-col justify-between">
          <div>
            <Link to="/" className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-[#176B87] to-[#16A6A1] flex items-center justify-center font-bold">
                SB
              </div>
              <div>
                <div className="font-bold text-lg leading-none">SkillBridge</div>
                <div className="text-[11px] text-[#16A6A1] mt-0.5">Connect Skills. Build Careers.</div>
              </div>
            </Link>

            <h1 className="text-2xl font-bold mt-10 leading-snug">
              Welcome back to your SkillBridge workspace.
            </h1>
            <p className="text-sm text-slate-300 mt-3 leading-relaxed">
              Access role-based dashboards tailored for students, industry recruiters, academicians, and institutions.
            </p>
          </div>

          <div className="mt-10 space-y-3 text-xs text-slate-300">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 text-[#16A6A1] shrink-0" />
              <span>Verified O*NET skill portfolios &amp; gap tracking</span>
            </div>
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 text-[#16A6A1] shrink-0" />
              <span>AI-assisted resume extraction with human review</span>
            </div>
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 text-[#16A6A1] shrink-0" />
              <span>Role-isolated access &amp; session security</span>
            </div>
          </div>
        </div>

        {/* Right Login Form */}
        <div className="lg:col-span-7 p-8 sm:p-10">
          <h2 className="text-xl font-bold text-[#10243A]">Sign In</h2>
          <p className="text-xs text-slate-500 mt-1">Enter your account credentials to continue.</p>

          {error && (
            <div className="mt-4 flex items-start gap-2 rounded-xl bg-red-50 border border-red-200 p-3 text-sm text-red-700">
              <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handlePasswordLogin} className="mt-5 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Email Address</label>
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@university.edu"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-slate-700">Password</label>
                <Link to="/forgot-password" className="text-xs font-semibold text-[#176B87] hover:underline">
                  Forgot password?
                </Link>
              </div>
              <input
                required
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
              />
            </div>

            {mfaRequired && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  6-Digit Authenticator or Recovery Code
                </label>
                <input
                  required
                  value={mfaCode}
                  onChange={(e) => setMfaCode(e.target.value)}
                  placeholder="123456"
                  className="w-full rounded-xl border border-[#16A6A1] px-3.5 py-2.5 text-sm"
                />
              </div>
            )}

            <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="rounded border-slate-300 text-[#176B87]"
              />
              Remember me on this device
            </label>

            <button
              type="submit"
              disabled={submitting}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#10243A] hover:bg-[#193554] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
            >
              <Lock className="h-4 w-4" />
              {submitting ? 'Signing in...' : mfaRequired ? 'Verify MFA & Sign In' : 'Login'}
            </button>
          </form>

          {/* Google / OIDC Sign-In */}
          <div className="mt-5 pt-5 border-t border-slate-200 space-y-2.5">
            <a
              href={`${API_BASE}/api/auth/login?kc_idp_hint=google`}
              className="w-full flex items-center justify-center gap-2 rounded-xl border border-slate-300 hover:bg-slate-50 px-4 py-2.5 text-sm font-semibold text-[#10243A] transition-colors"
            >
              Sign in with Google
            </a>

            <a
              href={`${API_BASE}/api/auth/login`}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#176B87] hover:bg-[#16A6A1] px-4 py-2 text-xs font-semibold text-white transition-colors"
            >
              <KeyRound className="h-3.5 w-3.5" />
              SSO ({oidcConfig?.providerName ?? 'OpenID Connect'})
            </a>

            {oidcConfig?.oidcMode === 'dev-oidc' && (
              <form onSubmit={handleDevLogin} className="pt-3 border-t border-slate-200 space-y-2">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Quick Local Demo Access
                </div>
                <div className="flex gap-2">
                  <select
                    value={devEmail}
                    onChange={(e) => setDevEmail(e.target.value)}
                    className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white"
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
                    className="rounded-xl bg-slate-800 hover:bg-slate-700 px-4 py-2 text-xs font-semibold text-white shrink-0"
                  >
                    Demo Sign In
                  </button>
                </div>
              </form>
            )}
          </div>

          <p className="mt-6 text-center text-sm text-slate-600">
            New to SkillBridge?{' '}
            <Link to="/select-role" className="font-semibold text-[#176B87] hover:underline">
              Create an account
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}

const ROLE_CARDS: Array<{
  role: UserRole;
  title: string;
  desc: string;
  badge: string;
  icon: React.ReactNode;
}> = [
  {
    role: 'student',
    title: 'Student',
    desc: 'Build your profile, showcase skills and find opportunities.',
    badge: 'Self registration',
    icon: <GraduationCap className="h-6 w-6 text-[#176B87]" />,
  },
  {
    role: 'industry',
    title: 'Industry',
    desc: 'Publish jobs and discover skilled candidates.',
    badge: 'Verification',
    icon: <Briefcase className="h-6 w-6 text-[#16A6A1]" />,
  },
  {
    role: 'academician',
    title: 'Academician',
    desc: 'Manage courses and learning outcomes.',
    badge: 'Verification',
    icon: <BookOpen className="h-6 w-6 text-[#176B87]" />,
  },
  {
    role: 'institution',
    title: 'Institution',
    desc: 'Monitor academic and industry alignment.',
    badge: 'Approval required',
    icon: <Building2 className="h-6 w-6 text-[#16A6A1]" />,
  },
];

export function SelectRolePage() {
  return (
    <div className="min-h-screen bg-[#F2F5F8] flex flex-col justify-center py-12 px-4 sm:px-6">
      <div className="max-w-4xl w-full mx-auto">
        <div className="text-center mb-8">
          <Link to="/" className="inline-flex items-center gap-2 mb-4">
            <div className="h-8 w-8 rounded-xl bg-gradient-to-br from-[#176B87] to-[#16A6A1] text-white flex items-center justify-center font-bold text-sm">
              SB
            </div>
            <span className="font-bold text-lg text-[#10243A]">SkillBridge</span>
          </Link>
          <h1 className="text-3xl font-bold text-[#10243A]">Select Your Role</h1>
          <p className="text-sm text-slate-600 mt-1.5">
            Choose how you will use SkillBridge. Public administrator sign-up is disabled for security.
          </p>
        </div>

        <div className="grid sm:grid-cols-2 gap-5">
          {ROLE_CARDS.map((card) => (
            <Link
              key={card.role}
              to={`/register/${card.role}`}
              className="group bg-white rounded-2xl border border-slate-200 p-6 shadow-sm hover:border-[#176B87] hover:shadow-md transition-all flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-center justify-between mb-4">
                  <div className="h-12 w-12 rounded-xl bg-[#F2F5F8] flex items-center justify-center">
                    {card.icon}
                  </div>
                  <span className="rounded-full bg-[#F2F5F8] border border-slate-200 px-3 py-1 text-xs font-semibold text-[#176B87]">
                    {card.badge}
                  </span>
                </div>
                <h2 className="text-xl font-bold text-[#10243A] group-hover:text-[#176B87] transition-colors">
                  {card.title}
                </h2>
                <p className="text-sm text-slate-600 mt-1.5">{card.desc}</p>
              </div>
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#176B87]">
                Continue as {card.title} <ArrowRight className="h-3.5 w-3.5" />
              </div>
            </Link>
          ))}
        </div>

        <p className="mt-8 text-center text-sm text-slate-600">
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-[#176B87] hover:underline">
            Sign In
          </Link>
        </p>
      </div>
    </div>
  );
}

const STEPS_BY_ROLE: Record<UserRole, [string, string, string]> = {
  student: ['Personal Details', 'Academic Details', 'Account Credentials'],
  industry: ['Company Details', 'Contact Details', 'Verification & Credentials'],
  academician: ['Personal Details', 'Institution Details', 'Department & Credentials'],
  institution: ['Institution Details', 'Representative Details', 'Verification & Credentials'],
};

export function RegisterPage() {
  const { setUser } = useAuth();
  const navigate = useNavigate();
  const { role: roleParam } = useParams<{ role?: string }>();
  const initialRole: UserRole =
    roleParam && ['student', 'industry', 'academician', 'institution'].includes(roleParam)
      ? (roleParam as UserRole)
      : 'student';

  const [role, setRole] = useState<UserRole>(initialRole);
  const [step, setStep] = useState(1);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  // Shared credentials & identity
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

  useEffect(() => {
    setRole(initialRole);
    setStep(1);
    setFieldErrors({});
  }, [initialRole]);

  const stepLabels = STEPS_BY_ROLE[role];

  const validateStep = (s: number): boolean => {
    const errs: Record<string, string> = {};
    if (s === 1) {
      if ((role === 'student' || role === 'academician') && !fullName.trim()) {
        errs.fullName = 'Full name is required.';
      }
      if ((role === 'industry' || role === 'institution') && !organizationName.trim()) {
        errs.organizationName = 'Organization name is required.';
      }
    }
    if (s === 2) {
      if (role === 'industry' && !contactPerson.trim() && !fullName.trim()) {
        errs.fullName = 'Representative or contact name is required.';
      }
      if (role === 'institution' && !fullName.trim()) {
        errs.fullName = 'Representative full name is required.';
      }
      if (role === 'academician' && !organizationName.trim()) {
        errs.organizationName = 'Institution name is required.';
      }
    }
    if (s === 3) {
      if (!email.includes('@')) errs.email = 'Enter a valid email address.';
      if (password.length < 8) errs.password = 'Password must be at least 8 characters.';
    }
    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleNext = () => {
    if (validateStep(step)) setStep((s) => Math.min(3, s + 1));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateStep(3)) return;
    setError(null);
    setSubmitting(true);
    try {
      const data = await apiRequest<{ user: AuthUser; devVerificationUrl?: string }>(
        '/api/auth/register',
        {
          method: 'POST',
          body: JSON.stringify({
            fullName: fullName || contactPerson || organizationName,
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
    <div className="min-h-screen bg-[#F2F5F8] flex flex-col justify-center py-10 px-4">
      <div className="max-w-xl w-full mx-auto bg-white rounded-2xl shadow-sm border border-slate-200 p-8">
        <div className="flex items-center justify-between mb-4">
          <Link to="/select-role" className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#176B87] hover:underline">
            <ArrowLeft className="h-3.5 w-3.5" /> Change Role
          </Link>
          <span className="rounded-full bg-[#F2F5F8] px-3 py-1 text-xs font-bold text-[#10243A] capitalize">
            {role} Registration
          </span>
        </div>

        <h1 className="text-2xl font-bold text-[#10243A]">Create Your Account</h1>
        <p className="text-xs text-slate-500 mt-1">
          {role === 'student'
            ? 'Students gain access right after verifying email.'
            : 'Requires email verification plus organization approval.'}
        </p>

        {/* 3-Step Indicator */}
        {!verifyUrl && (
          <div className="mt-6 grid grid-cols-3 gap-2">
            {stepLabels.map((label, idx) => {
              const num = idx + 1;
              const active = step === num;
              const done = step > num;
              return (
                <div key={label} className="space-y-1.5">
                  <div
                    className={`h-1.5 rounded-full transition-colors ${
                      done ? 'bg-[#16A6A1]' : active ? 'bg-[#176B87]' : 'bg-slate-200'
                    }`}
                  />
                  <div
                    className={`text-[11px] font-semibold truncate ${
                      active ? 'text-[#10243A]' : done ? 'text-[#16A6A1]' : 'text-slate-400'
                    }`}
                  >
                    {num}. {label}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {error && (
          <div className="mt-4 rounded-xl bg-red-50 border border-red-200 p-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {verifyUrl ? (
          <div className="mt-6 rounded-xl bg-teal-50 border border-teal-200 p-5 space-y-3">
            <div className="font-bold text-[#10243A] flex items-center gap-2">
              <MailCheck className="h-5 w-5 text-[#16A6A1]" /> Account Created — Verify Your Email
            </div>
            <p className="text-xs text-slate-600">
              In local dev mode, click below to verify your email right away:
            </p>
            <div className="flex flex-wrap gap-3">
              <a href={verifyUrl} className="rounded-xl bg-[#176B87] text-white px-4 py-2 text-xs font-semibold">
                Verify Email Now
              </a>
              <button
                type="button"
                onClick={() => navigate('/onboarding')}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-[#10243A]"
              >
                Continue to Onboarding
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {/* STEP 1 */}
            {step === 1 && (
              <div className="space-y-4">
                {(role === 'student' || role === 'academician') ? (
                  <>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name *</label>
                      <input
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Rahul Sharma"
                        className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                      />
                      {fieldErrors.fullName && <p className="text-xs text-red-600 mt-1">{fieldErrors.fullName}</p>}
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Phone Number (Optional)</label>
                      <input
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+91 98765 43210"
                        className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                      />
                    </div>
                  </>
                ) : (
                  <>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {role === 'industry' ? 'Company Name *' : 'Institution Name *'}
                      </label>
                      <input
                        value={organizationName}
                        onChange={(e) => setOrganizationName(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                      />
                      {fieldErrors.organizationName && (
                        <p className="text-xs text-red-600 mt-1">{fieldErrors.organizationName}</p>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      {role === 'industry' ? (
                        <input
                          value={industry}
                          onChange={(e) => setIndustry(e.target.value)}
                          placeholder="Industry (e.g. FinTech)"
                          className="rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                        />
                      ) : (
                        <select
                          value={institutionType}
                          onChange={(e) => setInstitutionType(e.target.value)}
                          className="rounded-xl border border-slate-300 px-3.5 py-2 text-sm bg-white"
                        >
                          <option value="University">University</option>
                          <option value="Institute of Technology">Institute of Technology</option>
                          <option value="College">College</option>
                        </select>
                      )}
                      <input
                        value={website}
                        onChange={(e) => setWebsite(e.target.value)}
                        placeholder="https://website.com"
                        className="rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                      />
                    </div>
                  </>
                )}
              </div>
            )}

            {/* STEP 2 */}
            {step === 2 && (
              <div className="space-y-4">
                {role === 'student' && (
                  <>
                    <input
                      value={organizationName}
                      onChange={(e) => setOrganizationName(e.target.value)}
                      placeholder="College / University"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                    />
                    <div className="grid grid-cols-2 gap-3">
                      <input
                        value={education}
                        onChange={(e) => setEducation(e.target.value)}
                        placeholder="Degree (e.g. B.Tech CS)"
                        className="rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                      />
                      <input
                        value={specialization}
                        onChange={(e) => setSpecialization(e.target.value)}
                        placeholder="Branch"
                        className="rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <input
                        type="number"
                        value={graduationYear}
                        onChange={(e) => setGraduationYear(Number(e.target.value))}
                        placeholder="Grad Year"
                        className="rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                      />
                      <input
                        value={semester}
                        onChange={(e) => setSemester(e.target.value)}
                        placeholder="Semester"
                        className="rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                      />
                    </div>
                  </>
                )}

                {role === 'industry' && (
                  <>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Contact / Recruiter Name *</label>
                      <input
                        value={fullName}
                        onChange={(e) => {
                          setFullName(e.target.value);
                          setContactPerson(e.target.value);
                        }}
                        className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                      />
                      {fieldErrors.fullName && <p className="text-xs text-red-600 mt-1">{fieldErrors.fullName}</p>}
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <input
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="Work Phone"
                        className="rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                      />
                      <input
                        value={companySize}
                        onChange={(e) => setCompanySize(e.target.value)}
                        placeholder="Team Size (e.g. 50-200)"
                        className="rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                      />
                    </div>
                  </>
                )}

                {role === 'academician' && (
                  <>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Institution Name *</label>
                      <input
                        value={organizationName}
                        onChange={(e) => setOrganizationName(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                      />
                      {fieldErrors.organizationName && (
                        <p className="text-xs text-red-600 mt-1">{fieldErrors.organizationName}</p>
                      )}
                    </div>
                    <input
                      value={designation}
                      onChange={(e) => setDesignation(e.target.value)}
                      placeholder="Designation (e.g. Assistant Professor)"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                    />
                  </>
                )}

                {role === 'institution' && (
                  <>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Representative Full Name *</label>
                      <input
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                      />
                      {fieldErrors.fullName && <p className="text-xs text-red-600 mt-1">{fieldErrors.fullName}</p>}
                    </div>
                    <input
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="Campus Address"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                    />
                  </>
                )}
              </div>
            )}

            {/* STEP 3 */}
            {step === 3 && (
              <div className="space-y-4">
                {role === 'academician' && (
                  <div className="grid grid-cols-2 gap-3">
                    <input
                      value={department}
                      onChange={(e) => setDepartment(e.target.value)}
                      placeholder="Department"
                      className="rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                    />
                    <input
                      value={specialization}
                      onChange={(e) => setSpecialization(e.target.value)}
                      placeholder="Specialization"
                      className="rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Work / Academic Email *</label>
                  <input
                    required
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@university.edu"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                  />
                  {fieldErrors.email && <p className="text-xs text-red-600 mt-1">{fieldErrors.email}</p>}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Password (min 8 chars) *</label>
                  <input
                    required
                    minLength={8}
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                  />
                  {fieldErrors.password && <p className="text-xs text-red-600 mt-1">{fieldErrors.password}</p>}
                </div>
              </div>
            )}

            <div className="flex items-center justify-between gap-3 pt-3">
              {step > 1 ? (
                <button
                  type="button"
                  onClick={() => setStep((s) => Math.max(1, s - 1))}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-[#10243A] hover:bg-slate-50"
                >
                  <ArrowLeft className="h-4 w-4" /> Back
                </button>
              ) : (
                <span />
              )}

              {step < 3 ? (
                <button
                  type="button"
                  onClick={handleNext}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#176B87] hover:bg-[#16A6A1] px-5 py-2.5 text-sm font-semibold text-white"
                >
                  Continue <ArrowRight className="h-4 w-4" />
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#10243A] hover:bg-[#193554] px-5 py-2.5 text-sm font-semibold text-white"
                >
                  {submitting ? 'Creating Account...' : 'Complete Registration'}
                </button>
              )}
            </div>
          </form>
        )}

        <p className="mt-6 text-center text-sm text-slate-600">
          Already registered?{' '}
          <Link to="/login" className="font-semibold text-[#176B87] hover:underline">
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
    <div className="min-h-screen bg-[#F2F5F8] flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200 p-8 text-center shadow-sm">
        <MailCheck
          className={`h-10 w-10 mx-auto ${status === 'error' ? 'text-red-500' : 'text-[#16A6A1]'}`}
        />
        <h1 className="text-xl font-bold text-[#10243A] mt-4">Email Verification</h1>
        <p className="text-sm text-slate-600 mt-2">{message}</p>
        <Link
          to="/login"
          className="mt-6 inline-block rounded-xl bg-[#176B87] text-white px-5 py-2.5 text-sm font-semibold"
        >
          Continue to Login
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
    <div className="min-h-screen bg-[#F2F5F8] flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200 p-8 shadow-sm">
        <h1 className="text-xl font-bold text-[#10243A]">Forgot Password</h1>
        <p className="text-sm text-slate-600 mt-1">
          Enter your email address to receive a password reset link.
        </p>
        <form onSubmit={handleSubmit} className="mt-5 space-y-3">
          <input
            required
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.edu"
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
          />
          <button
            type="submit"
            className="w-full rounded-xl bg-[#176B87] hover:bg-[#16A6A1] text-white py-2.5 text-sm font-semibold"
          >
            Send Reset Link
          </button>
        </form>
        {result && (
          <div className="mt-4 rounded-xl bg-teal-50 p-3 text-xs text-[#10243A] space-y-2">
            <div>{result.message}</div>
            {result.devResetUrl && (
              <a href={result.devResetUrl} className="block font-semibold text-[#176B87] underline">
                Open Dev Password Reset Link →
              </a>
            )}
          </div>
        )}
        <Link to="/login" className="mt-4 inline-block text-xs font-semibold text-[#176B87] hover:underline">
          ← Back to Login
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
    <div className="min-h-screen bg-[#F2F5F8] flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200 p-8 shadow-sm">
        <h1 className="text-xl font-bold text-[#10243A]">Reset Your Password</h1>
        {error && <div className="mt-3 rounded-xl bg-red-50 p-3 text-xs text-red-700">{error}</div>}
        {status ? (
          <div className="mt-4 space-y-3">
            <div className="rounded-xl bg-teal-50 p-3 text-xs text-[#10243A]">{status}</div>
            <Link to="/login" className="inline-block rounded-xl bg-[#176B87] text-white px-4 py-2 text-xs font-semibold">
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
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            />
            <button
              type="submit"
              className="w-full rounded-xl bg-[#176B87] text-white py-2.5 text-sm font-semibold"
            >
              Update Password
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

export function MfaVerificationPage() {
  const [code, setCode] = useState('');
  const navigate = useNavigate();
  return (
    <div className="min-h-screen bg-[#F2F5F8] flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200 p-8 shadow-sm text-center">
        <Sparkles className="h-8 w-8 text-[#16A6A1] mx-auto" />
        <h1 className="text-xl font-bold text-[#10243A] mt-3">Two-Factor Verification</h1>
        <p className="text-sm text-slate-600 mt-1">
          Enter the 6-digit code from your authenticator app or sign in from the login screen.
        </p>
        <input
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="123456"
          className="mt-4 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-center tracking-widest text-base"
        />
        <button
          onClick={() => navigate('/login')}
          className="mt-4 w-full rounded-xl bg-[#10243A] text-white py-2.5 text-sm font-semibold"
        >
          Return to Login
        </button>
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
        navigate('/account-pending');
      } else {
        navigate(`/${user?.activeRole ?? 'student'}`);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F2F5F8] flex items-center justify-center p-6">
      <div className="max-w-lg w-full bg-white rounded-2xl border border-slate-200 p-8 shadow-sm">
        <div className="flex items-center gap-2 text-[#16A6A1] text-xs font-semibold uppercase tracking-wider">
          <CheckCircle2 className="h-4 w-4" /> Profile Setup
        </div>
        <h1 className="text-2xl font-bold text-[#10243A] mt-2">Complete Your Profile</h1>
        <p className="text-sm text-slate-600 mt-1">
          Tell SkillBridge about your background to personalize your workspace.
        </p>

        <form onSubmit={handleSave} className="mt-6 space-y-4">
          {user?.activeRole === 'student' && (
            <>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Degree / Education</label>
                <input
                  value={education}
                  onChange={(e) => setEducation(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Department</label>
                  <input
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Graduation Year</label>
                  <input
                    type="number"
                    value={graduationYear}
                    onChange={(e) => setGraduationYear(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Career Goals</label>
                <textarea
                  rows={3}
                  value={careerGoals}
                  onChange={(e) => setCareerGoals(e.target.value)}
                  placeholder="Target roles or skills you want to learn..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </>
          )}
          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-xl bg-[#176B87] hover:bg-[#16A6A1] px-4 py-2.5 text-sm font-semibold text-white"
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
  const isRejected = user?.roles?.some((r) => r.approvalStatus === 'rejected');

  return (
    <div className="min-h-screen bg-[#F2F5F8] flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200 p-8 text-center shadow-sm">
        <div
          className={`h-12 w-12 rounded-full flex items-center justify-center mx-auto ${
            isRejected ? 'bg-red-100 text-red-600' : 'bg-amber-100 text-amber-700'
          }`}
        >
          <Shield className="h-6 w-6" />
        </div>
        <h1 className="text-xl font-bold text-[#10243A] mt-4">
          {isRejected ? 'Account Review Required' : 'Account Pending Approval'}
        </h1>
        <p className="text-sm text-slate-600 mt-2">
          {isRejected
            ? `Your role verification for ${user?.email} was not approved. Please contact your institution administrator to request another review.`
            : `Your account (${user?.email}) is awaiting organization administrator approval before protected features unlock.`}
        </p>
        <button
          onClick={() => void logout()}
          className="mt-6 px-5 py-2.5 rounded-xl bg-[#10243A] text-white text-sm font-semibold"
        >
          Sign Out
        </button>
      </div>
    </div>
  );
}
