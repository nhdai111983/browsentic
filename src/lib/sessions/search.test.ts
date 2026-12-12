import { describe, expect, test } from 'vitest';
import type { StoredSessionMeta } from '@/lib/bridge/session-store';
import {
  extractCategoryFacets,
  extractWebsiteFacets,
  filterAndRankSessions,
  groupSessionsByWebsite,
  splitHighlight,
} from './search';

const base = (over: Partial<StoredSessionMeta> & { id: string }): StoredSessionMeta => ({
  turns: 4,
  createdAt: 1_000,
  updatedAt: 2_000,
  ...over,
});

describe('filterAndRankSessions', () => {
  const sessions: StoredSessionMeta[] = [
    base({
      id: 'legacy-1',
      title: 'Check open pull requests — github.com',
      host: 'github.com',
      url: 'https://github.com/org/repo',
      updatedAt: 5_000,
    }),
    base({
      id: 's-2',
      title: 'Báo cáo đơn hàng tháng 12',
      host: 'mail.google.com',
      hosts: ['mail.google.com', 'shopee.vn'],
      siteName: 'Gmail',
      category: 'work',
      tags: ['monthly', 'ops'],
      pinned: true,
      updatedAt: 3_000,
    }),
    base({
      id: 's-3',
      title: 'Tương tác fanpage cuối tuần',
      host: 'www.facebook.com',
      siteName: 'Facebook',
      category: 'social',
      tags: ['marketing'],
      updatedAt: 4_000,
    }),
    base({
      id: 's-4',
      title: 'Review release notes v0.9.2',
      host: 'github.com',
      hosts: ['jira.acme.com', 'github.com'],
      siteName: 'Jira',
      category: 'dev',
      preview: 'compare changes across repo',
      updatedAt: 6_000,
    }),
  ];

  test('keeps legacy sessions working cleanly with no new fields', () => {
    const res = filterAndRankSessions(sessions, {});
    expect(res.map((s) => s.id)).toEqual(['s-2', 's-4', 'legacy-1', 's-3']);
  });

  test('matches Vietnamese without diacritics, alias shortcuts, and multi-tab hosts[]', () => {
    expect(filterAndRankSessions(sessions, { query: 'bao cao' }).map((s) => s.id)).toEqual(['s-2']);
    expect(filterAndRankSessions(sessions, { query: 'fb' }).map((s) => s.id)).toEqual(['s-3']);
    expect(filterAndRankSessions(sessions, { query: 'gh' }).map((s) => s.id)).toEqual(['legacy-1', 's-4']);
    expect(filterAndRankSessions(sessions, { query: 'monthly' }).map((s) => s.id)).toEqual(['s-2']);
    expect(filterAndRankSessions(sessions, { query: 'compare changes' }).map((s) => s.id)).toEqual(['s-4']);
  });

  test('ranks title start match higher than title substring, host, or preview', () => {
    const ranked = filterAndRankSessions(
      [
        base({ id: 'preview', title: 'Other', preview: 'review PR', updatedAt: 9_000 }),
        base({ id: 'sub', title: 'Do a review now', updatedAt: 9_000 }),
        base({ id: 'start', title: 'Review PR #42', updatedAt: 1_000 }),
      ],
      { query: 'review' },
    );
    expect(ranked.map((s) => s.id)).toEqual(['start', 'sub', 'preview']);
  });

  test('filters by This site ignoring www. and handles chrome:// safely', () => {
    const githubOnly = filterAndRankSessions(sessions, {
      thisSiteOnly: true,
      tabUrl: 'https://www.github.com/nhdai111983/browsentic',
    });
    expect(githubOnly.map((s) => s.id)).toEqual(['s-4', 'legacy-1']);

    const internalTab = filterAndRankSessions(sessions, {
      thisSiteOnly: true,
      tabUrl: 'chrome://extensions',
    });
    expect(internalTab).toEqual([]);
  });

  test('filters by website, category, tag, and pinned', () => {
    expect(filterAndRankSessions(sessions, { website: 'shopee.vn' }).map((s) => s.id)).toEqual(['s-2']);
    expect(filterAndRankSessions(sessions, { category: 'dev' }).map((s) => s.id)).toEqual(['s-4']);
    expect(filterAndRankSessions(sessions, { tag: 'ops' }).map((s) => s.id)).toEqual(['s-2']);
    expect(filterAndRankSessions(sessions, { pinnedOnly: true }).map((s) => s.id)).toEqual(['s-2']);
  });

  test('filters and ranks 200 sessions well under 15ms', () => {
    const many = Array.from({ length: 200 }, (_, i) =>
      base({
        id: `m-${i}`,
        title: `Báo cáo công việc số ${i}`,
        host: i % 2 === 0 ? 'github.com' : 'shopee.vn',
        category: i % 2 === 0 ? 'dev' : 'shopping',
        tags: ['sprint-12'],
        updatedAt: 1_000 + i,
      }),
    );
    const t0 = performance.now();
    const out = filterAndRankSessions(many, { query: 'bao cao', category: 'dev' });
    const elapsed = performance.now() - t0;
    expect(out).toHaveLength(100);
    expect(elapsed).toBeLessThan(15);
  });
});

describe('facets, grouping, and highlight', () => {
  test('extracts website & category facets and groups by root host', () => {
    const list: StoredSessionMeta[] = [
      base({ id: '1', title: 'A', host: 'www.github.com', siteName: 'GitHub', category: 'dev', updatedAt: 10 }),
      base({ id: '2', title: 'B', host: 'github.com', siteName: 'GitHub', category: 'dev', updatedAt: 20 }),
      base({ id: '3', title: 'C', host: 'shopee.vn', siteName: 'Shopee', category: 'shopping', updatedAt: 15 }),
    ];
    expect(extractWebsiteFacets(list).map((f) => [f.host, f.count])).toEqual([
      ['github.com', 2],
      ['shopee.vn', 1],
    ]);
    expect(extractCategoryFacets(list)).toEqual([
      { category: 'dev', count: 2 },
      { category: 'shopping', count: 1 },
    ]);
    const groups = groupSessionsByWebsite(list);
    expect(groups.map((g) => [g.host, g.sessions.length])).toEqual([
      ['github.com', 2],
      ['shopee.vn', 1],
    ]);
  });

  test('splitHighlight highlights original diacritic substring when matched via NFD query', () => {
    expect(splitHighlight('Báo cáo đơn hàng Đắk Lắk', 'bao cao')).toEqual([
      { text: 'Báo cáo', match: true },
      { text: ' đơn hàng Đắk Lắk', match: false },
    ]);
    expect(splitHighlight('Đổi mật khẩu', 'doi')).toEqual([
      { text: 'Đổi', match: true },
      { text: ' mật khẩu', match: false },
    ]);
  });
});
