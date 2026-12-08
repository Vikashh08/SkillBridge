-- 007_skill_groups_catalog.sql
-- Adds structured academic/industry skill_group categories (e.g., Programming Languages,
-- Frontend Development, Databases & Storage, Business & Management, Core Engineering & IoT)
-- while keeping the high-level skills.category ('technical' | 'soft' | 'domain' | 'tool') intact.

ALTER TABLE skills
  ADD COLUMN IF NOT EXISTS skill_group TEXT NOT NULL DEFAULT 'Core CS & Systems';

CREATE INDEX IF NOT EXISTS idx_skills_skill_group ON skills (skill_group);
