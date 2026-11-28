import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const api = readFileSync('api/index.ts', 'utf8');
const block = api.slice(api.indexOf('Anonymous practice (no login)'), api.indexOf('const user = await authenticate(request);\n      if (!user) return respond({ status: \'error\', code: \'UNAUTHORIZED\''));
const mig = readFileSync('database/migrations/002_learning_anonymous_practice.sql', 'utf8');

describe('anonymous practice', () => {
  it('runs before auth but is practice-only and never certifiable', () => {
    expect(block).toContain("'practice',$3,true");
    expect(block).toContain('certifiable:false');
    expect(block).not.toContain("mode='exam'");
    expect(mig).toContain("anonymous AND mode='practice' AND student_id IS NULL");
  });
  it('signs attempt tokens with an environment secret and verifies in constant time', () => {
    expect(block).toContain('process.env.LEARNING_ATTEMPT_SECRET');
    expect(block).toContain('createHmac(\'sha256\'');
    expect(block).toContain('timingSafeEqual');
    expect(block).toContain('exp < Date.now()');
    expect(block).toContain('PRACTICE_UNAVAILABLE');
    expect(api).not.toMatch(/LEARNING_ATTEMPT_SECRET\s*=\s*['"]/);
  });
  it('rate limits per client and keeps keys out of served questions', () => {
    expect(block).toContain('RATE_LIMITED');
    const serve = block.slice(block.indexOf('const picked'), block.indexOf('const attemptId'));
    expect(serve).not.toMatch(/learning_answer_keys|correct_answer|explanation/);
  });
  it('binds answers to the attempt lesson and rejects repeats', () => {
    expect(block).toContain('q.lesson_id=$2');
    expect(block).toContain('ALREADY_ANSWERED');
  });
  it('uses parameterized SQL only', () => {
    expect(block).not.toMatch(/pool\.query\(`[^`]*\$\{/);
  });
});
