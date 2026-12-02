-- Section 2 Student Portal Migration: Education Records, Normalized Projects, Certifications, Achievements, Career Preferences & Skill Evidence

ALTER TABLE student_profiles
  ADD COLUMN IF NOT EXISTS location TEXT,
  ADD COLUMN IF NOT EXISTS linkedin_url TEXT,
  ADD COLUMN IF NOT EXISTS github_url TEXT,
  ADD COLUMN IF NOT EXISTS portfolio_url TEXT;

-- Extend proficiency check to include 'elementary' and add experience_months
ALTER TABLE student_skills DROP CONSTRAINT IF EXISTS student_skills_proficiency_check;
ALTER TABLE student_skills
  ADD CONSTRAINT student_skills_proficiency_check
  CHECK (proficiency IN ('beginner', 'elementary', 'intermediate', 'advanced', 'expert'));
ALTER TABLE student_skills
  ADD COLUMN IF NOT EXISTS experience_months INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS education_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  institution_name TEXT NOT NULL,
  degree TEXT NOT NULL,
  branch TEXT,
  start_year INTEGER,
  graduation_year INTEGER,
  current_semester INTEGER,
  cgpa NUMERIC(4, 2),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS student_projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Web Application',
  description TEXT NOT NULL,
  github_url TEXT,
  live_url TEXT,
  start_date DATE,
  end_date DATE,
  team_members TEXT,
  individual_contribution TEXT,
  outcome TEXT,
  visibility TEXT NOT NULL DEFAULT 'recruiters' CHECK (visibility IN ('private', 'applied_recruiters', 'recruiters')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS project_skills (
  project_id UUID NOT NULL REFERENCES student_projects(id) ON DELETE CASCADE,
  skill_id UUID NOT NULL REFERENCES skills(id) ON DELETE CASCADE,
  PRIMARY KEY (project_id, skill_id)
);

CREATE TABLE IF NOT EXISTS student_certifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  issuing_organization TEXT NOT NULL,
  issue_date DATE,
  expiry_date DATE,
  credential_id TEXT,
  credential_url TEXT,
  document_id UUID REFERENCES documents(id) ON DELETE SET NULL,
  verification_status TEXT NOT NULL DEFAULT 'pending' CHECK (verification_status IN ('pending', 'verified', 'rejected')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS student_achievements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'competition' CHECK (category IN ('competition', 'hackathon', 'publication', 'award', 'leadership', 'workshop', 'volunteering')),
  organizer TEXT,
  achieved_date DATE,
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS career_preferences (
  student_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  target_roles TEXT[] NOT NULL DEFAULT '{}',
  preferred_industries TEXT[] NOT NULL DEFAULT '{}',
  preferred_locations TEXT[] NOT NULL DEFAULT '{}',
  work_preference TEXT NOT NULL DEFAULT 'hybrid' CHECK (work_preference IN ('onsite', 'hybrid', 'remote', 'flexible')),
  employment_types TEXT[] NOT NULL DEFAULT '{}',
  expected_graduation DATE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS skill_evidence (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  skill_id UUID NOT NULL REFERENCES skills(id) ON DELETE CASCADE,
  evidence_type TEXT NOT NULL CHECK (evidence_type IN ('project', 'certificate', 'assessment', 'endorsement')),
  reference_id UUID,
  reference_title TEXT NOT NULL,
  reference_url TEXT,
  verified_status TEXT NOT NULL DEFAULT 'evidence_attached' CHECK (verified_status IN ('claimed', 'evidence_attached', 'endorsed', 'assessed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_education_records_student ON education_records(student_id);
CREATE INDEX IF NOT EXISTS idx_student_projects_student ON student_projects(student_id);
CREATE INDEX IF NOT EXISTS idx_student_certifications_student ON student_certifications(student_id);
CREATE INDEX IF NOT EXISTS idx_student_achievements_student ON student_achievements(student_id);
CREATE INDEX IF NOT EXISTS idx_skill_evidence_student_skill ON skill_evidence(student_id, skill_id);
