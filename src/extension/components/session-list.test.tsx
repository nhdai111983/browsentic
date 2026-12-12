import { act, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { StoredSessionMeta } from '@/lib/bridge/session-store';
import { SessionList } from './session-list';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const makeSession = (over: Partial<StoredSessionMeta> & { id: string }): StoredSessionMeta => ({
  turns: 4,
  createdAt: 1_000,
  updatedAt: 5_000,
  ...over,
});

const SAMPLE: StoredSessionMeta[] = [
  makeSession({
    id: 's1',
    title: 'Báo cáo đơn hàng tháng 12',
    host: 'mail.google.com',
    url: 'https://mail.google.com/mail/u/0',
    hosts: ['mail.google.com', 'shopee.vn'],
    siteName: 'Gmail',
    category: 'work',
    tags: ['monthly', 'ops'],
    pinned: true,
    updatedAt: 4_000,
  }),
  makeSession({
    id: 's2',
    title: 'Check open pull requests',
    host: 'github.com',
    url: 'https://github.com/nhdai111983/browsentic',
    hosts: ['github.com', 'jira.acme.com'],
    siteName: 'GitHub',
    category: 'dev',
    tags: ['pr'],
    updatedAt: 6_000,
  }),
  makeSession({
    id: 's3',
    title: 'Tương tác fanpage cuối tuần',
    host: 'www.facebook.com',
    url: 'https://www.facebook.com/page',
    siteName: 'Facebook',
    category: 'social',
    updatedAt: 3_000,
  }),
  // Legacy session without any v2 fields
  makeSession({
    id: 'legacy',
    title: 'Old legacy session',
    host: 'example.com',
    updatedAt: 2_000,
  }),
];

let hostEl: HTMLDivElement;
let root: Root;

function renderList(el: ReactElement) {
  act(() => {
    root.render(el);
  });
}

function setInputValue(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
  act(() => {
    setter.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

beforeEach(() => {
  hostEl = document.createElement('div');
  document.body.appendChild(hostEl);
  root = createRoot(hostEl);
});

afterEach(() => {
  act(() => {
    root.unmount();
  });
  hostEl.remove();
  vi.useRealTimers();
});

describe('SessionList v2', () => {
  test('renders enriched & legacy sessions, supports Vietnamese NFD search, alias, and <mark> highlight', () => {
    renderList(
      <SessionList
        sessions={SAMPLE}
        tabUrl="https://www.github.com/nhdai111983/browsentic"
        onOpen={vi.fn()}
        onRemove={vi.fn()}
        onRename={vi.fn()}
        onPin={vi.fn()}
        onUpdateTaxonomy={vi.fn()}
      />,
    );

    expect(hostEl.textContent).toContain('Old legacy session');
    expect(hostEl.textContent).toContain('Gmail');
    expect(hostEl.textContent).toContain('#monthly');

    const search = hostEl.querySelector<HTMLInputElement>('input[aria-label="Search conversations"]');
    expect(search).not.toBeNull();

    setInputValue(search!, 'bao cao');
    expect(hostEl.textContent).toContain('Báo cáo đơn hàng tháng 12');
    expect(hostEl.textContent).not.toContain('Check open pull requests');
    expect(hostEl.querySelector('mark')?.textContent).toBe('Báo cáo');

    setInputValue(search!, 'fb');
    expect(hostEl.textContent).toContain('Tương tác fanpage cuối tuần');

    setInputValue(search!, 'no-such-match-xyz');
    expect(hostEl.textContent).toContain('Clear filters');
  });

  test('This site chip filters by root domain & disables cleanly on chrome:// URLs', () => {
    renderList(
      <SessionList
        sessions={SAMPLE}
        tabUrl="https://www.github.com/pulls"
        onOpen={vi.fn()}
        onRemove={vi.fn()}
      />,
    );

    const thisSiteBtn = Array.from(hostEl.querySelectorAll('button')).find((b) => b.textContent?.includes('This site'));
    expect(thisSiteBtn?.textContent).toContain('1');
    expect(thisSiteBtn?.disabled).toBe(false);

    act(() => {
      thisSiteBtn!.click();
    });
    expect(hostEl.textContent).toContain('Check open pull requests');
    expect(hostEl.textContent).not.toContain('Tương tác fanpage cuối tuần');

    renderList(
      <SessionList
        sessions={SAMPLE}
        tabUrl="chrome://extensions"
        onOpen={vi.fn()}
        onRemove={vi.fn()}
      />,
    );
    const disabledBtn = Array.from(hostEl.querySelectorAll('button')).find((b) => b.textContent?.includes('This site'));
    expect(disabledBtn?.disabled).toBe(true);
  });

  test('supports Website popover, Group by Site mode, and Category/Tag filtering', () => {
    renderList(
      <SessionList
        sessions={SAMPLE}
        tabUrl="https://github.com"
        onOpen={vi.fn()}
        onRemove={vi.fn()}
      />,
    );

    const groupBtn = hostEl.querySelector<HTMLButtonElement>('button[aria-label="Toggle group by website"]');
    expect(groupBtn).not.toBeNull();
    act(() => {
      groupBtn!.click();
    });
    expect(hostEl.textContent).toContain('github.com');
    expect(hostEl.textContent).toContain('google.com');
    expect(hostEl.textContent).toContain('Gmail');

    // Toggle back to list
    act(() => {
      groupBtn!.click();
    });

    const catTrigger = Array.from(hostEl.querySelectorAll('button')).find((b) => b.textContent?.includes('Category'));
    act(() => {
      catTrigger!.click();
    });
    const devOption = Array.from(hostEl.querySelectorAll('button')).find((b) => b.textContent?.trim().startsWith('Dev'));
    expect(devOption).toBeDefined();
    act(() => {
      devOption!.click();
    });
    expect(hostEl.textContent).toContain('Check open pull requests');
    expect(hostEl.textContent).not.toContain('Báo cáo đơn hàng tháng 12');
  });

  test('supports Pin, Inline Rename (rejects blank), and Taxonomy editor', async () => {
    const onPin = vi.fn();
    const onRename = vi.fn().mockResolvedValue(true);
    const onUpdateTaxonomy = vi.fn();

    renderList(
      <SessionList
        sessions={SAMPLE}
        onOpen={vi.fn()}
        onRemove={vi.fn()}
        onPin={onPin}
        onRename={onRename}
        onUpdateTaxonomy={onUpdateTaxonomy}
      />,
    );

    const pinBtn = hostEl.querySelector<HTMLButtonElement>('button[aria-label="Pin Check open pull requests"]');
    act(() => {
      pinBtn!.click();
    });
    expect(onPin).toHaveBeenCalledWith('s2');

    const renameBtn = hostEl.querySelector<HTMLButtonElement>('button[aria-label="Rename Check open pull requests"]');
    act(() => {
      renameBtn!.click();
    });
    const renameInput = hostEl.querySelector<HTMLInputElement>('input[aria-label="Conversation title"]');
    expect(renameInput).not.toBeNull();

    // Blank name should not call onRename
    setInputValue(renameInput!, '   ');
    await act(async () => {
      renameInput!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    });
    expect(onRename).not.toHaveBeenCalled();

    setInputValue(renameInput!, '  PR #42 Check  ');
    await act(async () => {
      renameInput!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    });
    expect(onRename).toHaveBeenCalledWith('s2', '  PR #42 Check  ');

    // Open taxonomy editor and assign category + add tag
    const catBtn = hostEl.querySelector<HTMLButtonElement>('button[aria-label="Categorize Check open pull requests"]');
    act(() => {
      catBtn!.click();
    });
    const autoBtn = Array.from(hostEl.querySelectorAll('button')).find((b) => b.textContent?.trim() === 'Automation');
    await act(async () => {
      autoBtn!.click();
    });
    expect(onUpdateTaxonomy).toHaveBeenCalledWith('s2', { category: 'automation' });

    const tagInput = hostEl.querySelector<HTMLInputElement>('input[aria-label="Add tag"]')!;
    setInputValue(tagInput, 'Sprint 12');
    await act(async () => {
      tagInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    });
    expect(onUpdateTaxonomy).toHaveBeenCalledWith('s2', { tags: ['pr', 'sprint-12'] });
  });

  test('delays deletion for 5000ms with Undo toast, restores on Undo, and flushes previous when deleting another', () => {
    vi.useFakeTimers();
    const onRemove = vi.fn();

    renderList(
      <SessionList
        sessions={SAMPLE}
        onOpen={vi.fn()}
        onRemove={onRemove}
      />,
    );

    const delS2 = hostEl.querySelector<HTMLButtonElement>('button[aria-label="Delete Check open pull requests"]');
    act(() => {
      delS2!.click();
    });

    expect(onRemove).not.toHaveBeenCalled();
    expect(hostEl.textContent).toContain('Undo');
    expect(hostEl.textContent).toContain('Deleted “Check open pull requests”');
    expect(hostEl.querySelector('button[aria-label="Delete Check open pull requests"]')).toBeNull();

    const undoBtn = Array.from(hostEl.querySelectorAll('button')).find((b) => b.textContent === 'Undo');
    act(() => {
      undoBtn!.click();
    });
    expect(hostEl.textContent).toContain('Check open pull requests');
    act(() => {
      vi.advanceTimersByTime(6_000);
    });
    expect(onRemove).not.toHaveBeenCalled();

    // Delete s2 then immediately delete s3 -> s2 must flush right away, s3 waits 5s
    act(() => {
      hostEl.querySelector<HTMLButtonElement>('button[aria-label="Delete Check open pull requests"]')!.click();
    });
    act(() => {
      hostEl.querySelector<HTMLButtonElement>('button[aria-label="Delete Tương tác fanpage cuối tuần"]')!.click();
    });
    expect(onRemove).toHaveBeenCalledTimes(1);
    expect(onRemove).toHaveBeenCalledWith('s2');

    act(() => {
      vi.advanceTimersByTime(5_000);
    });
    expect(onRemove).toHaveBeenCalledTimes(2);
    expect(onRemove).toHaveBeenLastCalledWith('s3');
  });

  test('keyboard shortcuts: / focuses search, Esc clears, ArrowDown + Enter opens selected session', () => {
    const onOpen = vi.fn();
    renderList(<SessionList sessions={SAMPLE} onOpen={onOpen} onRemove={vi.fn()} />);

    const search = hostEl.querySelector<HTMLInputElement>('input[aria-label="Search conversations"]')!;
    act(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: '/', bubbles: true }));
    });
    expect(document.activeElement).toBe(search);

    setInputValue(search, 'bao cao');
    act(() => {
      search.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    });
    act(() => {
      search.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    });
    expect(onOpen).toHaveBeenCalledWith('s1');

    act(() => {
      search.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(search.value).toBe('');

    // Grouped-mode keyboard navigation follows grouped DOM order
    const groupBtn = hostEl.querySelector<HTMLButtonElement>('button[aria-label="Toggle group by website"]')!;
    act(() => {
      groupBtn.click();
    });
    act(() => {
      search.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    });
    act(() => {
      search.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    });
    expect(onOpen).toHaveBeenLastCalledWith('s1');
  });
});
