-- Anonymous practice attempts: no student identity, practice mode only, never certifiable.
BEGIN;
ALTER TABLE learning_assessment_attempts ALTER COLUMN school_id DROP NOT NULL;
ALTER TABLE learning_assessment_attempts ALTER COLUMN student_id DROP NOT NULL;
ALTER TABLE learning_assessment_attempts ADD COLUMN IF NOT EXISTS anonymous boolean NOT NULL DEFAULT false;
ALTER TABLE learning_assessment_attempts DROP CONSTRAINT IF EXISTS learning_attempts_anonymous_practice_only;
ALTER TABLE learning_assessment_attempts ADD CONSTRAINT learning_attempts_anonymous_practice_only
  CHECK ((anonymous AND mode='practice' AND student_id IS NULL) OR (NOT anonymous AND school_id IS NOT NULL AND student_id IS NOT NULL));
COMMIT;
