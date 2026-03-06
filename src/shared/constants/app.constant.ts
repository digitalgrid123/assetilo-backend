/**
 * Application-wide Constants
 * Centralized constants used across multiple modules
 */

/**
 * GLOBAL_SITE_ID: Special marker for "global" context (not scoped to a site)
 * Used in chat sessions, insights, and other context-specific operations
 *
 * Using -1 instead of null for better type safety and clarity:
 * - null normally means "no value" / "missing data"
 * - -1 explicitly means "global context"
 * - Prevents confusion with optional fields
 */
export const GLOBAL_SITE_ID = -1;

/**
 * Rate limiting constants
 */
export const RATE_LIMIT = {
  CHAT_PER_HOUR: 100,
  CACHE_TTL_SECONDS: 3600,
};

/**
 * Pagination constraints
 */
export const PAGINATION = {
  DEFAULT_PAGE: 1,
  DEFAULT_LIMIT: 10,
  MAX_LIMIT: 100,
  MIN_PAGE: 1,
  MIN_LIMIT: 1,
};

/**
 * Cache TTLs (in seconds)
 */
export const CACHE_TTL = {
  SHORT: 300, // 5 minutes
  MEDIUM: 900, // 15 minutes
  LONG: 3600, // 1 hour
  EXTRA_LONG: 86400, // 1 day
};

/**
 * Cron job intervals
 */
export const CRON_INTERVALS = {
  AGENT_CHECK: '*/15 * * * *', // Every 15 minutes
};

/**
 * Asset tag generation constraints
 */
export const ASSET_TAG = {
  MAX_RETRIES: 100,
  PREFIX_LENGTH: 3,
};
