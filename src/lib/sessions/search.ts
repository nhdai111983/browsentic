import type { StoredSessionMeta } from '@/lib/bridge/session-store';
import { foldForHighlight, foldVietnamese, normalizeHost, rootDomainOf } from './normalize';
import { deriveSiteName, expandAliases } from './site-name';
import type { SessionCategory } from './taxonomy';

export interface SessionFilterOptions {
  query?: string;
  thisSiteOnly?: boolean;
  tabUrl?: string;
  website?: string;
  category?: SessionCategory;
  tag?: string;
  pinnedOnly?: boolean;
}

export interface WebsiteFacet {
  host: string;
  siteName: string;
  sampleUrl?: string;
  count: number;
}

export interface CategoryFacet {
  category: SessionCategory;
  count: number;
}

export interface WebsiteSessionGroup {
  host: string;
  siteName: string;
  sampleUrl?: string;
  sessions: StoredSessionMeta[];
}

export interface HighlightSegment {
  text: string;
  match: boolean;
}

/** Returns all normalized hosts associated with a stored session (deduplicated). */
export function hostsOfSession(session: StoredSessionMeta): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of [session.host, ...(session.hosts ?? []), session.url]) {
    const h = normalizeHost(raw);
    if (h && !seen.has(h)) {
      seen.add(h);
      out.push(h);
    }
  }
  return out;
}

export function sessionMatchesHost(session: StoredSessionMeta, targetHostOrUrl: string | undefined): boolean {
  const targetRoot = rootDomainOf(targetHostOrUrl);
  const targetNorm = normalizeHost(targetHostOrUrl);
  if (!targetRoot && !targetNorm) return false;

  return hostsOfSession(session).some((h) => {
    if (targetNorm && h === targetNorm) return true;
    const hRoot = rootDomainOf(h);
    return Boolean(targetRoot && hRoot && hRoot === targetRoot);
  });
}

function scoreSession(session: StoredSessionMeta, queryTerms: readonly string[]): number {
  if (!queryTerms.length) return 1;

  const title = foldVietnamese(session.title ?? '');
  const siteName = foldVietnamese(session.siteName ?? deriveSiteName(session.host) ?? '');
  const hosts = hostsOfSession(session).join(' ');
  const taxonomy = foldVietnamese([session.category ?? '', ...(session.tags ?? [])].join(' '));
  const preview = foldVietnamese(session.preview ?? '');

  let best = 0;
  for (const term of queryTerms) {
    if (!term) continue;
    if (title.startsWith(term)) {
      best = Math.max(best, 120);
    } else if (title.split(' ').some((word) => word.startsWith(term))) {
      best = Math.max(best, 100);
    } else if (title.includes(term)) {
      best = Math.max(best, 80);
    } else if (siteName.includes(term) || hosts.includes(term)) {
      best = Math.max(best, 60);
    } else if (taxonomy.includes(term)) {
      best = Math.max(best, 40);
    } else if (preview.includes(term)) {
      best = Math.max(best, 20);
    }
  }
  return best;
}

