import type { SqlClient } from './client';

// Egress (Dec 2026): a whole-table read asks "has anything changed?" first and downloads only what did. Rows are grouped
// into 64 buckets by `key`, so one check-in re-downloads about 1/64 of the table instead of all 2.5 MB of it.
// The fingerprint covers every row version (ctid + xmin), so ANY writer (another instance, an import, the SQL editor)
// changes it, and the result is as fresh as a plain read. Rows are held as they came from the database: encrypted
// columns stay encrypted in memory.
//
// ⚠️ For lists only. A check-in or sign-out decides on rows locked inside its own transaction and must never read here.

type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
type Fragment = import('postgres').PendingQuery<any>; // eslint-disable-line @typescript-eslint/no-explicit-any
type Entry = { v: string; buckets: Map<number, { v: string; rows: readonly Row[] }> };
type Store = { held: Map<string, Entry>; loading: Map<string, Promise<Entry>> };
const stores = new WeakMap<object, Store>(); // one per client
const storeOf = (sql: SqlClient): Store => stores.get(sql) ?? stores.set(sql, { held: new Map(), loading: new Map() }).get(sql)!;

/** Has this instance downloaded `table` yet? A filtered read goes straight to the database until it has. */
export const isHeld = (sql: SqlClient, table: string): boolean => storeOf(sql).held.has(table);

/**
 * All rows of `table`. Rows with the same `key` value stay together, in `order`; across keys the order is undefined.
 * Every fingerprint is read BEFORE the rows it labels, so a write landing in between causes one more download next time,
 * never a stale hit. The rows are shared between callers: treat them as read-only.
 */
export async function cachedRows(sql: SqlClient, table: string, key: string, order = sql``): Promise<readonly Row[]> {
  const s = storeOf(sql);
  const version = sql`count(*)::text || ':' || coalesce(sum(hashtidextended(ctid, xmin::text::bigint)), 0)::text`;
  const [f] = await sql`select ${version} as v from ${sql(table)}`;
  const v = f!['v'] as string;
  let e = s.held.get(table);
  if (!e || e.v !== v) {
    const k = `${table}|${v}`; // callers that saw the same state share one download
    let p = s.loading.get(k);
    if (!p) {
      p = load(sql, table, key, order, version, v, e).then((n) => { s.held.set(table, n); return n; }).finally(() => s.loading.delete(k));
      s.loading.set(k, p);
    }
    e = await p;
  }
  return [...e.buckets.values()].flatMap((b) => b.rows);
}

async function load(sql: SqlClient, table: string, key: string, order: Fragment, version: Fragment, v: string, old?: Entry): Promise<Entry> {
  const bucket = sql`(hashtext(${sql(key)}) & 63)`;
  const now = await sql`select ${bucket} as b, ${version} as v from ${sql(table)} group by 1`;
  const buckets: Entry['buckets'] = new Map();
  const changed: number[] = [];
  for (const r of now) {
    const had = old?.buckets.get(r['b'] as number);
    if (had && had.v === r['v']) buckets.set(r['b'] as number, had);
    else { changed.push(r['b'] as number); buckets.set(r['b'] as number, { v: r['v'] as string, rows: [] }); }
  }
  if (changed.length) {
    const rows = await sql`select *, ${bucket} as _b from ${sql(table)} where ${bucket} in ${sql(changed)} ${order}`;
    for (const { _b, ...r } of rows as Iterable<Row>) (buckets.get(_b)!.rows as Row[]).push(r);
  }
  return { v, buckets };
}
