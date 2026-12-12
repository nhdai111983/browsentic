export { escapeRegex, foldForHighlight, foldVietnamese, normalizeHost, rootDomainOf } from './normalize';
export {
  enrichSessionFields,
  type EnrichSessionInput,
  type EnrichedSessionFields,
} from './enrich';
export {
  MAX_PREVIEW_CHARS,
  MAX_SITE_NAME_CHARS,
  buildSessionPreview,
  collectSessionHosts,
  deriveSiteName,
  expandAliases,
  type PreviewMessageLike,
} from './site-name';
export {
  MAX_TAGS_PER_SESSION,
  MAX_TAG_LENGTH,
  SESSION_CATEGORIES,
  SESSION_CATEGORY_IDS,
  categoryDescriptor,
  classifySessionRule,
  isSessionCategory,
  normalizeTags,
  type CategoryDescriptor,
  type SessionCategory,
} from './taxonomy';
export {
  extractCategoryFacets,
  extractWebsiteFacets,
  filterAndRankSessions,
  groupSessionsByWebsite,
  hostsOfSession,
  sessionMatchesHost,
  splitHighlight,
  type CategoryFacet,
  type HighlightSegment,
  type SessionFilterOptions,
  type WebsiteFacet,
  type WebsiteSessionGroup,
} from './search';
