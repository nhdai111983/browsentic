import { CLOSE, OPEN, findSecrets, handlesIn } from '@/lib/secrets';
import { foldVietnamese, normalizeHost, rootDomainOf } from './normalize';

export const MAX_SESSION_HOSTS = 10;
export const MAX_SITE_NAME_CHARS = 40;
export const MAX_PREVIEW_CHARS = 240;

const KNOWN_SITES: Readonly<Record<string, string>> = {
  'github.com': 'GitHub',
  'gitlab.com': 'GitLab',
  'mail.google.com': 'Gmail',
  'docs.google.com': 'Google Docs',
  'sheets.google.com': 'Google Sheets',
  'drive.google.com': 'Google Drive',
  'calendar.google.com': 'Google Calendar',
  'google.com': 'Google',
  'shopee.vn': 'Shopee',
  'lazada.vn': 'Lazada',
  'tiki.vn': 'Tiki',
  'amazon.com': 'Amazon',
  'facebook.com': 'Facebook',
  'youtube.com': 'YouTube',
  'x.com': 'X',
  'twitter.com': 'X',
  'linkedin.com': 'LinkedIn',
  'tiktok.com': 'TikTok',
  'threads.net': 'Threads',
  'notion.so': 'Notion',
  'slack.com': 'Slack',
  'atlassian.net': 'Atlassian',
  'stripe.com': 'Stripe',
  'vercel.com': 'Vercel',
  'supabase.com': 'Supabase',
  'arxiv.org': 'arXiv',
};

const QUERY_ALIASES: Readonly<Record<string, readonly string[]>> = {
  fb: ['facebook.com', 'facebook'],
  gg: ['google.com', 'google'],
  gmail: ['mail.google.com', 'gmail'],
  gh: ['github.com', 'github'],
  yt: ['youtube.com', 'youtube'],
  sp: ['shopee.vn', 'shopee'],
  lzd: ['lazada.vn', 'lazada'],
  li: ['linkedin.com', 'linkedin'],
  ig: ['instagram.com', 'instagram'],
};

const CONTROL_CHARS_RE = /[\u0000-\u001f\u007f-\u009f]/g;

/** Derives a human-readable site label from a host or URL. */
export function deriveSiteName(hostOrUrl: string | undefined): string | undefined {
  const host = normalizeHost(hostOrUrl);
  if (!host) return undefined;
  const known = KNOWN_SITES[host] ?? KNOWN_SITES[rootDomainOf(host) ?? ''];
  if (known) return known.slice(0, MAX_SITE_NAME_CHARS);
  return host.slice(0, MAX_SITE_NAME_CHARS);
}

/** Expands shorthand query aliases (e.g. `fb`, `gh`, `gg`, `gmail`, `yt`, `sp`) into domain terms. */
export function expandAliases(query: string): string[] {
  const folded = foldVietnamese(query);
  if (!folded) return [];
  const terms = new Set<string>([folded]);
  for (const token of folded.split(' ')) {
    const mapped = QUERY_ALIASES[token];
    if (mapped) {
      for (const alias of mapped) terms.add(alias);
    }
  }
  return [...terms];
}

/** Collects deduplicated normalized http(s) hosts from URLs/hosts, skipping blocked sites. */
export function collectSessionHosts(
  candidates: readonly (string | undefined)[],
  isBlocked?: (url: string) => boolean,
): string[] {
  const hosts: string[] = [];
  const seen = new Set<string>();
  for (const candidate of candidates) {
    if (!candidate) continue;
    if (isBlocked?.(candidate)) continue;
    const host = normalizeHost(candidate);
    if (!host) continue;
    if (isBlocked?.(`https://${host}/`)) continue;
    if (seen.has(host)) continue;
    seen.add(host);
    hosts.push(host);
    if (hosts.length >= MAX_SESSION_HOSTS) break;
  }
  return hosts;
}

const SEALED_BRACKET_RE = new RegExp(`${OPEN}[^${CLOSE}]*${CLOSE}`, 'g');

function scrubPreviewText(text: string): string {
  let clean = text;
  for (const handle of handlesIn(clean)) {
    clean = clean.replaceAll(handle.text, '');
  }
  clean = clean.replace(SEALED_BRACKET_RE, '');
  const findings = findSecrets(clean);
  if (findings.length) {
    let out = '';
    let cursor = 0;
    for (const finding of findings) {
      out += clean.slice(cursor, finding.start);
      cursor = finding.end;
    }
    clean = out + clean.slice(cursor);
  }
  return clean.replace(CONTROL_CHARS_RE, ' ').replace(/\s+/g, ' ').trim();
}

export interface PreviewMessageLike {
  kind: string;
  text?: string;
}

/** Builds a secret-scrubbed preview (max 240 chars) from the first and last user messages. */
export function buildSessionPreview(items: readonly PreviewMessageLike[]): string | undefined {
  const userTexts = items
    .filter((item) => item.kind === 'user' && typeof item.text === 'string' && item.text.trim().length > 0)
    .map((item) => scrubPreviewText(item.text!))
    .filter(Boolean);

  if (!userTexts.length) return undefined;
  const combined = userTexts.length === 1 ? userTexts[0] : `${userTexts[0]} · ${userTexts[userTexts.length - 1]}`;
  if (combined.length <= MAX_PREVIEW_CHARS) return combined;
  return `${combined.slice(0, MAX_PREVIEW_CHARS - 1).trimEnd()}…`;
}
