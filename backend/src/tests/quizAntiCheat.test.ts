import { describe, expect, it } from 'vitest';
import {
  buildProctoredQuizAttempt,
  QUIZ_QUESTIONS_PER_ATTEMPT,
} from '../services/skillQuizBank.js';

describe('Proctored skill quiz bank', () => {
  it('draws 6 unique domain-relevant questions with shuffled options', () => {
    const attemptA = buildProctoredQuizAttempt({
      name: 'C++',
      category: 'technical',
      skill_group: 'Programming Languages',
    });
    expect(attemptA).toHaveLength(QUIZ_QUESTIONS_PER_ATTEMPT);

    const ids = new Set(attemptA.map((q) => q.id));
    expect(ids.size).toBe(QUIZ_QUESTIONS_PER_ATTEMPT);

    for (const q of attemptA) {
      expect(q.options).toHaveLength(4);
      expect(q.correctIndex).toBeGreaterThanOrEqual(0);
      expect(q.correctIndex).toBeLessThan(4);
      expect(q.explanation.length).toBeGreaterThan(10);
    }
  });

  it('builds 6 questions for non-CS and soft skills too', () => {
    const soft = buildProctoredQuizAttempt({
      name: 'Leadership & Mentoring',
      category: 'soft',
      skill_group: 'Soft & Professional Skills',
    });
    expect(soft).toHaveLength(QUIZ_QUESTIONS_PER_ATTEMPT);

    const biz = buildProctoredQuizAttempt({
      name: 'Financial Modeling & Excel',
      category: 'domain',
      skill_group: 'Business & Management',
    });
    expect(biz).toHaveLength(QUIZ_QUESTIONS_PER_ATTEMPT);
  });
});
