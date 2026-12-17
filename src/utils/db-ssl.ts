/**
 * Every database connection is encrypted, except to a Postgres on this machine (tests; it has no certificate).
 * 'require' encrypts but does not check who answers: Supabase signs with its own CA, which Node does not know.
 * A server that can't encrypt is refused, never spoken to in the clear.
 */
export function dbSsl(url: string): 'require' | false {
  try { return /^(localhost|127\.0\.0\.1|\[::1\])$/.test(new URL(url).hostname) ? false : 'require'; } catch { return 'require'; }
}
