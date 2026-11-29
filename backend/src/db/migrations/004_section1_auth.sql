-- Section 1 Complete Auth & RBAC Migration

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS email_verified_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS phone TEXT,
  ADD COLUMN IF NOT EXISTS role_metadata JSONB NOT NULL DEFAULT '{}'::jsonb;

-- Mark existing active OIDC/seeded users as email-verified
UPDATE users SET email_verified_at = NOW() WHERE status = 'active' AND email_verified_at IS NULL;

-- Normalized roles & permissions tables
CREATE TABLE IF NOT EXISTS roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE CHECK (name IN ('student', 'industry', 'academician', 'institution')),
  description TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS role_permissions (
  role_id UUID NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  permission_id UUID NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
  PRIMARY KEY (role_id, permission_id)
);

CREATE TABLE IF NOT EXISTS email_verification_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  refresh_token_hash TEXT NOT NULL UNIQUE,
  user_agent TEXT,
  ip_address TEXT,
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revoked_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS login_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL,
  ip_address TEXT,
  user_agent TEXT,
  success BOOLEAN NOT NULL,
  reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS mfa_settings (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  enabled BOOLEAN NOT NULL DEFAULT FALSE,
  totp_secret TEXT,
  recovery_code_hashes TEXT[] NOT NULL DEFAULT '{}',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_sessions_user_id ON user_sessions(user_id, revoked_at);
CREATE INDEX IF NOT EXISTS idx_login_attempts_email_time ON login_attempts(LOWER(email), created_at DESC);

-- Seed canonical roles & granular permissions
INSERT INTO roles (name, description) VALUES
  ('student', 'Develop employable skills, manage portfolios, and apply to opportunities'),
  ('industry', 'Publish opportunities, rank candidates, and review permitted portfolios'),
  ('academician', 'Manage courses, learning outcomes, and O*NET curriculum mappings'),
  ('institution', 'Oversee institution governance, approvals, analytics, and audits')
ON CONFLICT (name) DO NOTHING;

INSERT INTO permissions (name, description) VALUES
  ('profile:manage_own', 'Manage own profile and privacy settings'),
  ('resume:upload_own', 'Upload resumes and portfolio documents'),
  ('application:submit', 'Submit and track own job/internship applications'),
  ('job:publish_org', 'Create and manage jobs for own organization'),
  ('application:review_org', 'Review applicants and shortlists for own organization'),
  ('course:manage_inst', 'Create courses and learning outcomes for institution'),
  ('outcome:map_skills', 'Map learning outcomes to O*NET skills'),
  ('analytics:institution', 'View aggregated institutional analytics and benchmarking'),
  ('governance:manage', 'Approve roles, manage account statuses, and view audit logs'),
  ('credential:verify', 'Verify or reject student uploaded certificates and reports')
ON CONFLICT (name) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON (
  (r.name = 'student' AND p.name IN ('profile:manage_own', 'resume:upload_own', 'application:submit')) OR
  (r.name = 'industry' AND p.name IN ('profile:manage_own', 'job:publish_org', 'application:review_org')) OR
  (r.name = 'academician' AND p.name IN ('profile:manage_own', 'course:manage_inst', 'outcome:map_skills', 'credential:verify', 'analytics:institution')) OR
  (r.name = 'institution' AND p.name IN ('profile:manage_own', 'course:manage_inst', 'outcome:map_skills', 'analytics:institution', 'governance:manage', 'credential:verify'))
)
ON CONFLICT DO NOTHING;
