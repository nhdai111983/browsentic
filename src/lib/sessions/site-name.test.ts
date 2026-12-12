import { describe, expect, test } from 'vitest';
import { buildSessionPreview, collectSessionHosts, deriveSiteName, expandAliases } from './site-name';

describe('deriveSiteName', () => {
  test('maps well-known hosts to friendly brand names', () => {
    expect(deriveSiteName('github.com')).toBe('GitHub');
    expect(deriveSiteName('www.github.com')).toBe('GitHub');
    expect(deriveSiteName('mail.google.com')).toBe('Gmail');
    expect(deriveSiteName('docs.google.com')).toBe('Google Docs');
    expect(deriveSiteName('shopee.vn')).toBe('Shopee');
    expect(deriveSiteName('m.facebook.com')).toBe('Facebook');
  });

  test('falls back cleanly for unknown hosts and empty input', () => {
    expect(deriveSiteName('jira.acme.com')).toBe('jira.acme.com');
    expect(deriveSiteName('www.my-shop.vn')).toBe('my-shop.vn');
    expect(deriveSiteName(undefined)).toBeUndefined();
  });
});

describe('expandAliases', () => {
  test('expands common Vietnamese/dev shorthand aliases to domain terms', () => {
    expect(expandAliases('fb')).toContain('facebook.com');
    expect(expandAliases('gh')).toContain('github.com');
    expect(expandAliases('gg')).toContain('google.com');
    expect(expandAliases('gmail')).toContain('mail.google.com');
    expect(expandAliases('yt')).toContain('youtube.com');
    expect(expandAliases('sp')).toContain('shopee.vn');
  });
});

describe('collectSessionHosts', () => {
  test('deduplicates, normalizes, skips blocked/non-http entries, and caps at 10 hosts', () => {
    const urls = [
      'https://www.github.com/a',
      'https://github.com/b',
      'chrome://extensions',
      'https://secret-bank.com/login',
      ...Array.from({ length: 12 }, (_, i) => `https://site${i}.example.com/page`),
    ];
    const hosts = collectSessionHosts(urls, (url) => Boolean(url && url.includes('secret-bank.com')));
    expect(hosts.length).toBe(10);
    expect(hosts[0]).toBe('github.com');
    expect(hosts).not.toContain('secret-bank.com');
    expect(hosts.filter((h) => h === 'github.com')).toHaveLength(1);
  });
});

describe('buildSessionPreview', () => {
  test('summarizes user messages cleanly, strips sealed handles and raw secrets, and caps at 240 chars', () => {
    const fakeSecret = ['sk', 'live', '51H8x9y2z3A4b5C6d7E8f9G0h1I2j3K4'].join('_');
    const items = [
      { kind: 'user' as const, text: `Check orders with token ⟦password:admin@shopee.vn⟧ and ${fakeSecret}` },
      { kind: 'assistant' as const, text: 'Checked 5 orders' },
      { kind: 'user' as const, text: `Export summary ${'x'.repeat(260)}` },
    ];
    const preview = buildSessionPreview(items);
    expect(preview).toBeDefined();
    expect(preview!.length).toBeLessThanOrEqual(240);
    expect(preview).not.toContain('⟦password:admin@shopee.vn⟧');
    expect(preview).not.toContain(fakeSecret);
  });

  test('returns undefined when there are no user messages', () => {
    expect(buildSessionPreview([{ kind: 'assistant', text: 'hello' }])).toBeUndefined();
  });
});
