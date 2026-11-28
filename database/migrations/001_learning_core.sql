-- Learning core schema (Teacher Mode, curriculum alignment, secure assessment).
-- Idempotent and additive: no existing table is altered or dropped.
BEGIN;

CREATE TABLE IF NOT EXISTS learning_subjects (
  id text PRIMARY KEY,
  code text NOT NULL UNIQUE,
  name_ar text NOT NULL,
  name_en text NOT NULL,
  grade smallint NOT NULL CHECK (grade BETWEEN 1 AND 3),
  UNIQUE (code, grade)
);
CREATE TABLE IF NOT EXISTS learning_units (
  id text PRIMARY KEY,
  subject_id text NOT NULL REFERENCES learning_subjects(id) ON DELETE CASCADE,
  term smallint CHECK (term IN (1,2)),
  position integer NOT NULL,
  title text NOT NULL,
  UNIQUE (subject_id, term, position)
);
CREATE TABLE IF NOT EXISTS learning_lessons (
  id text PRIMARY KEY,
  unit_id text NOT NULL REFERENCES learning_units(id) ON DELETE CASCADE,
  position integer NOT NULL,
  title text NOT NULL,
  learning_outcome text,
  UNIQUE (unit_id, position)
);
CREATE TABLE IF NOT EXISTS learning_sources (
  id text PRIMARY KEY,
  title text NOT NULL,
  drive_url text,
  edition text,
  UNIQUE (drive_url)
);
CREATE TABLE IF NOT EXISTS learning_questions (
  id text PRIMARY KEY,                     -- stable question id, never reused
  lesson_id text NOT NULL REFERENCES learning_lessons(id) ON DELETE RESTRICT,
  source_id text REFERENCES learning_sources(id),
  source_page text,
  original_number text,
  question_type text NOT NULL CHECK (question_type IN ('mcq','truefalse','fill','matching','scenario','numeric','reading','code','sql','python','visual','case')),
  bloom_level text CHECK (bloom_level IN ('remember','understand','apply','analyze','evaluate','create')),
  difficulty smallint CHECK (difficulty BETWEEN 1 AND 5),
  grading_mode text NOT NULL DEFAULT 'auto' CHECK (grading_mode IN ('auto','teacher_rubric')),
  verification_status text NOT NULL DEFAULT 'NEEDS_REVIEW' CHECK (verification_status IN ('VERIFIED_ITEM','VERIFIED_CONCEPT','SUPPLEMENTARY','NEEDS_REVIEW','EDITION_CONFLICT','OUT_OF_SCOPE','REJECTED')),
  current_version integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_learning_questions_lesson ON learning_questions(lesson_id);
CREATE INDEX IF NOT EXISTS idx_learning_questions_status ON learning_questions(verification_status);

CREATE TABLE IF NOT EXISTS learning_question_versions (
  question_id text NOT NULL REFERENCES learning_questions(id) ON DELETE RESTRICT,
  version integer NOT NULL,
  stem text NOT NULL,
  explanation text,
  bank_release text NOT NULL,
  created_by text REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (question_id, version)
);
CREATE TABLE IF NOT EXISTS learning_question_options (
  question_id text NOT NULL,
  version integer NOT NULL,
  option_key text NOT NULL,
  option_text text NOT NULL,
  position integer NOT NULL,
  PRIMARY KEY (question_id, version, option_key),
  FOREIGN KEY (question_id, version) REFERENCES learning_question_versions(question_id, version) ON DELETE RESTRICT
);
-- Answer keys live in their own table. Never returned by student-facing endpoints.
CREATE TABLE IF NOT EXISTS learning_answer_keys (
  question_id text NOT NULL,
  version integer NOT NULL,
  correct_answer jsonb NOT NULL,
  rubric text,
  PRIMARY KEY (question_id, version),
  FOREIGN KEY (question_id, version) REFERENCES learning_question_versions(question_id, version) ON DELETE RESTRICT
);
CREATE TABLE IF NOT EXISTS learning_question_reviews (
  id bigserial PRIMARY KEY,
  question_id text NOT NULL,
  version integer NOT NULL,
  school_id text NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  reviewer_user_id text NOT NULL REFERENCES users(id),
  action text NOT NULL CHECK (action IN ('APPROVE','REQUEST_REVISION','REJECT','COMMENT','SUBMIT_FOR_APPROVAL','EDIT_DRAFT')),
  comment text,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (question_id, version) REFERENCES learning_question_versions(question_id, version) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS idx_learning_reviews_q ON learning_question_reviews(question_id, version);
CREATE TABLE IF NOT EXISTS learning_teacher_assignments (
  school_id text NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  subject_id text NOT NULL REFERENCES learning_subjects(id) ON DELETE CASCADE,
  granted_by text REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (school_id, user_id, subject_id)
);
CREATE TABLE IF NOT EXISTS learning_assessment_attempts (
  id text PRIMARY KEY,
  school_id text NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  student_id text NOT NULL,
  lesson_id text NOT NULL REFERENCES learning_lessons(id),
  mode text NOT NULL CHECK (mode IN ('practice','exam')),
  bank_release text NOT NULL,
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  score numeric(6,2)                        -- written only by the server
);
CREATE INDEX IF NOT EXISTS idx_learning_attempts_student ON learning_assessment_attempts(school_id, student_id);
CREATE TABLE IF NOT EXISTS learning_assessment_responses (
  attempt_id text NOT NULL REFERENCES learning_assessment_attempts(id) ON DELETE CASCADE,
  question_id text NOT NULL,
  version integer NOT NULL,
  answer jsonb NOT NULL,
  is_correct boolean,                       -- NULL for teacher-graded items
  answered_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (attempt_id, question_id),
  FOREIGN KEY (question_id, version) REFERENCES learning_question_versions(question_id, version)
);
CREATE TABLE IF NOT EXISTS learning_audit_logs (
  id bigserial PRIMARY KEY,
  school_id text REFERENCES schools(id) ON DELETE SET NULL,
  actor_user_id text REFERENCES users(id),
  action text NOT NULL,
  target_type text,
  target_id text,
  detail jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_learning_audit_created ON learning_audit_logs(created_at);

COMMIT;
