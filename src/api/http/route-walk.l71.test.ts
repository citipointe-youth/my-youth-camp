import { describe, it, expect, beforeAll } from 'vitest';
import { buildContainer, type Container } from '../../container';
import { seedAll } from '../../data/seed';
import { env } from '../../config/env';
import { isAppError } from '../../core/errors/app-error';
import type { Actor } from '../../core/entities/user';
import type { Person } from '../../core/entities/person';
import { buildRoutes } from './router';
import type { HttpRequest } from './types';

/**
 * L7.1 walk test. Every non-GET route in router.ts is driven as every role (handler called directly,
 * memory persistence). A role "passes" a route when the answer is not a 403: it got past the role
 * check, even if it then stopped at a 400 or 404. The expected set per route is the table below.
 * A new non-GET route with no row fails, and so does a row whose route is gone.
 *
 * The table follows the camp's own rulings, not the YS rule: D-5 (a zone leader may file an
 * incident against another zone) and D-8 (a church login is not blocked from overrides, cancel,
 * refund or money fields). Letters: A admin, D director, Z zone leader, C church, F first aid, P prayer.
 */
if (env.PERSISTENCE !== 'memory' || env.DATABASE_URL) {
  throw new Error('route-walk.l71.test.ts must run with PERSISTENCE=memory and no DATABASE_URL');
}

const LETTER = { A: 'admin', D: 'director', Z: 'zoneLeader', C: 'church', F: 'firstAid', P: 'prayer' } as const;
const ORDER = ['P', 'F', 'C', 'Z', 'D', 'A'] as const; // least privileged first: admin's wipes run last
const ALL = 'ADZCFP';

const TABLE: Record<string, string> = {
  'POST /setup': 'ADZCFP',
  'POST /auth/login': 'ADZCFP',
  'POST /auth/logout': 'ADZCFP',
  'PATCH /settings': 'A',
  'PATCH /settings/discount-tags': 'AD',
  'POST /admin/mode': 'A',
  'POST /admin/defaults': 'A',
  'DELETE /admin/notifications': 'A',
  'POST /admin/test-checkin-warning': 'A',
  'POST /registrants': 'ADC',
  'PATCH /registrants/:id': 'ADC',
  'DELETE /registrants/:id': 'AD',
  'POST /accommodation/classrooms': 'A',
  'PATCH /accommodation/classrooms/:id': 'A',
  'DELETE /accommodation/classrooms/:id': 'A',
  'PATCH /accommodation/allocations': 'AD',
  'POST /accommodation/soft-freeze': 'AD',
  'PATCH /accommodation/per-registration/:churchId': 'AD',
  'POST /campers/:id/reveal-medicare': 'ADZCF',
  'POST /checkin': 'ADZC',
  'POST /attendance/sign-out': 'ADZCF',
  'POST /attendance/sign-in': 'ADZCF',
  'POST /notes': 'ADZC',
  'POST /notifications': 'ADZ',
  'PATCH /notifications/:id': 'AD',
  'DELETE /notifications/:id': 'ADZ',
  'POST /incidents': 'ADZ',
  'DELETE /incidents/:id': 'AD',
  'POST /schedule': 'A',
  'PUT /schedule/day': 'A',
  'PATCH /schedule/:id': 'A',
  'DELETE /schedule/:id': 'A',
  'POST /faq': 'A',
  'PATCH /faq/:id': 'A',
  'DELETE /faq/:id': 'A',
  'POST /devotional': 'A',
  'POST /import/csv': 'AD',
  'POST /import/tickets': 'AD',
  'POST /import/invoices': 'AD',
  'POST /import/batch': 'AD',
  'POST /import/allocate': 'AD',
  'DELETE /import/allocations/:id': 'AD',
  'POST /import/offline-signin': 'AD',
  'POST /accounts/users': 'A',
  'POST /accounts/users/:id/preview': 'A',
  'PATCH /accounts/users/:id': 'A',
  'POST /accounts/users/password': 'A',
  'POST /accounts/me/password': 'ADZCFP',
  'DELETE /accounts/users/:id': 'A',
  'POST /accounts/churches': 'A',
  'POST /accounts/churches/randomize-passwords': 'A',
  'POST /accounts/churches/randomize-church-passwords': 'A',
  'POST /accounts/passwords/import': 'A',
  'POST /accounts/churches/:id/dual-login': 'A',
  'PATCH /accounts/churches/:id/contacts': 'ADC',
  'POST /push/subscribe': 'ADZCFP',
  'DELETE /push/subscribe': 'ADZCFP',
  'POST /push/label': 'ADZCFP',
  'POST /push/test': 'ADZCFP',
  'POST /admin/reset': 'A',
  'POST /admin/reset-logs': 'A',
  'POST /admin/new-year': 'A',
  'PATCH /accounts/churches/:id': 'A',
  'DELETE /accounts/churches/:id': 'A',
};

