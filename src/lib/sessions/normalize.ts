const COMBINING_MARKS_RE = /[\u0300-\u036f]/g;
const REGEX_META_RE = /[.*+?^${}()|[\]\\]/g;
const STRIP_SUBDOMAIN_RE = /^(?:www|m)\./i;
const MULTI_PART_TLD_RE = /^(?:co|com|net|org|edu|gov|ac)\.[a-z]{2}$/i;

/** Folds Vietnamese diacritics (including đ/Đ → d), lowercases, and collapses whitespace. */
export function foldVietnamese(input: string): string {
  if (!input) return '';
  return input
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .normalize('NFD')
    .replace(COMBINING_MARKS_RE, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Folds a string character-by-character while keeping each folded character's original
 * UTF-16 index span so UI highlighting can slice the original diacritic string accurately.
 */
export function foldForHighlight(input: string): { folded: string; starts: number[]; ends: number[] } {
  let folded = '';
  const starts: number[] = [];
  const ends: number[] = [];
  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    const next = ch === 'đ' || ch === 'Đ' ? 'd' : ch.normalize('NFD').replace(COMBINING_MARKS_RE, '').toLowerCase();
    for (let j = 0; j < next.length; j += 1) {
      folded += next[j];
      starts.push(i);
      ends.push(i + 1);
    }
  }
  return { folded, starts, ends };
}

/** Escapes special RegExp characters so literal user queries never break RegExp construction. */
export function escapeRegex(value: string): string {
  return value.replace(REGEX_META_RE, '\\$&');
}

/**
 * Normalizes a URL or host string into a clean lowercase host without `www.` or `m.`.
 * Returns `undefined` for non-http(s) URLs such as `chrome://` or `file://`.
 */
export function normalizeHost(input: string | undefined): string | undefined {
  if (!input) return undefined;
  const trimmed = input.trim();
  if (!trimmed) return undefined;

  let rawHost = trimmed;
  if (trimmed.includes('://')) {
    try {
      const parsed = new URL(trimmed);
      if (!/^https?:$/i.test(parsed.protocol)) return undefined;
      rawHost = parsed.host;
    } catch {
      return undefined;
    }
  } else if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed) && !/^localhost:\d+$/i.test(trimmed)) {
    return undefined;
  }

  const cleaned = rawHost.toLowerCase().replace(/\.$/, '').replace(STRIP_SUBDOMAIN_RE, '');
  return cleaned || undefined;
}

/** Extracts the registrable root domain (preserving port on localhost). */
export function rootDomainOf(input: string | undefined): string | undefined {
  const host = normalizeHost(input);
  if (!host) return undefined;
  if (host.startsWith('localhost') || /^\d+\.\d+\.\d+\.\d+(?::\d+)?$/.test(host)) return host;

  const bare = host.replace(/:\d+$/, '');
  const parts = bare.split('.').filter(Boolean);
  if (parts.length <= 2) return bare;

  const lastTwo = parts.slice(-2).join('.');
  if (MULTI_PART_TLD_RE.test(lastTwo) && parts.length >= 3) {
    return parts.slice(-3).join('.');
  }
  return lastTwo;
}
