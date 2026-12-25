/**
 * Optional TLS for the MySQL connection.
 *
 * Hosted MySQL providers (Aiven, TiDB Cloud, PlanetScale, ...) require TLS.
 * - DB_SSL=true            enable TLS, verifying the server against system CAs
 * - DB_SSL_CA=<PEM text>   provider CA certificate (needed for Aiven); "\n" escapes are accepted
 * - DB_SSL_REJECT_UNAUTHORIZED=false  skip certificate verification (not recommended)
 * Unset DB_SSL keeps the previous behaviour (no TLS), so local/VPS setups are unchanged.
 */
export function buildDbSsl():
  | { ca?: string; rejectUnauthorized: boolean }
  | undefined {
  if (process.env.DB_SSL !== 'true') return undefined;
  const ca = process.env.DB_SSL_CA?.replace(/\\n/g, '\n');
  return {
    ...(ca ? { ca } : {}),
    rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== 'false',
  };
}
