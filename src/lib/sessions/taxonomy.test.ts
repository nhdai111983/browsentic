import { describe, expect, test } from 'vitest';
import {
  MAX_TAGS_PER_SESSION,
  MAX_TAG_LENGTH,
  SESSION_CATEGORIES,
  classifySessionRule,
  isSessionCategory,
  normalizeTags,
} from './taxonomy';

describe('SESSION_CATEGORIES & isSessionCategory', () => {
  test('defines the 8 standard categories and validates them', () => {
    expect(SESSION_CATEGORIES.map((c) => c.id)).toEqual([
      'work',
      'dev',
      'research',
      'shopping',
      'finance',
      'social',
      'automation',
      'general',
    ]);
    expect(isSessionCategory('dev')).toBe(true);
    expect(isSessionCategory('unknown')).toBe(false);
    // Light-theme safety: no unguarded pastel *-300 text classes without dark: prefix
    for (const cat of SESSION_CATEGORIES) {
      const barePastels = cat.badgeClass.split(/\s+/).filter((cls) => /^text-[a-z]+-300$/.test(cls));
      expect(barePastels).toEqual([]);
    }
  });
});

describe('classifySessionRule', () => {
  test('classifies known domains and keywords deterministically in <1ms', () => {
    expect(classifySessionRule({ hosts: ['github.com'] })).toBe('dev');
    expect(classifySessionRule({ hosts: ['localhost:5173'] })).toBe('dev');
    expect(classifySessionRule({ hosts: ['shopee.vn'] })).toBe('shopping');
    expect(classifySessionRule({ hosts: ['mail.google.com'] })).toBe('work');
    expect(classifySessionRule({ hosts: ['stripe.com'] })).toBe('finance');
    expect(classifySessionRule({ hosts: ['facebook.com'] })).toBe('social');
    expect(classifySessionRule({ hosts: ['arxiv.org'] })).toBe('research');
    expect(classifySessionRule({ title: 'Schedule daily recording replay' })).toBe('automation');
    expect(classifySessionRule({ hosts: ['random-unknown-site.xyz'] })).toBe('general');
  });
});

describe('normalizeTags', () => {
  test('lowercases, trims, strips control chars, deduplicates, and enforces max 5 tags & 24 chars', () => {
    const result = normalizeTags([
      '  Dev  ',
      'dev',
      '#Sprint-12\u0007',
      'a'.repeat(30),
      '   ',
      'tag3',
      'tag4',
      'tag5',
      'tag6',
    ]);
    expect(result).toHaveLength(MAX_TAGS_PER_SESSION);
    expect(result[0]).toBe('dev');
    expect(result[1]).toBe('sprint-12');
    expect(result[2].length).toBe(MAX_TAG_LENGTH);
    expect(result).not.toContain('tag6');
  });
});
