-- 008_proctored_skill_assessments.sql
-- Adds server-managed assessment sessions with randomized questions, shuffled options,
-- strict expiration timestamps, proctoring violation tracking, and integrity flags.

CREATE TABLE IF NOT EXISTS skill_assessment_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  skill_id UUID NOT NULL REFERENCES skills(id) ON DELETE CASCADE,
  question_payload JSONB NOT NULL,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  submitted_at TIMESTAMPTZ,
  tab_switch_count INTEGER NOT NULL DEFAULT 0,
  violation_events JSONB NOT NULL DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'in_progress'
    CHECK (status IN ('in_progress', 'submitted', 'invalidated', 'expired'))
);

CREATE INDEX IF NOT EXISTS idx_skill_assessment_sessions_lookup
  ON skill_assessment_sessions(student_id, skill_id, started_at DESC);

ALTER TABLE skill_assessments
  ADD COLUMN IF NOT EXISTS session_id UUID REFERENCES skill_assessment_sessions(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS integrity_status TEXT NOT NULL DEFAULT 'clean'
    CHECK (integrity_status IN ('clean', 'flagged', 'invalidated')),
  ADD COLUMN IF NOT EXISTS violation_count INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS duration_seconds INTEGER;
