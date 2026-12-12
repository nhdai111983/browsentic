import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  FolderKanban,
  Globe,
  Layers,
  List,
  Loader2,
  MessagesSquare,
  Pencil,
  Pin,
  Plus,
  Search,
  Tag,
  Undo2,
  X,
} from 'lucide-react';
import { Badge } from '@/extension/components/ui/badge';
import { Input } from '@/extension/components/ui/input';
import {
  MAX_SESSION_TITLE_CHARS,
  isNaming,
  type StoredSessionMeta,
} from '@/lib/bridge/session-store';
import { faviconOf } from '@/lib/bridge/top-sites';
import { formatWhen } from '@/lib/format-when';
import {
  MAX_TAGS_PER_SESSION,
  MAX_TAG_LENGTH,
  SESSION_CATEGORIES,
  categoryDescriptor,
  deriveSiteName,
  extractCategoryFacets,
  extractWebsiteFacets,
  filterAndRankSessions,
  groupSessionsByWebsite,
  hostsOfSession,
  normalizeTags,
  rootDomainOf,
  splitHighlight,
  type SessionCategory,
} from '@/lib/sessions';
import { cn } from '@/lib/utils';

const UNDO_TIMEOUT_MS = 5_000;

type OpenPopover = 'site' | 'category' | null;

export interface SessionListProps {
  sessions: StoredSessionMeta[];
  currentId?: string;
  busy?: boolean;
  tabUrl?: string;
  onOpen: (sessionId: string) => void;
  onRemove: (sessionId: string) => void;
  onRename?: (sessionId: string, title: string) => Promise<boolean> | boolean | void;
  onPin?: (sessionId: string) => Promise<boolean> | boolean | void;
  onUpdateTaxonomy?: (
    sessionId: string,
    patch: { category?: SessionCategory; tags?: string[] },
  ) => Promise<void> | void;
}