const PID = 'walk-person-1';
const NOW = '2026-09-01T00:00:00.000Z';
const actorFor = (l: keyof typeof LETTER): Actor => ({
  id: `walk-${l}`, role: LETTER[l], churchId: l === 'C' ? 'pc1' : null, churchName: l === 'C' ? 'Walk Church' : null,
  zone: l === 'C' || l === 'Z' ? 'Yellow' : null, displayName: l,
});
const BODIES: Record<string, unknown> = {
  'POST /admin/mode': { campMode: 'at-camp' },
  'POST /admin/new-year': { year: 2099 },
  'POST /checkin': { camperId: PID, sessionId: '2026-09-28~pm', type: 'in' },
  'POST /attendance/sign-out': { camperId: PID, leaderName: 'W' },
  'POST /attendance/sign-in': { camperId: PID, leaderName: 'W' },
  'POST /notes': { camperId: PID, body: 'walk' },
  'POST /notifications': { scope: 'zone', zone: 'Yellow', title: 'walk', body: 'walk' },
  'PATCH /notifications/:id': { title: 'walk2' },
  'POST /import/offline-signin': { csvData: 'a,b\n1,2' },

};
function fillParams(path: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of path.matchAll(/:(\w+)/g)) {
    const n = m[1]!;
    out[n] = /^(id|camperId)$/.test(n) && /^\/(campers|registrants|notes\/camper|search|accommodation|accounts\/churches)/.test(path)
      ? (path.startsWith('/accounts/churches') || path.startsWith('/accommodation') ? 'pc1' : PID)
      : n === 'churchId' ? 'pc1' : n === 'day' ? '1' : path.startsWith('/notifications') ? 'walk-n' : n === 'sessionId' ? '2026-09-28~pm' : 'walk-unknown-id';
  }
  return out;
}

let c: Container;
beforeAll(async () => {
  c = await buildContainer();
  await seedAll(c);
  // a real session for POST /checkin, with the church time window off so church's row tests the role, not the clock
  await c.repos.settings.patchSingleton({ checkInDays: ['2026-09-28'], churchCheckinTimeRestricted: false });
});
// Re-saved before every call: DELETE /registrants/:id would otherwise leave later rows answering 404 on a missing person.
const savePerson = (churchId = 'pc1', zone = 'Yellow') => c.repos.people.save({
  id: PID, firstName: 'Walk', lastName: 'Test', kind: 'student', churchId, churchName: 'Walk Church', zone,
  gender: 'female', grade: '10', lifecycle: 'arrived', atCamp: true, medicalConditions: [], dietaryRequirements: [],
  consents: {}, checkInHistory: [], signOutHistory: [], createdAt: NOW, updatedAt: NOW,
} as unknown as Person);
const call = async (r: ReturnType<typeof buildRoutes>[number], l: keyof typeof LETTER, body: unknown): Promise<string> => {
  const req: HttpRequest = { ctx: { actor: actorFor(l), token: 'walk' }, params: fillParams(r.path), query: {}, body: body ?? {} };
  try { if ('bufferHandler' in r) await r.bufferHandler(req); else await r.handler(req); return 'ok'; }
  catch (e) { return isAppError(e) ? String(e.statusCode) : 'throw ' + String((e as Error).message).replace(/\s+/g, ' ').slice(0, 160); }
};

describe('L7.1 route walk', () => {
  it('every non-GET route is driven as every role and matches the table', async () => {
    // Wipes run last so they cannot change what the other routes see.
    const wipe = (r: { path: string }) => /^\/(admin\/(reset|new-year)|accounts\/churches\/:id$)/.test(r.path) ? 1 : 0;
    const routes = buildRoutes(c.services).filter((r) => r.method !== 'GET').sort((a, b) => wipe(a) - wipe(b));
    const keys = routes.map((r) => `${r.method} ${r.path}`);
    expect(keys.filter((k) => !TABLE[k]), 'routes with no row in TABLE').toEqual([]);
    expect(Object.keys(TABLE).filter((k) => !keys.includes(k)), 'rows whose route is gone').toEqual([]);
    const got: Record<string, string> = {};
    const bad: string[] = [];
    for (const r of routes) {
      const key = `${r.method} ${r.path}`;
      let passed = '';
      for (const l of ORDER) {
        if (!r.auth) { passed += l; continue; }
        // a zone notice sent by someone else, fresh for every call (the delete route consumes it)
        await c.repos.notifications.save({ id: 'walk-n', scope: 'zone', zone: 'Yellow', churchId: null, priority: 'normal', title: 't', body: 'b',
          senderId: 'walk-other', senderName: 'O', senderRole: 'director', leadersOnly: false, audienceEstimate: 0, expiresAt: null,
          scheduledFor: null, createdAt: NOW } as never);
        await savePerson();
        if ((await call(r, l, BODIES[key])) !== '403') passed += l;
      }
      got[key] = [...ALL].filter((l) => passed.includes(l)).join('');
      const want = [...TABLE[key]!].sort().join('');
      if ([...got[key]!].sort().join('') !== want) bad.push(`${key}: want ${want} got ${got[key]}`);
    }
    expect(bad).toEqual([]);
  });

  it('person routes refuse a person in another church and zone (403 or 404), first aid stays camp-wide', async () => {
    // XW-38: church pc1/Yellow and zone leader Yellow must not reach a person in otherch/Blue.
    const OUT: Record<string, string> = {
      'PATCH /registrants/:id': 'AD',
      'POST /campers/:id/reveal-medicare': 'ADF',
      'POST /checkin': 'AD',
      'POST /attendance/sign-in': 'ADF',
      'POST /attendance/sign-out': 'ADF',
      'POST /notes': 'AD',
    };
    const routes = buildRoutes(c.services).filter((r) => OUT[`${r.method} ${r.path}`]);
    expect(routes.length).toBe(Object.keys(OUT).length);
    const bad: string[] = [];
    for (const r of routes) {
      const key = `${r.method} ${r.path}`;
      let passed = '';
      for (const l of ORDER) {
        await savePerson('otherch', 'Blue');
        const code = await call(r, l, BODIES[key]);
        if (code !== '403' && code !== '404') passed += l;
      }
      const got = [...passed].sort().join('');
      if (got !== [...OUT[key]!].sort().join('')) bad.push(`${key}: want ${OUT[key]} got ${got}`);
    }
    expect(bad).toEqual([]);
  });
});
