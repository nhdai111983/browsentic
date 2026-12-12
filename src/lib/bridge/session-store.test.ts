import { beforeEach, describe, expect, test, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing';

const { mockNameSession, mockSiteBlocked, mockRemoveFilesFor } = vi.hoisted(() => ({
  mockNameSession: vi.fn(),
  mockSiteBlocked: vi.fn(async () => false),
  mockRemoveFilesFor: vi.fn(async () => undefined),
}));

vi.mock('./socket', () => ({ nameSession: mockNameSession }));
vi.mock('./site-guard', () => ({ siteBlocked: mockSiteBlocked, siteCheck: vi.fn(async () => () => false) }));
vi.mock('./file-store', () => ({ removeFilesFor: mockRemoveFilesFor }));

import {
  MAX_SESSIONS,
  SESSIONS_INDEX_KEY,
  listSessions,
  nameStoredSession,
  putSession,
  renameSession,
  setSessionTaxonomy,
  togglePinSession,
  type StoredSessionMeta,
} from './session-store';

beforeEach(() => {
  fakeBrowser.reset();
  mockNameSession.mockReset();
  mockSiteBlocked.mockReset().mockResolvedValue(false);
  mockRemoveFilesFor.mockReset().mockResolvedValue(undefined);
});

const itemUser = (text: string) => ({ kind: 'user' as const, id: 'u1', text });

describe('session-store limits & pin protection', () => {
  test('raises MAX_SESSIONS to 200', () => {
    expect(MAX_SESSIONS).toBe(200);
  });

  test('evicts only oldest unpinned session when exceeding 200 and preserves all pinned sessions', async () => {
    const seed: StoredSessionMeta[] = Array.from({ length: 200 }, (_, i) => ({
      id: `s-${i}`,
      title: `Session ${i}`,
      host: 'github.com',
      turns: 2,
      pinned: i >= 195, // last 5 (oldest in list) are pinned
      createdAt: 1000 + i,
      updatedAt: 2000 - i,
    }));
    await fakeBrowser.storage.local.set({ [SESSIONS_INDEX_KEY]: seed });

    await putSession(
      { id: 'new-201', turns: 1, host: 'shopee.vn', createdAt: 9000, updatedAt: 9000 },
      [itemUser('check price')],
    );

    const after = await listSessions();
    expect(after).toHaveLength(200);
    for (let i = 195; i < 200; i += 1) {
      expect(after.some((s) => s.id === `s-${i}` && s.pinned)).toBe(true);
    }
    // s-194 was the oldest unpinned session and must be evicted
    expect(after.some((s) => s.id === 's-194')).toBe(false);
    expect(mockRemoveFilesFor).toHaveBeenCalledWith(['s-194']);
  });

  test('never deletes pinned sessions even when 200 existing sessions are all pinned', async () => {
    const allPinned: StoredSessionMeta[] = Array.from({ length: 200 }, (_, i) => ({
      id: `p-${i}`,
      title: `Pinned ${i}`,
      turns: 1,
      pinned: true,
      createdAt: 1000,
      updatedAt: 2000 - i,
    }));
    await fakeBrowser.storage.local.set({ [SESSIONS_INDEX_KEY]: allPinned });

    await putSession(
      { id: 'new-extra', turns: 1, createdAt: 5000, updatedAt: 5000 },
      [itemUser('important note')],
    );

    const after = await listSessions();
    expect(after.filter((s) => s.pinned)).toHaveLength(200);
    expect(after.some((s) => s.id === 'new-extra')).toBe(true);
    expect(mockRemoveFilesFor).not.toHaveBeenCalled();
  });
});

describe('renameSession, togglePinSession, setSessionTaxonomy, and titleLocked guard', () => {
  test('renameSession trims, clamps to 80 chars, locks title, and rejects blank names', async () => {
    await putSession(
      { id: 's1', turns: 1, host: 'github.com', createdAt: 100, updatedAt: 100 },
      [itemUser('check PR')],
    );

    expect(await renameSession('s1', '   ')).toBe(false);
    expect(await renameSession('s1', `  ${'A'.repeat(95)}  `)).toBe(true);

    const [meta] = await listSessions();
    expect(meta.title).toHaveLength(80);
    expect(meta.titleLocked).toBe(true);

    // AI auto-naming must NOT overwrite a manually locked title
    await nameStoredSession('s1');
    expect(mockNameSession).not.toHaveBeenCalled();
    expect((await listSessions())[0].title).toHaveLength(80);
  });

  test('nameStoredSession still names unlocked sessions', async () => {
    mockNameSession.mockResolvedValue({ ok: true, data: { title: 'Review PR #12' } });
    await putSession(
      { id: 's2', turns: 1, host: 'github.com', createdAt: 100, updatedAt: 100 },
      [itemUser('review PR 12')],
    );

    await nameStoredSession('s2');
    expect(mockNameSession).toHaveBeenCalledTimes(1);
    expect((await listSessions())[0].title).toBe('Review PR #12');
  });

  test('togglePinSession and setSessionTaxonomy preserve user locks across putSession updates', async () => {
    await putSession(
      { id: 's3', turns: 1, host: 'github.com', category: 'dev', createdAt: 100, updatedAt: 100 },
      [itemUser('initial')],
    );

    expect(await togglePinSession('s3')).toBe(true);
    await setSessionTaxonomy('s3', { category: 'work', tags: ['  Sprint-12 ', 'sprint-12', 'OPS'] });

    // Subsequent putSession with legacy/auto fields must not clobber user pin, categoryLocked, or tags
    await putSession(
      { id: 's3', turns: 2, host: 'github.com', category: 'dev', createdAt: 100, updatedAt: 200 },
      [itemUser('initial'), itemUser('follow up')],
    );

    const [updated] = await listSessions();
    expect(updated.pinned).toBe(true);
    expect(updated.category).toBe('work');
    expect(updated.categoryLocked).toBe(true);
    expect(updated.tags).toEqual(['sprint-12', 'ops']);
  });

  test('putSession merges existing hosts with new hosts and removeSession cleans up attached files', async () => {
    await putSession(
      { id: 's4', turns: 1, host: 'jira.acme.com', hosts: ['jira.acme.com', 'github.com'], createdAt: 100, updatedAt: 100 },
      [itemUser('start')],
    );
    await putSession(
      { id: 's4', turns: 2, host: 'github.com', hosts: ['github.com'], createdAt: 100, updatedAt: 200 },
      [itemUser('start'), itemUser('next')],
    );

    const [updated] = await listSessions();
    expect(updated.hosts).toEqual(['github.com', 'jira.acme.com']);

    const { removeSession } = await import('./session-store');
    await removeSession('s4');
    expect(mockRemoveFilesFor).toHaveBeenCalledWith(['s4']);
  });
});
