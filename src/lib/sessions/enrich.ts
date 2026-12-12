import { buildSessionPreview, collectSessionHosts, deriveSiteName, type PreviewMessageLike } from './site-name';
import { classifySessionRule, type SessionCategory } from './taxonomy';

export interface EnrichSessionInput {
  tabUrls?: readonly (string | undefined)[];
  primaryHost?: string;
  primaryUrl?: string;
  storedHosts?: readonly string[];
  storedCategory?: SessionCategory;
  categoryLocked?: boolean;
  title?: string;
  items: readonly PreviewMessageLike[];
  isBlocked?: (url: string) => boolean;
}

export interface EnrichedSessionFields {
  hosts?: string[];
  siteName?: string;
  category: SessionCategory;
  preview?: string;
}

/** Computes multi-tab hosts[], friendly siteName, secret-scrubbed preview, and 0ms rule category. */
export function enrichSessionFields(input: EnrichSessionInput): EnrichedSessionFields {
  const primaryBlocked = Boolean(
    (input.primaryUrl && input.isBlocked?.(input.primaryUrl)) ||
      (input.primaryHost && input.isBlocked?.(`https://${input.primaryHost}/`)),
  );
  const safePrimaryUrl = primaryBlocked ? undefined : input.primaryUrl;
  const safePrimaryHost = primaryBlocked ? undefined : input.primaryHost;

  const hosts = collectSessionHosts(
    [safePrimaryUrl, safePrimaryHost, ...(input.tabUrls ?? []), ...(input.storedHosts ?? [])],
    input.isBlocked,
  );
  const primarySafeHost = safePrimaryHost ?? hosts[0];
  const siteName = deriveSiteName(hosts[0] ?? safePrimaryUrl ?? safePrimaryHost);
  const preview = buildSessionPreview(input.items);
  const category =
    input.categoryLocked && input.storedCategory
      ? input.storedCategory
      : classifySessionRule({
          host: primarySafeHost,
          hosts,
          title: input.title,
          preview,
        });

  return {
    ...(hosts.length ? { hosts } : {}),
    ...(siteName ? { siteName } : {}),
    category,
    ...(preview ? { preview } : {}),
  };
}
