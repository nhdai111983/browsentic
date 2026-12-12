import { browser } from 'wxt/browser';
import type { TokenUsage } from '@/lib/actions/protocol';
import type { AgentKind } from '@/lib/agents/catalog';
import { collectSessionHosts, isSessionCategory, normalizeTags, type SessionCategory } from '@/lib/sessions';
import { removeFilesFor } from './file-store';
import type { RunItem } from './run-items';
import { siteBlocked, siteCheck } from './site-guard';
import { nameSession } from './socket';

export const SESSIONS_INDEX_KEY = 'browsentic:sessions';

const transcriptKey = (id: string) => `browsentic:session:${id}`;

export const MAX_SESSIONS = 200;

const MAX_ITEMS = 500;

export const MAX_SESSION_TITLE_CHARS = 80;

export const TITLE_TURNS = [1, 5, 15] as const;

export interface StoredSessionMeta {
  id: string;
  title?: string;
  host?: string;
  url?: string;
  hosts?: string[];
  siteName?: string;
  category?: SessionCategory;
  tags?: string[];
  pinned?: boolean;
  titleLocked?: boolean;
  categoryLocked?: boolean;
  preview?: string;
  /** The agent CLI that owns `agentSessionId` — another agent cannot resume it. */
  agent?: AgentKind;
  agentSessionId?: string;
  /** The agent's own token counts, as of its most recent report. */
  usage?: TokenUsage;
  turns: number;
  titledAtTurn?: number;
  namingAt?: number;
  createdAt: number;
  updatedAt: number;
}

export const NAMING_STALE_MS = 60_000;

export const isNaming = (session: StoredSessionMeta): boolean =>
  session.namingAt !== undefined && Date.now() - session.namingAt < NAMING_STALE_MS;

export interface StoredSessionTranscript {
  id: string;
  items: RunItem[];
}

export async function listSessions(): Promise<StoredSessionMeta[]> {
  const stored = await browser.storage.local.get(SESSIONS_INDEX_KEY);
  const list = stored[SESSIONS_INDEX_KEY];
  return Array.isArray(list) ? (list as StoredSessionMeta[]) : [];
}

async function writeIndex(list: StoredSessionMeta[]): Promise<void> {
  await browser.storage.local.set({ [SESSIONS_INDEX_KEY]: list });
}

export type SessionFields = Omit<
  StoredSessionMeta,
  'title' | 'titledAtTurn' | 'namingAt' | 'titleLocked' | 'categoryLocked' | 'pinned' | 'tags'
>;

let indexQueue: Promise<unknown> = Promise.resolve();

function locked<T>(task: () => Promise<T>): Promise<T> {
  const run = indexQueue.then(task, task);
  indexQueue = run.catch(() => undefined);
  return run;
}

export async function putSession(fields: SessionFields, items: RunItem[]): Promise<void> {
  if (!items.length) return;
  const transcript: StoredSessionTranscript = { id: fields.id, items: items.slice(-MAX_ITEMS).map(withoutPreview) };
  await browser.storage.local.set({ [transcriptKey(fields.id)]: transcript });

  const isBlocked = await siteCheck().catch(() => undefined);
  await locked(async () => {
    const list = await listSessions();
    const existing = list.find((s) => s.id === fields.id);
    const mergedHosts = collectSessionHosts(
      [...(fields.hosts ?? []), ...(existing?.hosts ?? [])],
      isBlocked ? (url) => isBlocked(url) : undefined,
    );
    const merged: StoredSessionMeta = {
      ...existing,
      ...fields,
      ...(mergedHosts.length ? { hosts: mergedHosts } : {}),
      ...(existing?.categoryLocked ? { category: existing.category, categoryLocked: true } : {}),
    };

    const ordered = [merged, ...list.filter((s) => s.id !== fields.id)];
    const dropIds = new Set<string>();
    let remaining = ordered.length;
    for (let i = ordered.length - 1; i >= 1 && remaining > MAX_SESSIONS; i -= 1) {
      if (ordered[i].pinned) continue;
      dropIds.add(ordered[i].id);
      remaining -= 1;
    }

    if (dropIds.size) {
      const dropped = [...dropIds];
      await browser.storage.local.remove(dropped.map((id) => transcriptKey(id)));
      await removeFilesFor(dropped);
    }
    await writeIndex(ordered.filter((s) => !dropIds.has(s.id)));
  });
}

