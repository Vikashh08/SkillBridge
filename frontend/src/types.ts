export type UserRole = 'student' | 'industry' | 'academician' | 'institution';

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  status: 'pending_verification' | 'active' | 'suspended';
  onboardingCompleted: boolean;
  emailVerified?: boolean;
  mfaEnabled?: boolean;
  sessionId?: string;
  permissions?: string[];
  activeRole: UserRole;
  organizationId: string | null;
  roles: Array<{
    id: string;
    role: UserRole;
    organizationId: string | null;
    organizationName: string | null;
    approvalStatus: 'pending' | 'approved' | 'rejected';
  }>;
}

export interface OnetSkill {
  id: string;
  name: string;
  description: string;
  category: 'technical' | 'soft' | 'domain' | 'tool';
  skill_group?: string;
  taxonomy_source: string;
  external_id: string;
  taxonomy_version: string;
  aliases: string[];
}

export interface OnetOccupation {
  id: string;
  soc_code: string;
  title: string;
  description: string;
  job_zone: number;
  skills: Array<{
    skillId: string;
    externalId: string;
    name: string;
    category: string;
    importance: number;
    level: number;
  }>;
}

export interface JobPosting {
  id: string;
  title: string;
  description: string;
  opportunity_type: 'full_time' | 'internship' | 'sponsored_project' | 'research' | 'guest_lecture';
  location: string;
  work_mode: 'onsite' | 'hybrid' | 'remote';
  duration?: string | null;
  eligibility?: string | null;
  status: 'draft' | 'published' | 'closed' | 'archived';
  deadline?: string | null;
  created_at?: string;
  organization_name: string;
  industry?: string | null;
  soc_code?: string | null;
  occupation_title?: string | null;
  applicant_count?: number;
  skills: Array<{
    skillId: string;
    skillName: string;
    externalId: string;
    requirementType: 'required' | 'preferred';
    importance: number;
    expectedProficiency: string;
    sourcePhrase?: string | null;
  }>;
}
