-- SkillBridge Phase 3 Migration: Credential Digests, Benchmarking & External Learning Integrations

ALTER TABLE documents
  ADD COLUMN IF NOT EXISTS sha256_digest TEXT;

CREATE TABLE IF NOT EXISTS learning_platform_integrations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
  provider_name TEXT NOT NULL,
  integration_type TEXT NOT NULL CHECK (integration_type IN ('lti_1_3', 'rest_api', 'webhook')),
  endpoint_url TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused')),
  last_synced_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, provider_name)
);

CREATE TABLE IF NOT EXISTS external_credential_syncs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  integration_id UUID NOT NULL REFERENCES learning_platform_integrations(id) ON DELETE CASCADE,
  external_course_title TEXT NOT NULL,
  mapped_skill_id UUID REFERENCES skills(id) ON DELETE SET NULL,
  completion_date DATE NOT NULL DEFAULT CURRENT_DATE,
  credential_code TEXT NOT NULL,
  verified BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (student_id, integration_id, credential_code)
);
