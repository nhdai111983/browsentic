import { describe, expect, test } from 'vitest';
import { enrichSessionFields } from './enrich';

describe('enrichSessionFields', () => {
  test('collects multi-tab hosts excluding blocked sites, derives siteName, builds scrubbed preview, and auto-classifies', () => {
    const out = enrichSessionFields({
      tabUrls: ['https://www.github.com/nhdai111983/browsentic', 'https://jira.acme.com/browse/BR-1', 'https://blocked.bank.com/secret'],
      primaryHost: 'www.github.com',
      storedHosts: ['docs.google.com'],
      storedCategory: undefined,
      categoryLocked: false,
      items: [
        { kind: 'user', text: 'Check PR and secret ⟦password:me@gh.com⟧' },
        { kind: 'assistant', text: 'Done' },
      ],
      isBlocked: (url) => url.includes('blocked.bank.com'),
    });

    expect(out.hosts).toEqual(['github.com', 'jira.acme.com', 'docs.google.com']);
    expect(out.siteName).toBe('GitHub');
    expect(out.category).toBe('dev');
    expect(out.preview).toBe('Check PR and secret');
  });

  test('respects categoryLocked when storedCategory is already locked by user', () => {
    const out = enrichSessionFields({
      tabUrls: ['https://github.com/a/b'],
      primaryHost: 'github.com',
      storedCategory: 'work',
      categoryLocked: true,
      items: [{ kind: 'user', text: 'Fix bug' }],
    });
    expect(out.category).toBe('work');
  });

  test('never leaks blocked primaryHost or path-scoped blocked primaryUrl into siteName, hosts, or category', () => {
    const blockedPath = enrichSessionFields({
      tabUrls: ['https://example.com/secret/page'],
      primaryHost: 'example.com',
      primaryUrl: 'https://example.com/secret/page',
      items: [{ kind: 'user', text: 'check account' }],
      isBlocked: (url) => url.includes('/secret'),
    });
    expect(blockedPath.hosts).toBeUndefined();
    expect(blockedPath.siteName).toBeUndefined();
    expect(blockedPath.category).toBe('general');

    const blockedDomain = enrichSessionFields({
      tabUrls: ['https://stripe.com/dashboard'],
      primaryHost: 'stripe.com',
      primaryUrl: 'https://stripe.com/dashboard',
      items: [{ kind: 'user', text: 'hello' }],
      isBlocked: (url) => url.includes('stripe.com'),
    });
    expect(blockedDomain.hosts).toBeUndefined();
    expect(blockedDomain.siteName).toBeUndefined();
    expect(blockedDomain.category).toBe('general');
  });
});
