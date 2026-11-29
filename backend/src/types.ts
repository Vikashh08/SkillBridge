export type UserRole = 'student' | 'industry' | 'academician' | 'institution';
export type AccountStatus = 'pending_verification' | 'active' | 'suspended';
export type ApprovalStatus = 'pending' | 'approved' | 'rejected';

export interface RoleAssignment {
  id: string;
  role: UserRole;
  organizationId: string | null;
  organizationName: string | null;
  organizationType: 'institution' | 'company' | null;
  approvalStatus: ApprovalStatus;
}

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  status: AccountStatus;
  onboardingCompleted: boolean;
  emailVerified: boolean;
  mfaEnabled: boolean;
  activeRole: UserRole;
  organizationId: string | null;
  sessionId?: string;
  permissions: string[];
  roles: RoleAssignment[];
}
