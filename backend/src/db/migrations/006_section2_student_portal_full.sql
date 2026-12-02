-- Section 2 Complete 10-Submodule Student Portal Schema Extensions

-- 1. Student Profile extensions (photo, academic summary, granular privacy controls, change history)
ALTER TABLE student_profiles
  ADD COLUMN IF NOT EXISTS avatar_url TEXT,
  ADD COLUMN IF NOT EXISTS institution_name TEXT,
  ADD COLUMN IF NOT EXISTS current_semester INTEGER,
  ADD COLUMN IF NOT EXISTS cgpa NUMERIC(4, 2),
  ADD COLUMN IF NOT EXISTS visibility_settings JSONB NOT NULL DEFAULT '{
    "showEmail": false,
    "showPhone": false,
    "showCgpa": true,
    "showBacklogs": false,
    "showLinkedin": true,
    "showGithub": true,
    "showPortfolio": true,
    "showDocuments": true
  }'::jsonb;

CREATE TABLE IF NOT EXISTS student_profile_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  changed_fields TEXT[] NOT NULL DEFAULT '{}',
  summary TEXT NOT NULL,
  snapshot_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Academic Details extensions (previous education, subjects, backlogs, semester GPA, transcript, verification, course-to-skill)
ALTER TABLE education_records
  ADD COLUMN IF NOT EXISTS education_level TEXT NOT NULL DEFAULT 'bachelors'
    CHECK (education_level IN ('bachelors', 'masters', 'diploma', 'high_school', 'other')),
  ADD COLUMN IF NOT EXISTS relevant_subjects TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS academic_projects TEXT,
  ADD COLUMN IF NOT EXISTS backlogs_count INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS disclose_backlogs BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS semester_records JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS transcript_document_id UUID REFERENCES documents(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS verification_status TEXT NOT NULL DEFAULT 'unverified'
    CHECK (verification_status IN ('unverified', 'pending', 'verified'));

CREATE TABLE IF NOT EXISTS education_skills (
  education_id UUID NOT NULL REFERENCES education_records(id) ON DELETE CASCADE,
  skill_id UUID NOT NULL REFERENCES skills(id) ON DELETE CASCADE,
  PRIMARY KEY (education_id, skill_id)
);

-- Allow academic transcripts in documents + resume version metadata & parsed sections
ALTER TABLE documents DROP CONSTRAINT IF EXISTS documents_document_type_check;
ALTER TABLE documents
  ADD CONSTRAINT documents_document_type_check
  CHECK (document_type IN ('resume', 'certificate', 'project_report', 'internship_report', 'transcript'));

ALTER TABLE documents
  ADD COLUMN IF NOT EXISTS version_label TEXT,
  ADD COLUMN IF NOT EXISTS target_role TEXT,
  ADD COLUMN IF NOT EXISTS is_primary BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS parsed_sections JSONB;

-- 5. Project Portfolio extensions (screenshots, tags, faculty verification, GitHub stars)
ALTER TABLE student_projects
  ADD COLUMN IF NOT EXISTS screenshots TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS custom_tags TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS github_stars INTEGER,
  ADD COLUMN IF NOT EXISTS verification_status TEXT NOT NULL DEFAULT 'self_reported'
    CHECK (verification_status IN ('self_reported', 'pending_verification', 'faculty_verified'));

-- 6. Certifications linked skill reference
ALTER TABLE student_certifications
  ADD COLUMN IF NOT EXISTS linked_skill_id UUID REFERENCES skills(id) ON DELETE SET NULL;

-- 7. Achievements (add 'sports', faculty endorsement, achievement-to-skill mapping)
ALTER TABLE student_achievements DROP CONSTRAINT IF EXISTS student_achievements_category_check;
ALTER TABLE student_achievements
  ADD CONSTRAINT student_achievements_category_check
  CHECK (category IN ('competition', 'hackathon', 'publication', 'award', 'sports', 'leadership', 'workshop', 'volunteering'));

ALTER TABLE student_achievements
  ADD COLUMN IF NOT EXISTS endorsement_status TEXT NOT NULL DEFAULT 'self_reported'
    CHECK (endorsement_status IN ('self_reported', 'pending_endorsement', 'faculty_endorsed')),
  ADD COLUMN IF NOT EXISTS linked_skill_id UUID REFERENCES skills(id) ON DELETE SET NULL;

-- 8. Career Preferences extensions (target skills to learn, saved comparison occupations)
ALTER TABLE career_preferences
  ADD COLUMN IF NOT EXISTS target_skills TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS target_occupation_ids UUID[] NOT NULL DEFAULT '{}';

-- 9. Skill Verification & Assessments
ALTER TABLE skill_evidence DROP CONSTRAINT IF EXISTS skill_evidence_evidence_type_check;
ALTER TABLE skill_evidence
  ADD CONSTRAINT skill_evidence_evidence_type_check
  CHECK (evidence_type IN ('project', 'certificate', 'assessment', 'endorsement', 'achievement'));

ALTER TABLE skill_evidence DROP CONSTRAINT IF EXISTS skill_evidence_verified_status_check;
ALTER TABLE skill_evidence
  ADD CONSTRAINT skill_evidence_verified_status_check
  CHECK (verified_status IN ('claimed', 'evidence_attached', 'pending_endorsement', 'endorsed', 'assessed'));

CREATE TABLE IF NOT EXISTS skill_assessments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  skill_id UUID NOT NULL REFERENCES skills(id) ON DELETE CASCADE,
  assessment_title TEXT NOT NULL,
  score INTEGER NOT NULL CHECK (score >= 0 AND score <= 100),
  max_score INTEGER NOT NULL DEFAULT 100,
  passed BOOLEAN NOT NULL DEFAULT FALSE,
  evaluator_type TEXT NOT NULL DEFAULT 'auto_quiz' CHECK (evaluator_type IN ('auto_quiz', 'faculty', 'external')),
  evaluator_name TEXT,
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_student_profile_history_student ON student_profile_history(student_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_skill_assessments_student ON skill_assessments(student_id, skill_id);
