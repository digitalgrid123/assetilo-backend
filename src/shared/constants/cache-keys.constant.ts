/**
 * Centralized Cache Key Management
 * Ensures consistent cache key naming across the application
 */

export const CHAT_CACHE_KEYS = {
  SESSION: (sessionId: number) => `chat:session:${sessionId}`,

  /** Exact key for a specific paginated page — use for GET/SET */
  SESSION_LIST: (
    userId: number,
    organizationId: number,
    siteId: number,
    page: number,
    limit: number,
  ) =>
    `chat:sessions:user:${userId}:org:${organizationId}:site:${siteId}:p${page}:l${limit}`,

  /** Prefix for delPattern() — busts all pages for this user+site */
  SESSION_LIST_PREFIX: (
    userId: number,
    organizationId: number,
    siteId: number,
  ) => `chat:sessions:user:${userId}:org:${organizationId}:site:${siteId}:`,

  MESSAGE: (messageId: number) => `chat:message:${messageId}`,

  /** Exact key for a specific paginated page — use for GET/SET */
  MESSAGE_LIST: (
    sessionId: number,
    organizationId: number,
    siteId: number,
    page: number,
    limit: number,
  ) =>
    `chat:messages:session:${sessionId}:org:${organizationId}:site:${siteId}:p${page}:l${limit}`,

  /** Prefix for delPattern() — busts all pages for this session */
  MESSAGE_LIST_PREFIX: (
    sessionId: number,
    organizationId: number,
    siteId: number,
  ) =>
    `chat:messages:session:${sessionId}:org:${organizationId}:site:${siteId}:`,

  USER_CONTEXT: (userId: number, organizationId: number, siteId: number) =>
    `chat:context:user:${userId}:org:${organizationId}:site:${siteId}`,

  ASSET_NAMES: (siteId: number) => `chat:asset:names:${siteId}`,

  LAST_INSIGHT: (assetId: number) => `chat:insight:${assetId}`,
};

export const AGENT_CACHE_KEYS = {
  ALERT: (alertId: number) => `agent:alert:${alertId}`,

  /** Exact key for a specific paginated + filtered page — use for GET/SET */
  ALERT_LIST: (
    siteId: number,
    page: number,
    limit: number,
    filterHash: string,
  ) => `agent:alerts:site:${siteId}:p${page}:l${limit}:f${filterHash}`,

  /** Prefix for delPattern() — busts all alert list pages for this site */
  ALERT_LIST_PREFIX: (siteId: number) => `agent:alerts:site:${siteId}:`,

  AGENT_STATUS: (agentType: string, siteId: number) =>
    `agent:status:${agentType}:${siteId}`,

  LAST_RUN: (agentType: string, siteId: number) =>
    `agent:lastrun:${agentType}:${siteId}`,

  /** Exact key for a specific paginated + filtered page (global/org scope) */
  ALERT_LIST_GLOBAL: (
    organizationId: number,
    page: number,
    limit: number,
    filterHash: string,
  ) => `agent:alerts:org:${organizationId}:p${page}:l${limit}:f${filterHash}`,

  /** Prefix for delPattern() — busts all global alert list pages for this org */
  ALERT_LIST_GLOBAL_PREFIX: (organizationId: number) =>
    `agent:alerts:org:${organizationId}:`,

  AGENT_STATUS_GLOBAL: (agentType: string, organizationId: number) =>
    `agent:status:global:${agentType}:${organizationId}`,

  LAST_RUN_GLOBAL: (agentType: string, organizationId: number) =>
    `agent:lastrun:global:${agentType}:${organizationId}`,
};

export const RATE_LIMIT_KEYS = {
  CHAT_USER: (userId: number) => `ratelimit:chat:user:${userId}`,
  AGENT_SITE: (siteId: number) => `ratelimit:agent:site:${siteId}`,
};
