-- SkillBridge Phase 2 Migration: Notifications, Collaboration Metadata & Richer Analytics Support

CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category TEXT NOT NULL CHECK (category IN ('application', 'deadline', 'profile', 'governance', 'collaboration')),
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  link TEXT,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_unread
  ON notifications(user_id, is_read, created_at DESC);

-- Add structured explanation & sequence ordering support for learning resources
ALTER TABLE learning_resources
  ADD COLUMN IF NOT EXISTS sequence_order INTEGER NOT NULL DEFAULT 1;

-- Add structured interview/application feedback and collaboration metadata
ALTER TABLE shortlists
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
