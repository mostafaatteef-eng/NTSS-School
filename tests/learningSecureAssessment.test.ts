import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const api = readFileSync('api/index.ts', 'utf8');
const start = api.indexOf('Secure assessment: the server owns');
const block = api.slice(start, api.indexOf("path === '/student/me'"));

describe('server-side assessment endpoints', () => {
  it('serves questions without the answer key table or fields', () => {
    const serve = block.slice(block.indexOf('const picked'), block.indexOf('const attemptId'));
    expect(serve).not.toContain('learning_answer_keys');
    expect(serve).not.toMatch(/correct_answer|explanation/);
  });
  it('requires an own-record Student session for every endpoint', () => {
    expect((block.match(/!isLearningStudent/g) || []).length).toBe(3);
    expect(block).toContain("user.access_scope === 'SELF'");
  });
  it('scopes attempts to school and student (no IDOR)', () => {
    expect(block).toContain('school_id=$2 AND student_id=$3');
    expect(block).toContain('a.school_id=$2 AND a.student_id=$3');
  });
  it('never trusts a client score and hides results in exam mode', () => {
    expect(block).not.toMatch(/body\??\.score/);
    expect(block).toContain("mode === 'practice'");
    expect(block).toContain('recorded:true');
  });
  it('only serves reviewed-in-scope auto-graded questions and blocks duplicate answers', () => {
    expect(block).toContain("grading_mode='auto'");
    expect(block).toContain("'VERIFIED_ITEM','VERIFIED_CONCEPT','SUPPLEMENTARY'");
    expect(block).toContain('ALREADY_ANSWERED');
  });
  it('uses parameterized SQL only', () => {
    expect(block).not.toMatch(/pool\.query\(`[^`]*\$\{/);
  });
});
