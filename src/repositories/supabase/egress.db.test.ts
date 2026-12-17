// Egress round (Dec 2026), against a REAL Postgres: runs only where CAMP_TEST_DATABASE_URL names a throwaway LOCAL
// database with the migrations applied (it writes and deletes rows). Fictional names only.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import postgres from 'postgres';
import { PG_ARRAY_TYPES, parsePgArray, toPgArray } from './pg-arrays';
import { SupabasePersonRepository, toPerson } from './supabase.people';
import { SupabaseSettingsRepository } from './supabase.settings';

describe('pg arrays', () => {
  it('round-trips the awkward values; undefined is refused', () => {
    const xs = ['plain', 'a,b', 'say "hi"', 'back\\slash', '{curly}', '', 'NULL', 'two\nlines', null];
    expect(parsePgArray(toPgArray(xs) as string)).toEqual(xs);
    expect(parsePgArray('{}')).toEqual([]);
    expect(parsePgArray('{7,8,NULL}')).toEqual(['7', '8', null]);
    expect(() => toPgArray([undefined])).toThrow('UNDEFINED_VALUE');
  });
});

const url = process.env['CAMP_TEST_DATABASE_URL'];
if (url && !['127.0.0.1', 'localhost'].includes(new URL(url).hostname)) throw new Error('CAMP_TEST_DATABASE_URL must be a local throwaway database');

