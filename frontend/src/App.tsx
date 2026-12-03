import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LandingPage } from './pages/LandingPage';
import {
  ForgotPasswordPage,
  LoginPage,
  MfaVerificationPage,
  OnboardingPage,
  PendingVerificationPage,
  RegisterPage,
  ResetPasswordPage,
  SelectRolePage,
  VerifyEmailPage,
} from './pages/AuthPages';
import { SecuritySettingsPage } from './pages/SecuritySettingsPage';
import { TaxonomyExplorerPage } from './pages/TaxonomyExplorerPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { StudentOverviewPage } from './pages/student/StudentOverviewPage';
import { StudentProfilePage } from './pages/student/StudentProfilePage';
import { AcademicDetailsPage } from './pages/student/AcademicDetailsPage';
import { StudentSkillsPage } from './pages/student/StudentSkillsPage';
import { ResumeManagementPage } from './pages/student/ResumeManagementPage';
import { ProjectPortfolioPage } from './pages/student/ProjectPortfolioPage';
import { CertificationsPage } from './pages/student/CertificationsPage';
import { CareerPreferencesPage } from './pages/student/CareerPreferencesPage';
import { SkillVerificationPage } from './pages/student/SkillVerificationPage';
import { StudentSettingsPage } from './pages/student/StudentSettingsPage';
import { StudentPortfolioPage } from './pages/student/StudentPortfolioPage';
import { StudentSkillGapPage } from './pages/student/StudentSkillGapPage';
import { StudentJobsPage } from './pages/student/StudentJobsPage';
import { StudentRoadmapPage } from './pages/student/StudentRoadmapPage';
import { IndustryDashboardPage } from './pages/industry/IndustryDashboardPage';
import { IndustryJobsPage } from './pages/industry/IndustryJobsPage';
import { AcademicianDashboardPage } from './pages/academician/AcademicianDashboardPage';
import { InstitutionDashboardPage } from './pages/institution/InstitutionDashboardPage';
import { InstitutionGovernancePage } from './pages/institution/InstitutionGovernancePage';
import type { UserRole } from './types';

function ProtectedRoute({
  allowedRoles,
  children,
}: {
  allowedRoles?: UserRole[];
  children: React.ReactNode;
}) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F1F5F9] text-slate-600 text-sm">
        Verifying session...
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  if (user.status === 'pending_verification') return <Navigate to="/pending-verification" replace />;
  if (allowedRoles && !allowedRoles.includes(user.activeRole)) {
    return <Navigate to={`/${user.activeRole}`} replace />;
  }
  return <>{children}</>;
}

function DashboardRedirect() {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user) return <Navigate to="/login" replace />;
  if (user.status === 'pending_verification') return <Navigate to="/pending-verification" replace />;
  return <Navigate to={`/${user.activeRole}`} replace />;
}

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/select-role" element={<SelectRolePage />} />
          <Route path="/register" element={<SelectRolePage />} />
          <Route path="/register/:role" element={<RegisterPage />} />
          <Route path="/verify-email" element={<VerifyEmailPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/onboarding" element={<OnboardingPage />} />
          <Route path="/pending-verification" element={<PendingVerificationPage />} />
          <Route path="/account-pending" element={<PendingVerificationPage />} />
          <Route path="/mfa-verification" element={<MfaVerificationPage />} />
          <Route path="/dashboard" element={<DashboardRedirect />} />

          <Route
            path="/taxonomy"
            element={
              <ProtectedRoute>
                <TaxonomyExplorerPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/notifications"
            element={
              <ProtectedRoute>
                <NotificationsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/settings/security"
            element={
              <ProtectedRoute>
                <SecuritySettingsPage />
              </ProtectedRoute>
            }
          />

          {/* Student Routes (All 10 Exact Subsections + AI Tools) */}
          <Route
            path="/student"
            element={
              <ProtectedRoute allowedRoles={['student']}>
                <StudentOverviewPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/student/profile"
            element={
              <ProtectedRoute allowedRoles={['student']}>
                <StudentProfilePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/student/academics"
            element={
              <ProtectedRoute allowedRoles={['student']}>
                <AcademicDetailsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/student/skills"
            element={
              <ProtectedRoute allowedRoles={['student']}>
                <StudentSkillsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/student/resumes"
            element={
              <ProtectedRoute allowedRoles={['student']}>
                <ResumeManagementPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/student/projects"
            element={
              <ProtectedRoute allowedRoles={['student']}>
                <ProjectPortfolioPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/student/certifications"
            element={
              <ProtectedRoute allowedRoles={['student']}>
                <CertificationsPage defaultTab="certifications" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/student/achievements"
            element={
              <ProtectedRoute allowedRoles={['student']}>
                <CertificationsPage defaultTab="achievements" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/student/career-preferences"
            element={
              <ProtectedRoute allowedRoles={['student']}>
                <CareerPreferencesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/student/verification"
            element={
              <ProtectedRoute allowedRoles={['student']}>
                <SkillVerificationPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/student/settings"
            element={
              <ProtectedRoute allowedRoles={['student']}>
                <StudentSettingsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/student/portfolio"
            element={
              <ProtectedRoute allowedRoles={['student']}>
                <StudentPortfolioPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/student/skill-gap"
            element={
              <ProtectedRoute allowedRoles={['student']}>
                <StudentSkillGapPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/student/jobs"
            element={
              <ProtectedRoute allowedRoles={['student']}>
                <StudentJobsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/student/roadmap"
            element={
              <ProtectedRoute allowedRoles={['student']}>
                <StudentRoadmapPage />
              </ProtectedRoute>
            }
          />

          {/* Industry Routes */}
          <Route
            path="/industry"
            element={
              <ProtectedRoute allowedRoles={['industry']}>
                <IndustryDashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/industry/jobs"
            element={
              <ProtectedRoute allowedRoles={['industry']}>
                <IndustryJobsPage />
              </ProtectedRoute>
            }
          />

          {/* Academician Routes */}
          <Route
            path="/academician"
            element={
              <ProtectedRoute allowedRoles={['academician', 'institution']}>
                <AcademicianDashboardPage />
              </ProtectedRoute>
            }
          />

          {/* Institution Routes */}
          <Route
            path="/institution"
            element={
              <ProtectedRoute allowedRoles={['institution']}>
                <InstitutionDashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/institution/governance"
            element={
              <ProtectedRoute allowedRoles={['institution']}>
                <InstitutionGovernancePage />
              </ProtectedRoute>
            }
          />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
