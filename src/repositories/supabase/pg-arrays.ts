// postgres.js downloads the whole pg_type list (about 9 KB) on EVERY new connection just to learn the array types.
// `fetch_types: false` skips that, so the array types this app uses are registered here instead. A new array column type
// needs a line below (egress.db.test.ts checks the real schema against this list; it needs a local Postgres).
// ponytail: one-dimensional arrays only; nothing here stores nested ones.

export function parsePgArray(x: string): (string | null)[] {
  return [...x.slice(1, -1).matchAll(/"((?:[^"\\]|\\.)*)"|([^,]+)/gs)]
    .map((m) => (m[1] !== undefined ? m[1].replace(/\\(.)/gs, '$1') : m[2] === 'NULL' ? null : m[2]!));
}
export function toPgArray(xs: unknown): unknown {
  if (!Array.isArray(xs)) return xs;
  return `{${xs.map((x) => {
    if (x === undefined) throw new Error('UNDEFINED_VALUE: undefined is not allowed in an array parameter');
    return x === null ? 'NULL' : `"${String(x).replace(/[\\"]/g, '\\$&')}"`;
  }).join(',')}}`;
}

const type = (oid: number, parse: (x: string) => unknown) => ({ to: oid, from: [oid], serialize: toPgArray, parse });
export const PG_ARRAY_TYPES = {
  textArray: type(1009, parsePgArray),
  uuidArray: type(2951, parsePgArray),
  int4Array: type(1007, (x) => parsePgArray(x).map((v) => (v === null ? null : Number(v)))),
};