describe.skipIf(!url)('real Postgres', () => {
  type Sql = ReturnType<typeof postgres>;
  const sent: string[] = [];
  const open = (debug = false): Sql => postgres(url!, { max: 3, prepare: false, fetch_types: false, types: PG_ARRAY_TYPES, onnotice: () => {},
    ...(debug ? { debug: (_c: number, q: string) => { sent.push(q); } } : {}) }) as unknown as Sql;
  let sql: Sql, other: Sql, repo: SupabasePersonRepository;
  const downloads = (f: () => Promise<unknown>) => { sent.length = 0; return f().then(() => sent.filter((q) => /select \*/.test(q)).length); };
  /** What the old code did: one plain query per table, ordered by the database. */
  const plain = async () => {
    const h = await other`select * from check_in_history order by timestamp, id`, s = await other`select * from sign_out_history order by timestamp, id`;
    return (await other`select * from people order by last_name, first_name, id collate "C"`).map((r) => toPerson(r,
      h.filter((x) => x['person_id'] === r['id']).map((x) => ({ id: x['id'], sessionId: x['session_id'], sessionLabel: x['session_label'],
        type: x['type'], leaderId: x['leader_id'], timestamp: (x['timestamp'] as Date).toISOString() }) as never),
      s.filter((x) => x['person_id'] === r['id']).map((x) => x['id'] as never)));
  };
  const shape = (ps: { id: string; checkInHistory: { id: string }[]; signOutHistory: unknown[] }[]) =>
    ps.map((p) => [p.id, p.checkInHistory.map((e) => e.id), p.signOutHistory.map((e) => (e as { id?: string }).id ?? e)]);

  beforeAll(async () => {
    sql = open(true); other = open(); repo = new SupabasePersonRepository(sql);
    await other`delete from people`;
    const last = ['Sample', 'sample', 'O\'Dummyton', 'ODummyton', 'Codeman-Sample', 'Codeman Sample', 'CodemanSample', 'de Sample', 'Désample', 'Desample', 'Zample', 'Ångsample', 'van der Codeman', 'VanCodeman', 'Sample 2', 'Sample 10', '(Sample)'];
    const first = ['Ann', 'ann', 'Anne-Marie', 'Anne Marie', 'Annemarie', 'Élodie', 'Elodie', 'Zed', 'J.', 'J', 'J R'];
    const rows = last.flatMap((l, i) => first.map((f, j) => ({ id: `p-${(i * 31 + j * 17) % 997}-${i}-${j}`, first_name: f, last_name: l, gender: 'other',
      church_name: 'Sample Church', zone: i % 2 ? 'red' : 'blue', elvanto_meta: other.json({ k: i }), invoice_numbers: ['INV,1', `${j}`] })));
    await other`insert into people ${other(rows)}`;
    await other`insert into check_in_history (id, person_id, session_id, session_label, type, leader_id, timestamp)
      select p.id || '-' || g, p.id, 'd1-am', 'Day 1 AM', case g % 2 when 0 then 'in' else 'out' end, 'l1', '2026-09-28T00:00:00Z'::timestamptz + (g / 2) * interval '1 minute'
      from people p, generate_series(1, 5) g`;
    await other`insert into sign_out_history (id, person_id, type, leader_name, author_id) select 's-' || id, id, 'out', 'Sample Leader', 'l1' from people`;
  });
  afterAll(async () => { await other`delete from people`; await Promise.all([sql.end(), other.end()]); });

  it('findAll gives what the plain queries give: same people, same order (ICU names), same histories', async () => {
    const [got, want] = [await repo.findAll(), await plain()];
    expect(shape(got)).toEqual(shape(want));
    const strip = (p: object) => ({ ...p, signOutHistory: 0 });
    expect(got.map(strip)).toEqual(want.map(strip));
  });
  it('unchanged: nothing downloaded. One check-in by another server: seen at once, and only its bucket is downloaded', async () => {
    expect(await downloads(() => repo.findAll())).toBe(0);
    const id = (await repo.findAll())[40]!.id;
    await other`insert into check_in_history (id, person_id, session_id, session_label, type, leader_id) values ('new', ${id}, 'd2-am', 'Day 2 AM', 'in', 'l1')`;
    await other`update people set at_camp = true where id = ${id}`;
    const p = (await repo.findAll()).find((x) => x.id === id)!;
    expect([p.atCamp, p.checkInHistory.at(-1)!.id]).toEqual([true, 'new']);
    expect(sent.filter((q) => /select \*/.test(q))).toHaveLength(2); // people and check_in_history, not sign_out_history
    expect(shape(await repo.findAll())).toEqual(shape(await plain()));
  });
  it('church, zone and search filter the held copy; a cold server reads just the church', async () => {
    const cold = new SupabasePersonRepository(open(true));
    expect((await cold.findByZone('red')).map((p) => p.id)).toHaveLength((await repo.findByZone('red')).length);
    expect((await repo.findByZone('red')).every((p) => p.zone === 'red')).toBe(true);
    expect(await repo.findByChurch('unallocated')).toHaveLength((await repo.findAll()).filter((p) => p.churchId === 'unallocated').length);
    expect((await repo.search('anne dummyton')).map((p) => `${p.firstName} ${p.lastName}`)).toContain('Anne-Marie O\'Dummyton');
  });
  it('changing a returned person never changes the next read', async () => {
    const p = (await repo.findAll())[0]!;
    (p.elvantoMeta as unknown as { k: unknown }).k = 'mutated'; p.invoiceNumbers!.push('x'); p.checkInHistory.length = 0;
    const q = (await repo.findAll())[0]!;
    expect([(q.elvantoMeta as unknown as { k: unknown }).k, q.invoiceNumbers!.length, q.checkInHistory.length]).toEqual([expect.any(Number), 2, 5]);
  });
  it('a delete (histories cascade) and a wipe show on the next read', async () => {
    const before = (await repo.findAll()).length;
    await other`delete from people where id = ${(await repo.findAll())[3]!.id}`;
    expect(await repo.findAll()).toHaveLength(before - 1);
    expect(shape(await repo.findAll())).toEqual(shape(await plain()));
    await repo.deleteAll();
    expect(await repo.findAll()).toEqual([]);
  });

  it('settings: the 5-minute read never carries the map; the map is downloaded once per version; a patch keeps it', async () => {
    await other`delete from settings`;
    await other`insert into settings (id, camp_name, year, start_date, end_date, timezone, check_in_days, site_map_image)
      values ('settings', 'Sample Camp', 2026, '2026-09-28', '2026-10-01', 'Australia/Brisbane', ${['2026-09-28', '2026-09-29']}, 'data:image/png;base64,AAAA')`;
    const s = new SupabaseSettingsRepository(sql);
    sent.length = 0;
    const lean = (await s.getSingleton())!;
    expect(sent.join()).not.toMatch(/site_map_image|\*/);
    expect('siteMapImage' in lean).toBe(false);
    expect(lean.checkInDays).toEqual(['2026-09-28', '2026-09-29']);
    const { siteMapImage, ...rest } = (await s.patchSingleton({ campName: 'Sample Camp 2', checkInDays: ['2026-09-30'] }));
    expect(siteMapImage).toBe('data:image/png;base64,AAAA');
    expect(await s.getSingleton()).toEqual(rest);
    const maps = () => sent.filter((q) => /site_map_image as image/.test(q)).length;
    expect([await s.getSiteMapImage(), await s.getSiteMapImage(), maps()]).toEqual(['data:image/png;base64,AAAA', 'data:image/png;base64,AAAA', 1]);
    await other`update settings set site_map_image = 'data:image/png;base64,BBBB'`;
    expect([await s.getSiteMapImage(), maps()]).toEqual(['data:image/png;base64,BBBB', 2]);
    await other`update settings set site_map_image = null`;
    expect(await s.getSiteMapImage()).toBeNull();
    await other`delete from settings`;
  });

  it('every array column in the schema has a registered type', async () => {
    const cols = await other`select distinct a.atttypid::int as typ from pg_attribute a join pg_class c on c.oid = a.attrelid
      join pg_namespace n on n.oid = c.relnamespace join pg_type t on t.oid = a.atttypid
      where n.nspname = 'public' and c.relkind = 'r' and t.typcategory = 'A' and not a.attisdropped`;
    const known = Object.values(PG_ARRAY_TYPES).map((t) => t.to);
    expect(cols.filter((c) => !known.includes(c['typ'] as number))).toEqual([]);
  });
});
