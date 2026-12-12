import { foldVietnamese, normalizeHost } from './normalize';

export const SESSION_CATEGORY_IDS = [
  'work',
  'dev',
  'research',
  'shopping',
  'finance',
  'social',
  'automation',
  'general',
] as const;

export type SessionCategory = (typeof SESSION_CATEGORY_IDS)[number];

export interface CategoryDescriptor {
  id: SessionCategory;
  label: string;
  badgeClass: string;
}

export const SESSION_CATEGORIES: readonly CategoryDescriptor[] = [
  { id: 'work', label: 'Work', badgeClass: 'border-magenta/35 bg-magenta/12 text-magenta' },
  { id: 'dev', label: 'Dev', badgeClass: 'border-brand/35 bg-brand/12 text-brand' },
  { id: 'research', label: 'Research', badgeClass: 'border-lime/35 bg-lime/12 text-lime' },
  { id: 'shopping', label: 'Shopping', badgeClass: 'border-amber/35 bg-amber/12 text-amber' },
  { id: 'finance', label: 'Finance', badgeClass: 'border-emerald-600/35 bg-emerald-500/12 text-emerald-800 dark:border-emerald-400/35 dark:bg-emerald-400/12 dark:text-emerald-300' },
  { id: 'social', label: 'Social', badgeClass: 'border-sky-600/35 bg-sky-500/12 text-sky-800 dark:border-sky-400/35 dark:bg-sky-400/12 dark:text-sky-300' },
  { id: 'automation', label: 'Automation', badgeClass: 'border-ember/35 bg-ember/12 text-ember' },
  { id: 'general', label: 'General', badgeClass: 'border-line-strong bg-surface/70 text-ink-dim' },
] as const;

const CATEGORY_MAP = new Map<SessionCategory, CategoryDescriptor>(
  SESSION_CATEGORIES.map((category) => [category.id, category]),
);

export const MAX_TAGS_PER_SESSION = 5;
export const MAX_TAG_LENGTH = 24;

const CONTROL_CHARS_RE = /[\u0000-\u001f\u007f-\u009f]/g;

const DOMAIN_RULES: ReadonlyArray<{ category: SessionCategory; patterns: readonly RegExp[] }> = [
  {
    category: 'dev',
    patterns: [
      /(?:^|\.)github\.com$/,
      /(?:^|\.)gitlab\.com$/,
      /(?:^|\.)bitbucket\.org$/,
      /(?:^|\.)stackoverflow\.com$/,
      /(?:^|\.)vercel\.com$/,
      /(?:^|\.)supabase\.com$/,
      /(?:^|\.)npmjs\.com$/,
      /^localhost(?::\d+)?$/,
      /^127\.0\.0\.1(?::\d+)?$/,
    ],
  },
  {
    category: 'shopping',
    patterns: [
      /(?:^|\.)shopee\.vn$/,
      /(?:^|\.)lazada\.vn$/,
      /(?:^|\.)tiki\.vn$/,
      /(?:^|\.)amazon\./,
      /(?:^|\.)ebay\.com$/,
      /(?:^|\.)aliexpress\.com$/,
    ],
  },
  {
    category: 'finance',
    patterns: [
      /(?:^|\.)stripe\.com$/,
      /(?:^|\.)paypal\.com$/,
      /(?:^|\.)wise\.com$/,
      /(?:^|\.)binance\.com$/,
      /(?:^|\.)tradingview\.com$/,
      /(?:^|\.)vietcombank\.com\.vn$/,
      /(?:^|\.)techcombank\.com/,
    ],
  },
  {
    category: 'social',
    patterns: [
      /(?:^|\.)facebook\.com$/,
      /(?:^|\.)x\.com$/,
      /(?:^|\.)twitter\.com$/,
      /(?:^|\.)linkedin\.com$/,
      /(?:^|\.)tiktok\.com$/,
      /(?:^|\.)instagram\.com$/,
      /(?:^|\.)threads\.net$/,
      /(?:^|\.)reddit\.com$/,
    ],
  },
  {
    category: 'work',
    patterns: [
      /^mail\.google\.com$/,
      /^docs\.google\.com$/,
      /^sheets\.google\.com$/,
      /^calendar\.google\.com$/,
      /^drive\.google\.com$/,
      /(?:^|\.)atlassian\.net$/,
      /(?:^|\.)jira\./,
      /(?:^|\.)notion\.so$/,
      /(?:^|\.)slack\.com$/,
      /(?:^|\.)linear\.app$/,
      /(?:^|\.)zendesk\.com$/,
      /(?:^|\.)figma\.com$/,
    ],
  },
  {
    category: 'research',
    patterns: [
      /(?:^|\.)wikipedia\.org$/,
      /(?:^|\.)arxiv\.org$/,
      /(?:^|\.)scholar\.google\.com$/,
      /(?:^|\.)youtube\.com$/,
      /(?:^|\.)medium\.com$/,
      /(?:^|\.)substack\.com$/,
    ],
  },
];