export function SessionList({
  sessions,
  currentId,
  busy,
  tabUrl,
  onOpen,
  onRemove,
  onRename,
  onPin,
  onUpdateTaxonomy,
}: SessionListProps) {
  const [query, setQuery] = useState('');
  const [thisSiteOnly, setThisSiteOnly] = useState(false);
  const [pinnedOnly, setPinnedOnly] = useState(false);
  const [websiteFilter, setWebsiteFilter] = useState<string | undefined>(undefined);
  const [categoryFilter, setCategoryFilter] = useState<SessionCategory | undefined>(undefined);
  const [tagFilter, setTagFilter] = useState<string | undefined>(undefined);
  const [grouped, setGrouped] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [openPopover, setOpenPopover] = useState<OpenPopover>(null);
  const [selectedIndex, setSelectedIndex] = useState(-1);

  const [pendingDelete, setPendingDelete] = useState<{ id: string; label: string } | null>(null);
  const deleteTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingIdRef = useRef<string | null>(null);
  const onRemoveRef = useRef(onRemove);
  onRemoveRef.current = onRemove;

  const searchRef = useRef<HTMLInputElement>(null);

  const flushPendingDelete = useCallback(() => {
    if (deleteTimerRef.current) {
      clearTimeout(deleteTimerRef.current);
      deleteTimerRef.current = null;
    }
    const id = pendingIdRef.current;
    pendingIdRef.current = null;
    setPendingDelete(null);
    if (id) onRemoveRef.current(id);
  }, []);

  useEffect(() => {
    const onPageHide = () => {
      if (deleteTimerRef.current) clearTimeout(deleteTimerRef.current);
      if (pendingIdRef.current) {
        const id = pendingIdRef.current;
        pendingIdRef.current = null;
        onRemoveRef.current(id);
      }
    };
    window.addEventListener('pagehide', onPageHide);
    return () => {
      window.removeEventListener('pagehide', onPageHide);
      onPageHide();
    };
  }, []);

  const queueDelete = useCallback(
    (session: StoredSessionMeta) => {
      if (pendingIdRef.current && pendingIdRef.current !== session.id) {
        flushPendingDelete();
      }
      const label = sessionLabel(session);
      pendingIdRef.current = session.id;
      setPendingDelete({ id: session.id, label });
      deleteTimerRef.current = setTimeout(() => {
        flushPendingDelete();
      }, UNDO_TIMEOUT_MS);
    },
    [flushPendingDelete],
  );

  const undoDelete = useCallback(() => {
    if (deleteTimerRef.current) {
      clearTimeout(deleteTimerRef.current);
      deleteTimerRef.current = null;
    }
    pendingIdRef.current = null;
    setPendingDelete(null);
  }, []);

  const visibleSessions = useMemo(
    () => (pendingDelete ? sessions.filter((s) => s.id !== pendingDelete.id) : sessions),
    [sessions, pendingDelete],
  );

  const activeRoot = useMemo(() => rootDomainOf(tabUrl), [tabUrl]);
  const thisSiteCount = useMemo(
    () =>
      activeRoot
        ? filterAndRankSessions(visibleSessions, { thisSiteOnly: true, tabUrl }).length
        : 0,
    [visibleSessions, activeRoot, tabUrl],
  );
  const pinnedCount = useMemo(() => visibleSessions.filter((s) => s.pinned).length, [visibleSessions]);

  const websiteFacets = useMemo(() => extractWebsiteFacets(visibleSessions), [visibleSessions]);
  const categoryFacets = useMemo(() => extractCategoryFacets(visibleSessions), [visibleSessions]);
  const allTags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of visibleSessions) {
      for (const tag of s.tags ?? []) {
        counts.set(tag, (counts.get(tag) ?? 0) + 1);
      }
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [visibleSessions]);

  const filtered = useMemo(
    () =>
      filterAndRankSessions(visibleSessions, {
        query,
        thisSiteOnly: thisSiteOnly && Boolean(activeRoot),
        tabUrl,
        website: websiteFilter,
        category: categoryFilter,
        tag: tagFilter,
        pinnedOnly,
      }),
    [visibleSessions, query, thisSiteOnly, activeRoot, tabUrl, websiteFilter, categoryFilter, tagFilter, pinnedOnly],
  );

  const groups = useMemo(() => (grouped ? groupSessionsByWebsite(filtered) : []), [grouped, filtered]);
  const visibleOrder = useMemo(
    () => (grouped ? groups.flatMap((group) => group.sessions) : filtered),
    [grouped, groups, filtered],
  );
  const selectedSessionId = selectedIndex >= 0 ? visibleOrder[selectedIndex]?.id : undefined;

  const hasFilters = Boolean(
    query.trim() || thisSiteOnly || pinnedOnly || websiteFilter || categoryFilter || tagFilter,
  );

  function clearFilters() {
    setQuery('');
    setThisSiteOnly(false);
    setPinnedOnly(false);
    setWebsiteFilter(undefined);
    setCategoryFilter(undefined);
    setTagFilter(undefined);
    setOpenPopover(null);
    setSelectedIndex(-1);
  }

  useEffect(() => {
    setSelectedIndex(-1);
  }, [query, thisSiteOnly, pinnedOnly, websiteFilter, categoryFilter, tagFilter, grouped]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target;
      const isTyping =
        target instanceof Element &&
        Boolean(target.closest('input, textarea, select, [contenteditable="true"]'));
      if (event.key === '/' && !isTyping) {
        event.preventDefault();
        searchRef.current?.focus();
      } else if (event.key === 'Escape' && openPopover) {
        setOpenPopover(null);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [openPopover]);

  if (sessions.length === 0) {
    return (
      <div className="p-3">
        <div className="dot-grid fade-bottom rounded-xl border border-line px-3 py-6 text-center">
          <MessagesSquare className="mx-auto size-5 text-ink-faint" />
          <p className="mt-2 text-[11px] leading-relaxed text-ink-faint">
            Every conversation lands here on its own. Start one in Chat, and “New chat” in the header closes it out.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-w-0 flex-col">
      <div className="sticky top-0 z-10 flex min-w-0 flex-col gap-1.5 border-b border-line bg-ground/95 px-3 py-2 backdrop-blur">
        <div className="flex min-w-0 items-center gap-1.5">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-ink-faint" />
            <Input
              ref={searchRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  if (query) setQuery('');
                  else searchRef.current?.blur();
                  setOpenPopover(null);
                } else if (e.key === 'ArrowDown' && visibleOrder.length > 0) {
                  e.preventDefault();
                  setSelectedIndex((prev) => Math.min(prev + 1, visibleOrder.length - 1));
                } else if (e.key === 'ArrowUp' && visibleOrder.length > 0) {
                  e.preventDefault();
                  setSelectedIndex((prev) => Math.max(prev - 1, 0));
                } else if (e.key === 'Enter' && !busy && visibleOrder.length > 0) {
                  const target = visibleOrder[selectedIndex >= 0 ? selectedIndex : 0];
                  if (target) onOpen(target.id);
                }
              }}
              placeholder="Search name, site, tag…"
              aria-label="Search conversations"
              className="h-8 pr-11 pl-8 text-xs"
            />
            {query ? (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="absolute top-1/2 right-2 -translate-y-1/2 rounded-full p-0.5 text-ink-faint hover:bg-surface hover:text-ink"
              >
                <X className="size-3" />
              </button>
            ) : (
              <kbd className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 rounded border border-line-strong px-1 font-mono text-[9px] text-ink-faint">
                /
              </kbd>
            )}
          </div>
          <button
            type="button"
            onClick={() => setGrouped((g) => !g)}
            aria-label="Toggle group by website"
            aria-pressed={grouped}
            title={grouped ? 'Switch to flat list' : 'Group by website'}
            className={cn(
              'inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border px-2 text-[11px] font-medium transition-colors',
              grouped
                ? 'border-brand/40 bg-brand/12 text-brand'
                : 'border-line-strong bg-surface/60 text-ink-dim hover:text-ink',
            )}
          >
            {grouped ? <Layers className="size-3.5" /> : <List className="size-3.5" />}
            <span>{grouped ? 'Grouped' : 'Group'}</span>
          </button>
        </div>

        <div className="flex min-w-0 items-center gap-1 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <FilterChip active={!hasFilters} onClick={clearFilters}>
            All <span className="font-mono text-[9px] opacity-75">{visibleSessions.length}</span>
          </FilterChip>
          <FilterChip
            active={thisSiteOnly}
            disabled={!activeRoot}
            title={activeRoot ? `Filter by ${activeRoot}` : 'Open a website tab to filter by site'}
            onClick={() => setThisSiteOnly((on) => !on)}
          >
            <Globe className="size-3" />
            <span>This site</span>
            <span className="font-mono text-[9px] opacity-80">({thisSiteCount})</span>
          </FilterChip>
          <FilterChip active={pinnedOnly} onClick={() => setPinnedOnly((on) => !on)}>
            <Pin className="size-3" />
            <span>Pinned</span>
            {pinnedCount > 0 && <span className="font-mono text-[9px] opacity-80">{pinnedCount}</span>}
          </FilterChip>
          <FilterChip
            active={Boolean(websiteFilter) || openPopover === 'site'}
            onClick={() => setOpenPopover((p) => (p === 'site' ? null : 'site'))}
          >
            <span>{websiteFilter ? deriveSiteName(websiteFilter) ?? websiteFilter : 'Site'}</span>
            <ChevronDown className="size-3 opacity-75" />
          </FilterChip>
          <FilterChip
            active={Boolean(categoryFilter || tagFilter) || openPopover === 'category'}
            onClick={() => setOpenPopover((p) => (p === 'category' ? null : 'category'))}
          >
            <span>
              {categoryFilter
                ? categoryDescriptor(categoryFilter).label
                : tagFilter
                  ? `#${tagFilter}`
                  : 'Category'}
            </span>
            <ChevronDown className="size-3 opacity-75" />
          </FilterChip>
        </div>

        {openPopover === 'site' && (
          <div className="panel-card flex max-h-48 flex-col gap-1 overflow-y-auto rounded-xl p-2 text-xs">
            <div className="flex items-center justify-between px-1 pb-0.5">
              <span className="font-mono text-[9px] tracking-[0.12em] text-ink-faint uppercase">
                Filter by website
              </span>
              {websiteFilter && (
                <button
                  type="button"
                  onClick={() => {
                    setWebsiteFilter(undefined);
                    setOpenPopover(null);
                  }}
                  className="text-[10px] text-brand hover:underline"
                >
                  Clear
                </button>
              )}
            </div>
            {websiteFacets.length === 0 ? (
              <p className="px-1 py-2 text-[11px] text-ink-faint">No website history yet.</p>
            ) : (
              websiteFacets.map((facet) => {
                const selected = websiteFilter === facet.host;
                return (
                  <button
                    key={facet.host}
                    type="button"
                    onClick={() => {
                      setWebsiteFilter(selected ? undefined : facet.host);
                      setOpenPopover(null);
                    }}
                    className={cn(
                      'flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left transition-colors',
                      selected ? 'bg-brand/14 text-brand' : 'text-ink-dim hover:bg-surface/70 hover:text-ink',
                    )}
                  >
                    <SiteFavicon url={facet.sampleUrl} />
                    <span className="min-w-0 flex-1 truncate font-medium">{facet.siteName}</span>
                    <span className="truncate font-mono text-[10px] text-ink-faint">{facet.host}</span>
                    <span className="font-mono text-[10px] text-ink-faint">{facet.count}</span>
                  </button>
                );
              })
            )}
          </div>
        )}

        {openPopover === 'category' && (
          <div className="panel-card flex max-h-56 flex-col gap-2 overflow-y-auto rounded-xl p-2 text-xs">
            <div className="flex items-center justify-between px-1">
              <span className="font-mono text-[9px] tracking-[0.12em] text-ink-faint uppercase">Category</span>
              {(categoryFilter || tagFilter) && (
                <button
                  type="button"
                  onClick={() => {
                    setCategoryFilter(undefined);
                    setTagFilter(undefined);
                    setOpenPopover(null);
                  }}
                  className="text-[10px] text-brand hover:underline"
                >
                  Clear
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-1">
              {SESSION_CATEGORIES.map((cat) => {
                const count = categoryFacets.find((f) => f.category === cat.id)?.count ?? 0;
                const active = categoryFilter === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      setCategoryFilter(active ? undefined : cat.id);
                      setOpenPopover(null);
                    }}
                    className={cn(
                      'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium transition-colors',
                      active ? cat.badgeClass : 'border-line bg-ground/60 text-ink-dim hover:border-line-strong',
                    )}
                  >
                    <span>{cat.label}</span>
                    {count > 0 && <span className="font-mono text-[9px] opacity-75">{count}</span>}
                  </button>
                );
              })}
            </div>
            {allTags.length > 0 && (
              <>
                <span className="px-1 font-mono text-[9px] tracking-[0.12em] text-ink-faint uppercase">Tags</span>
                <div className="flex flex-wrap gap-1">
                  {allTags.map(([tag, count]) => {
                    const active = tagFilter === tag;
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => {
                          setTagFilter(active ? undefined : tag);
                          setOpenPopover(null);
                        }}
                        className={cn(
                          'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] transition-colors',
                          active
                            ? 'border-brand/40 bg-brand/12 text-brand'
                            : 'border-line bg-ground/60 text-ink-dim hover:border-line-strong',
                        )}
                      >
                        #{tag} <span className="opacity-70">{count}</span>
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        )}
      </div>

      <div className="flex min-w-0 flex-col gap-1.5 p-3">
        {busy && (
          <p className="px-1 pb-1 text-[11px] text-ink-faint">
            Waiting on the current run — stop it to reopen another conversation.
          </p>
        )}

        {filtered.length === 0 ? (
          <div className="dot-grid fade-bottom rounded-xl border border-line px-3 py-6 text-center">
            <Search className="mx-auto size-5 text-ink-faint" />
            <p className="mt-2 text-[11px] text-ink-dim">No matching conversations</p>
            {hasFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="mt-2 inline-flex items-center gap-1 rounded-full border border-brand/35 bg-brand/12 px-2.5 py-1 text-[11px] font-medium text-brand transition-colors hover:bg-brand/20"
              >
                Clear filters
              </button>
            )}
          </div>
        ) : grouped ? (
          groups.map((group) => {
            const isCollapsed = collapsedGroups[group.host] === true;
            return (
              <div key={group.host} className="overflow-hidden rounded-xl border border-line bg-ground/40">
                <button
                  type="button"
                  onClick={() =>
                    setCollapsedGroups((prev) => ({ ...prev, [group.host]: !isCollapsed }))
                  }
                  className="flex w-full items-center gap-2 border-b border-line bg-surface/50 px-2.5 py-2 text-left text-xs transition-colors hover:bg-surface/80"
                >
                  {isCollapsed ? (
                    <ChevronRight className="size-3.5 shrink-0 text-ink-faint" />
                  ) : (
                    <ChevronDown className="size-3.5 shrink-0 text-ink-faint" />
                  )}
                  <SiteFavicon url={group.sampleUrl} />
                  <span className="min-w-0 truncate font-medium text-ink">{group.siteName}</span>
                  <span className="min-w-0 flex-1 truncate font-mono text-[10px] text-ink-faint">
                    {group.host}
                  </span>
                  <span className="rounded-full bg-brand/15 px-1.5 py-0.5 font-mono text-[10px] text-brand">
                    {group.sessions.length}
                  </span>
                </button>
                {!isCollapsed && (
                  <div className="flex flex-col gap-1.5 p-2">
                    {group.sessions.map((session) => (
                      <SessionRow
                        key={session.id}
                        session={session}
                        current={session.id === currentId}
                        selected={session.id === selectedSessionId}
                        busy={busy === true}
                        query={query}
                        onOpen={onOpen}
                        onRemove={() => queueDelete(session)}
                        onRename={onRename}
                        onPin={onPin}
                        onUpdateTaxonomy={onUpdateTaxonomy}
                      />
                    ))}
                  </div>
                )}
              </div>
            );
          })
        ) : (
          filtered.map((session) => (
            <SessionRow
              key={session.id}
              session={session}
              current={session.id === currentId}
              selected={session.id === selectedSessionId}
              busy={busy === true}
              query={query}
              onOpen={onOpen}
              onRemove={() => queueDelete(session)}
              onRename={onRename}
              onPin={onPin}
              onUpdateTaxonomy={onUpdateTaxonomy}
            />
          ))
        )}
      </div>

      {pendingDelete && (
        <div className="sticky right-0 bottom-2 left-0 z-20 mx-3 mb-2 flex items-center gap-2 rounded-xl border border-line-strong bg-surface px-3 py-2 text-xs shadow-lg">
          <span className="min-w-0 flex-1 truncate text-ink-dim">
            Deleted <span className="font-medium text-ink">“{pendingDelete.label}”</span>
          </span>
          <button
            type="button"
            onClick={undoDelete}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-brand/35 bg-brand/12 px-2 py-1 text-[11px] font-semibold text-brand transition-colors hover:bg-brand/20"
          >
            <Undo2 className="size-3" />
            Undo
          </button>
        </div>
      )}
    </div>
  );
}

function FilterChip({
  active,
  disabled,
  title,
  onClick,
  children,
}: {
  active?: boolean;
  disabled?: boolean;
  title?: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      title={title}
      onClick={onClick}
      className={cn(
        'inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] transition-colors disabled:pointer-events-none disabled:opacity-40',
        active
          ? 'border-brand/40 bg-brand/12 font-medium text-brand'
          : 'border-line bg-ground/60 text-ink-dim hover:border-line-strong hover:text-ink',
      )}
    >
      {children}
    </button>
  );
}

function sessionLabel(session: StoredSessionMeta): string {
  return session.title ?? (session.host ? `Conversation on ${session.host}` : 'Untitled conversation');
}

function SessionRow({
  session,
  current,
  selected,
  busy,
  query,
  onOpen,
  onRemove,
  onRename,
  onPin,
  onUpdateTaxonomy,
}: {
  session: StoredSessionMeta;
  current: boolean;
  selected: boolean;
  busy: boolean;
  query: string;
  onOpen: (sessionId: string) => void;
  onRemove: () => void;
  onRename?: (sessionId: string, title: string) => Promise<boolean> | boolean | void;
  onPin?: (sessionId: string) => Promise<boolean> | boolean | void;
  onUpdateTaxonomy?: (
    sessionId: string,
    patch: { category?: SessionCategory; tags?: string[] },
  ) => Promise<void> | void;
}) {
  const label = sessionLabel(session);
  const hosts = hostsOfSession(session);
  const siteName = session.siteName ?? deriveSiteName(session.host) ?? session.host;
  const catDesc = session.category ? categoryDescriptor(session.category) : null;
  const tags = session.tags ?? [];
  const visibleTags = tags.slice(0, 2);
  const extraTagCount = Math.max(0, tags.length - visibleTags.length);
  const sampleUrl = session.url ?? (hosts[0] ? `https://${hosts[0]}/` : undefined);

  const [renaming, setRenaming] = useState(false);
  const [draftTitle, setDraftTitle] = useState(label);
  const [editingTax, setEditingTax] = useState(false);
  const [tagDraft, setTagDraft] = useState('');

  async function commitRename() {
    const cleaned = draftTitle.replace(/\s+/g, ' ').trim();
    if (!cleaned) return;
    if (onRename) await onRename(session.id, draftTitle);
    setRenaming(false);
  }

  async function addTag() {
    if (!onUpdateTaxonomy) return;
    const next = normalizeTags([...tags, tagDraft]);
    setTagDraft('');
    await onUpdateTaxonomy(session.id, { tags: next });
  }

  return (
    <div
      className={cn(
        'group flex min-w-0 flex-col rounded-xl border px-2.5 py-2 text-xs transition-colors',
        current || selected
          ? 'border-brand/40 bg-brand/8'
          : session.pinned
            ? 'border-amber/30 bg-amber/5 hover:border-amber/50'
            : 'border-line bg-ground/40 hover:border-line-strong',
      )}
    >
      <div className="flex min-w-0 items-start gap-2">
        <span className="mt-0.5 shrink-0">
          <SiteFavicon url={sampleUrl} current={current} />
        </span>

        <div className="min-w-0 flex-1">
          {renaming ? (
            <div className="flex items-center gap-1">
              <Input
                value={draftTitle}
                autoFocus
                maxLength={MAX_SESSION_TITLE_CHARS}
                onChange={(e) => setDraftTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setDraftTitle(label);
                    setRenaming(false);
                  } else if (e.key === 'Enter') {
                    e.preventDefault();
                    void commitRename();
                  }
                }}
                aria-label="Conversation title"
                className="h-7 text-xs"
              />
              <button
                type="button"
                onClick={() => void commitRename()}
                aria-label="Save title"
                className="shrink-0 rounded-full p-1 text-lime hover:bg-surface"
              >
                <Check className="size-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setDraftTitle(label);
                  setRenaming(false);
                }}
                aria-label="Cancel rename"
                className="shrink-0 rounded-full p-1 text-ink-faint hover:bg-surface hover:text-ink"
              >
                <X className="size-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => onOpen(session.id)}
              disabled={busy}
              className="flex w-full min-w-0 flex-col text-left disabled:opacity-50"
              title={hosts.join(', ') || session.url}
            >
              <span className="flex min-w-0 items-center gap-1.5">
                {session.pinned && <Pin className="size-3 shrink-0 text-amber" />}
                <span className="truncate font-medium text-ink">
                  <Highlighted text={label} query={query} />
                </span>
                {current && <Badge>open</Badge>}
              </span>

              {(siteName || catDesc || visibleTags.length > 0) && (
                <span className="mt-1 flex min-w-0 flex-wrap items-center gap-1">
                  {siteName && (
                    <span className="truncate font-mono text-[10px] text-ink-dim">
                      <Highlighted text={siteName} query={query} />
                    </span>
                  )}
                  {catDesc && (
                    <span
                      className={cn(
                        'inline-flex items-center rounded-full border px-1.5 py-0 text-[9px] font-medium',
                        catDesc.badgeClass,
                      )}
                    >
                      {catDesc.label}
                    </span>
                  )}
                  {visibleTags.map((tag) => (
                    <span
                      key={tag}
                      className="inline-flex items-center rounded-full border border-line bg-surface/70 px-1.5 py-0 font-mono text-[9px] text-ink-dim"
                    >
                      #<Highlighted text={tag} query={query} />
                    </span>
                  ))}
                  {extraTagCount > 0 && (
                    <span className="font-mono text-[9px] text-ink-faint">+{extraTagCount}</span>
                  )}
                </span>
              )}

              <span className="mt-1 flex min-w-0 items-center gap-1 truncate text-[11px] text-ink-faint">
                {isNaming(session) && !session.title ? (
                  <>
                    <Loader2 className="size-3 animate-spin" /> Naming…
                  </>
                ) : (
                  <>
                    {session.turns} {session.turns === 1 ? 'message' : 'messages'} · {formatWhen(session.updatedAt)}
                    {hosts.length > 1 && ` · +${hosts.length - 1} site${hosts.length > 2 ? 's' : ''}`}
                  </>
                )}
              </span>
            </button>
          )}
        </div>

        <div className="mt-0.5 flex shrink-0 items-center gap-0.5">
          <button
            type="button"
            onClick={() => void onPin?.(session.id)}
            aria-label={session.pinned ? `Unpin ${label}` : `Pin ${label}`}
            title={session.pinned ? 'Unpin conversation' : 'Pin conversation'}
            className={cn(
              'rounded-full p-1 transition-colors hover:bg-surface',
              session.pinned ? 'text-amber' : 'text-ink-faint hover:text-ink',
            )}
          >
            <Pin className="size-3" />
          </button>
          <button
            type="button"
            onClick={() => {
              setDraftTitle(label);
              setRenaming(true);
            }}
            aria-label={`Rename ${label}`}
            title="Rename conversation"
            className="rounded-full p-1 text-ink-faint transition-colors hover:bg-surface hover:text-ink"
          >
            <Pencil className="size-3" />
          </button>
          <button
            type="button"
            onClick={() => setEditingTax((open) => !open)}
            aria-label={`Categorize ${label}`}
            title="Category & tags"
            className={cn(
              'rounded-full p-1 transition-colors hover:bg-surface',
              editingTax ? 'text-brand' : 'text-ink-faint hover:text-ink',
            )}
          >
            <Tag className="size-3" />
          </button>
          <button
            type="button"
            onClick={onRemove}
            aria-label={`Delete ${label}`}
            title="Delete conversation"
            className="rounded-full p-1 text-ink-faint transition-colors hover:bg-surface hover:text-ink"
          >
            <X className="size-3" />
          </button>
        </div>
      </div>

      {editingTax && (
        <div className="mt-2 flex flex-col gap-2 border-t border-line pt-2">
          <div className="flex flex-wrap gap-1">
            {SESSION_CATEGORIES.map((cat) => {
              const active = (session.category ?? 'general') === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => void onUpdateTaxonomy?.(session.id, { category: cat.id })}
                  className={cn(
                    'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium transition-colors',
                    active ? cat.badgeClass : 'border-line bg-ground/60 text-ink-dim hover:border-line-strong',
                  )}
                >
                  <FolderKanban className="size-2.5" />
                  {cat.label}
                </button>
              );
            })}
          </div>
          <div className="flex flex-wrap items-center gap-1">
            {tags.map((tag) => (
              <span
                key={tag}
                className="inline-flex items-center gap-1 rounded-full border border-line bg-surface px-2 py-0.5 font-mono text-[10px] text-ink-dim"
              >
                #{tag}
                <button
                  type="button"
                  aria-label={`Remove tag ${tag}`}
                  onClick={() =>
                    void onUpdateTaxonomy?.(session.id, { tags: tags.filter((t) => t !== tag) })
                  }
                  className="text-ink-faint hover:text-ink"
                >
                  <X className="size-2.5" />
                </button>
              </span>
            ))}
            {tags.length < MAX_TAGS_PER_SESSION && (
              <div className="flex min-w-0 flex-1 items-center gap-1">
                <Input
                  value={tagDraft}
                  maxLength={MAX_TAG_LENGTH}
                  onChange={(e) => setTagDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void addTag();
                    }
                  }}
                  placeholder="Add tag…"
                  aria-label="Add tag"
                  className="h-6 min-w-20 flex-1 px-2 text-[11px]"
                />
                <button
                  type="button"
                  onClick={() => void addTag()}
                  aria-label="Confirm add tag"
                  className="inline-flex h-6 items-center gap-0.5 rounded-md border border-line-strong bg-surface px-1.5 text-[10px] text-ink-dim hover:text-ink"
                >
                  <Plus className="size-3" />
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function Highlighted({ text, query }: { text: string; query: string }) {
  const segments = useMemo(() => splitHighlight(text, query), [text, query]);
  return (
    <>
      {segments.map((seg, i) =>
        seg.match ? (
          <mark key={i} className="rounded bg-brand/25 px-0.5 text-ink">
            {seg.text}
          </mark>
        ) : (
          <span key={i}>{seg.text}</span>
        ),
      )}
    </>
  );
}

function SiteFavicon({ url, current }: { url?: string; current?: boolean }) {
  const [broken, setBroken] = useState(false);
  useEffect(() => {
    setBroken(false);
  }, [url]);
  const icon = useMemo(() => {
    try {
      return faviconOf(url);
    } catch {
      return undefined;
    }
  }, [url]);
  if (!icon || broken) {
    return <MessagesSquare className={cn('size-3.5 shrink-0', current ? 'text-brand' : 'text-ink-faint')} />;
  }
  return <img src={icon} alt="" className="size-4 shrink-0 rounded-sm" onError={() => setBroken(true)} />;
}
