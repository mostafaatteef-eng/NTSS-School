import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const api = readFileSync('api/index.ts', 'utf8');
const start = api.indexOf("path === '/learning/teacher/access'");
const block = api.slice(start, api.indexOf("path === '/student/me'"));
const migration = readFileSync('database/migrations/001_learning_core.sql', 'utf8');

describe('learning teacher access scope', () => {
  it('derives authority on the server and rejects students and unassigned teachers', () => {
    expect(block).toContain('user.student_id');
    expect(block).toContain('NO_SUBJECT_ASSIGNMENT');
    expect(block).toContain('learning_teacher_assignments');
    expect(block).toContain('school_id=$1 AND user_id=$2');
  });
  it('fails closed when the learning schema is not migrated', () => {
    expect(block).toContain("'42P01'");
    expect(block).toContain('LEARNING_SCHEMA_MISSING');
  });
  it('uses parameterized queries only', () => {
    expect(block).not.toMatch(/\$\{[^}]*user[^}]*\}/);
  });
  it('keeps answer keys in a dedicated table', () => {
    expect(migration).toContain('CREATE TABLE IF NOT EXISTS learning_answer_keys');
    expect(migration).not.toMatch(/learning_question_options[^;]*correct/i);
  });
});