const KEYWORD_RULES: ReadonlyArray<{ category: SessionCategory; pattern: RegExp }> = [
  { category: 'automation', pattern: /\b(?:schedule|recording|replay|workflow|automate|cron|skill|tu dong)\b/i },
  { category: 'dev', pattern: /\b(?:pull request|commit|vitest|typescript|react|deploy|bug|issue|docker|api)\b/i },
  { category: 'shopping', pattern: /\b(?:gia|mua|don hang|voucher|giam gia|shopee|lazada|cart|checkout)\b/i },
  { category: 'finance', pattern: /\b(?:hoa don|thanh toan|invoice|refund|budget|bank|tax|chung khoan)\b/i },
  { category: 'work', pattern: /\b(?:bao cao|email|meeting|sprint|ticket|jira|khach hang|crm)\b/i },
  { category: 'social', pattern: /\b(?:fanpage|post|caption|comment|tiktok|facebook|youtube)\b/i },
  { category: 'research', pattern: /\b(?:nghien cuu|tom tat|summary|compare|so sanh|paper|docs)\b/i },
];

export function isSessionCategory(value: unknown): value is SessionCategory {
  return typeof value === 'string' && CATEGORY_MAP.has(value as SessionCategory);
}

export function categoryDescriptor(category: SessionCategory | undefined): CategoryDescriptor {
  return (category && CATEGORY_MAP.get(category)) || CATEGORY_MAP.get('general')!;
}

/** Deterministic 0ms rule-based classification using hosts first, then title/preview keywords. */
export function classifySessionRule(input: {
  hosts?: readonly string[];
  host?: string;
  title?: string;
  preview?: string;
}): SessionCategory {
  const candidates = [input.host, ...(input.hosts ?? [])]
    .map((h) => normalizeHost(h))
    .filter((h): h is string => Boolean(h));

  for (const host of candidates) {
    const bare = host.replace(/:\d+$/, '');
    for (const rule of DOMAIN_RULES) {
      if (rule.patterns.some((re) => re.test(host) || re.test(bare))) {
        return rule.category;
      }
    }
  }

  const foldedText = foldVietnamese([input.title, input.preview].filter(Boolean).join(' '));
  if (foldedText) {
    for (const rule of KEYWORD_RULES) {
      if (rule.pattern.test(foldedText)) return rule.category;
    }
  }

  return 'general';
}

/** Normalizes user-provided tags: lowercase, trim, strip `#` & control chars, dedupe, max 5 tags of 1..24 chars. */
export function normalizeTags(tags: readonly string[] | undefined): string[] {
  if (!tags?.length) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of tags) {
    if (typeof raw !== 'string') continue;
    const cleaned = raw
      .replace(CONTROL_CHARS_RE, '')
      .trim()
      .replace(/^#+/, '')
      .trim()
      .toLowerCase()
      .replace(/\s+/g, '-')
      .slice(0, MAX_TAG_LENGTH);
    if (!cleaned || seen.has(cleaned)) continue;
    seen.add(cleaned);
    out.push(cleaned);
    if (out.length >= MAX_TAGS_PER_SESSION) break;
  }
  return out;
}
