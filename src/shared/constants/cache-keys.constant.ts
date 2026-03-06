/**
 * Centralized Cache Key Management
 * Ensures consistent cache key naming across the application
 */

export const CHAT_CACHE_KEYS = {
  SESSION: (sessionId: number) => `chat:session:${sessionId}`,
  SESSION_LIST: (
    userId: number,
    siteId: number,
    page?: number,
    limit?: number,
  ) =>
    `chat:sessions:user:${userId}:site:${siteId}:${page || '*'}:${limit || '*'}`,
  MESSAGE: (messageId: number) => `chat:message:${messageId}`,
  MESSAGE_LIST: (sessionId: number, page?: number, limit?: number) =>
    `chat:messages:session:${sessionId}:${page || '*'}:${limit || '*'}`,
  USER_CONTEXT: (userId: number, siteId: number) =>
    `chat:context:user:${userId}:site:${siteId}`,
  ASSET_NAMES: (siteId: number) => `chat:asset:names:${siteId}`,
  LAST_INSIGHT: (assetId: number) => `chat:insight:${assetId}`,
};

export const AGENT_CACHE_KEYS = {
  ALERT: (alertId: number) => `agent:alert:${alertId}`,
  // Site-scoped keys
  ALERT_LIST: (
    siteId: number,
    page?: number,
    limit?: number,
    filterHash?: string,
  ) =>
    `agent:alerts:site:${siteId}:${page || '*'}:${limit || '*'}:${filterHash || '*'}`,
  AGENT_STATUS: (agentType: string, siteId: number) =>
    `agent:status:${agentType}:${siteId}`,
  LAST_RUN: (agentType: string, siteId: number) =>
    `agent:lastrun:${agentType}:${siteId}`,
  // Global / org-scoped keys
  ALERT_LIST_GLOBAL: (
    organizationId: number,
    page?: number,
    limit?: number,
    filterHash?: string,
  ) =>
    `agent:alerts:org:${organizationId}:${page || '*'}:${limit || '*'}:${filterHash || '*'}`,
  AGENT_STATUS_GLOBAL: (agentType: string, organizationId: number) =>
    `agent:status:global:${agentType}:${organizationId}`,
  LAST_RUN_GLOBAL: (agentType: string, organizationId: number) =>
    `agent:lastrun:global:${agentType}:${organizationId}`,
};

export const RATE_LIMIT_KEYS = {
  CHAT_USER: (userId: number) => `ratelimit:chat:user:${userId}`,
  AGENT_SITE: (siteId: number) => `ratelimit:agent:site:${siteId}`,
};