export function withoutPreview(item: RunItem): RunItem {
  if (item.kind !== 'tool' || !item.preview) return item;
  const { preview: _preview, ...rest } = item;
  return rest;
}

export async function readTranscript(id: string): Promise<StoredSessionTranscript | null> {
  const key = transcriptKey(id);
  const stored = await browser.storage.local.get(key);
  const transcript = stored[key] as StoredSessionTranscript | undefined;
  return transcript && Array.isArray(transcript.items) ? transcript : null;
}

export function updateSessionMeta(id: string, patch: Partial<StoredSessionMeta>): Promise<void> {
  return locked(async () => {
    const list = await listSessions();
    if (!list.some((s) => s.id === id)) return;
    await writeIndex(list.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  });
}

export function removeSession(id: string): Promise<void> {
  return locked(async () => {
    await browser.storage.local.remove(transcriptKey(id));
    await removeFilesFor([id]);
    const list = await listSessions();
    await writeIndex(list.filter((s) => s.id !== id));
  });
}

export function renameSession(id: string, title: string): Promise<boolean> {
  const cleaned = title.replace(/\s+/g, ' ').trim().slice(0, MAX_SESSION_TITLE_CHARS).trim();
  if (!cleaned) return Promise.resolve(false);
  return locked(async () => {
    const list = await listSessions();
    if (!list.some((s) => s.id === id)) return false;
    await writeIndex(
      list.map((s) => (s.id === id ? { ...s, title: cleaned, titleLocked: true, namingAt: undefined } : s)),
    );
    return true;
  });
}

export function togglePinSession(id: string): Promise<boolean> {
  return locked(async () => {
    const list = await listSessions();
    const target = list.find((s) => s.id === id);
    if (!target) return false;
    const next = !target.pinned;
    await writeIndex(list.map((s) => (s.id === id ? { ...s, pinned: next } : s)));
    return next;
  });
}

export function setSessionTaxonomy(
  id: string,
  patch: { category?: SessionCategory; tags?: string[] },
): Promise<void> {
  return locked(async () => {
    const list = await listSessions();
    if (!list.some((s) => s.id === id)) return;
    await writeIndex(
      list.map((s) => {
        if (s.id !== id) return s;
        const next: StoredSessionMeta = { ...s };
        if ('category' in patch) {
          next.category = isSessionCategory(patch.category) ? patch.category : 'general';
          next.categoryLocked = true;
        }
        if ('tags' in patch) {
          next.tags = normalizeTags(patch.tags);
        }
        return next;
      }),
    );
  });
}

const MAX_TITLE_CHARS = 60;

const MAX_TITLE_MESSAGES = 12;

export async function nameStoredSession(sessionId: string): Promise<void> {
  const meta = (await listSessions()).find((s) => s.id === sessionId);
  if (!meta || meta.titleLocked) return;
  const transcript = await readTranscript(sessionId);
  const messages = (transcript?.items ?? [])
    .filter((item): item is Extract<RunItem, { kind: 'user' }> => item.kind === 'user')
    .map((item) => item.text)
    .slice(-MAX_TITLE_MESSAGES);
  if (!messages.length) return;

  const turns = meta.turns;
  await updateSessionMeta(sessionId, { namingAt: Date.now() });
  const result = await nameSession({ host: (await siteBlocked(meta.url)) ? undefined : meta.host, messages });
  const latest = (await listSessions()).find((s) => s.id === sessionId);
  if (latest?.titleLocked) {
    await updateSessionMeta(sessionId, { namingAt: undefined });
    return;
  }
  if (result.ok && result.data.title.trim()) {
    await updateSessionMeta(sessionId, {
      title: result.data.title.replace(/\s+/g, ' ').trim().slice(0, MAX_TITLE_CHARS),
      titledAtTurn: turns,
      namingAt: undefined,
    });
    return;
  }
  await updateSessionMeta(sessionId, { titledAtTurn: turns, namingAt: undefined });
}

export function titleDueAt(turns: number, titledAtTurn = 0): number | null {
  const crossed = TITLE_TURNS.filter((threshold) => turns >= threshold);
  const latest = crossed.at(-1);
  return latest !== undefined && latest > titledAtTurn ? latest : null;
}