/** Filters and ranks sessions by filters + query relevance + pinned status + recency. */
export function filterAndRankSessions(
  sessions: readonly StoredSessionMeta[],
  opts: SessionFilterOptions = {},
): StoredSessionMeta[] {
  const queryTerms = opts.query ? expandAliases(opts.query) : [];
  const hasQuery = queryTerms.length > 0;
  const activeTabRoot = opts.thisSiteOnly ? rootDomainOf(opts.tabUrl) : undefined;
  const targetTag = opts.tag ? foldVietnamese(opts.tag.replace(/^#+/, '')) : undefined;

  if (opts.thisSiteOnly && !activeTabRoot) return [];

  const scored: Array<{ session: StoredSessionMeta; score: number }> = [];

  for (const session of sessions) {
    if (opts.pinnedOnly && !session.pinned) continue;
    if (opts.thisSiteOnly && !sessionMatchesHost(session, opts.tabUrl)) continue;
    if (opts.website && !sessionMatchesHost(session, opts.website)) continue;
    if (opts.category && (session.category ?? 'general') !== opts.category) continue;
    if (targetTag && !(session.tags ?? []).some((t) => foldVietnamese(t) === targetTag)) continue;

    const score = scoreSession(session, queryTerms);
    if (hasQuery && score === 0) continue;
    scored.push({ session, score });
  }

  scored.sort((a, b) => {
    if (hasQuery) {
      if (b.score !== a.score) return b.score - a.score;
      const pinDiff = Number(Boolean(b.session.pinned)) - Number(Boolean(a.session.pinned));
      if (pinDiff !== 0) return pinDiff;
    } else {
      const pinDiff = Number(Boolean(b.session.pinned)) - Number(Boolean(a.session.pinned));
      if (pinDiff !== 0) return pinDiff;
    }
    return b.session.updatedAt - a.session.updatedAt;
  });

  return scored.map((entry) => entry.session);
}

/** Extracts sorted website facets with counts and sample URL for favicon lookup. */
export function extractWebsiteFacets(sessions: readonly StoredSessionMeta[]): WebsiteFacet[] {
  const map = new Map<string, WebsiteFacet>();
  for (const session of sessions) {
    const primary = rootDomainOf(session.host) ?? rootDomainOf(session.url) ?? rootDomainOf(session.hosts?.[0]);
    if (!primary) continue;
    const existing = map.get(primary);
    if (existing) {
      existing.count += 1;
      if (!existing.sampleUrl && session.url) existing.sampleUrl = session.url;
    } else {
      map.set(primary, {
        host: primary,
        siteName: session.siteName ?? deriveSiteName(primary) ?? primary,
        sampleUrl: session.url ?? `https://${primary}/`,
        count: 1,
      });
    }
  }
  return [...map.values()].sort((a, b) => b.count - a.count || a.siteName.localeCompare(b.siteName));
}

/** Extracts category counts across sessions (falls back to `'general'` for legacy entries). */
export function extractCategoryFacets(sessions: readonly StoredSessionMeta[]): CategoryFacet[] {
  const counts = new Map<SessionCategory, number>();
  for (const session of sessions) {
    const cat = session.category ?? 'general';
    counts.set(cat, (counts.get(cat) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([category, count]) => ({ category, count }))
    .sort((a, b) => b.count - a.count);
}

/** Groups sessions by their primary root website, preserving session order within each group. */
export function groupSessionsByWebsite(sessions: readonly StoredSessionMeta[]): WebsiteSessionGroup[] {
  const map = new Map<string, WebsiteSessionGroup>();
  for (const session of sessions) {
    const primary = rootDomainOf(session.host) ?? rootDomainOf(session.url) ?? rootDomainOf(session.hosts?.[0]) ?? 'other';
    const existing = map.get(primary);
    if (existing) {
      existing.sessions.push(session);
      if (!existing.sampleUrl && session.url) existing.sampleUrl = session.url;
    } else {
      map.set(primary, {
        host: primary,
        siteName: primary === 'other' ? 'Other' : (session.siteName ?? deriveSiteName(primary) ?? primary),
        sampleUrl: primary === 'other' ? undefined : (session.url ?? `https://${primary}/`),
        sessions: [session],
      });
    }
  }
  return [...map.values()].sort((a, b) => b.sessions.length - a.sessions.length);
}

/** Splits `text` into highlighted segments using diacritic-insensitive matching while preserving original text. */
export function splitHighlight(text: string, query: string | undefined): HighlightSegment[] {
  const needle = foldVietnamese(query ?? '');
  if (!needle || !text) return [{ text, match: false }];

  const { folded, starts, ends } = foldForHighlight(text);
  const ranges: Array<[number, number]> = [];
  let from = 0;
  while (from <= folded.length - needle.length) {
    const idx = folded.indexOf(needle, from);
    if (idx === -1) break;
    const origStart = starts[idx];
    const origEnd = ends[idx + needle.length - 1];
    if (origStart !== undefined && origEnd !== undefined && origEnd > origStart) {
      ranges.push([origStart, origEnd]);
    }
    from = idx + needle.length;
  }

  if (!ranges.length) return [{ text, match: false }];

  const segments: HighlightSegment[] = [];
  let cursor = 0;
  for (const [start, end] of ranges) {
    if (start > cursor) segments.push({ text: text.slice(cursor, start), match: false });
    segments.push({ text: text.slice(start, end), match: true });
    cursor = end;
  }
  if (cursor < text.length) segments.push({ text: text.slice(cursor), match: false });
  return segments;
}
