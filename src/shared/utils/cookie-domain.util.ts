/**
 * Domain used for auth / CSRF cookies in production.
 *
 * - Unset: `.assetilo.com` (shares cookies between assetilo.com and api.assetilo.com).
 * - COOKIE_DOMAIN=none: host-only cookies. Use this when the frontend proxies
 *   /api to the backend (e.g. on a free *.vercel.app address), so the cookies
 *   belong to the frontend's own address.
 * - Any other value is used as-is (e.g. `.example.com`).
 */
export function getCookieDomain(): string | undefined {
  if (process.env.NODE_ENV !== 'production') return undefined;
  const value = process.env.COOKIE_DOMAIN;
  if (value === undefined) return '.assetilo.com';
  const trimmed = value.trim();
  if (trimmed === '' || trimmed.toLowerCase() === 'none') return undefined;
  return trimmed;
}
