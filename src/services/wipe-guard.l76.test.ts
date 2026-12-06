/**
 * L7.6 (DR-?2, 6 Dec 2026): each wipe needs an audit export newer than the latest check-in, note,
 * first-aid record or incident. Memory mode only: never run a wipe against a real database.
 */
import { describe, it, expect } from 'vitest';
import { buildMemoryContainer, type Container } from '../container';
import { env } from '../config/env';
import { SETTINGS_ID, type CampSettings } from '../core/entities/settings';
import type { Person } from '../core/entities/person';
import type { StudentNote } from '../core/entities/note';
import type { Incident } from '../core/entities/incident';
import type { Actor } from '../core/entities/user';

if (env.PERSISTENCE !== 'memory' || env.DATABASE_URL) {
  throw new Error('wipe-guard.l76.test.ts must run with PERSISTENCE=memory and no DATABASE_URL');
}

const T0 = '2026-09-27T00:00:00.000Z'; // before camp
const T1 = '2026-09-29T08:00:00.000Z'; // a record at camp
const T2 = '2026-10-01T00:00:00.000Z'; // after camp
const FORCE = { force: true, confirmWipe: 'I understand this cannot be undone' };
const admin = { id: 'a1', role: 'admin', churchId: null, churchName: null, zone: null, displayName: 'Ana Admin' } as Actor;

async function setup(exportedAt: string): Promise<Container> {
  const c = await buildMemoryContainer();
  await c.repos.settings.saveSingleton({
    id: SETTINGS_ID, campName: 'Camp', year: 2026, startDate: '2026-09-28', endDate: '2026-10-01', timezone: 'UTC',
    checkInDays: [], campMode: 'at-camp', lastExportedAt: exportedAt, createdAt: T0, updatedAt: T0,
  } as unknown as CampSettings);
  await c.services.admin.saveDefaults(admin);
  return c;
}
const person = (over: Partial<Person>): Person => ({
  id: 'p1', firstName: 'Zed', lastName: 'Quill', gender: 'male', kind: 'youth', churchId: 'c1', churchName: 'Victory',
  zone: 'Yellow', medicalConditions: [], dietaryRequirements: [], consents: {}, lifecycle: 'arrived', atCamp: true,
  checkInHistory: [], signOutHistory: [], createdAt: T0, updatedAt: T0, ...over,
} as unknown as Person);
const note = (over: Partial<StudentNote>): StudentNote =>
  ({ id: 'n1', camperId: 'p1', body: 'b', authorId: 'a1', authorName: 'A', category: 'note', createdAt: T1, ...over });
const incident = { id: 'i1', summary: 's', severity: 'low', createdById: 'a1', createdByName: 'A', createdByRole: 'admin', createdAt: T1 } as unknown as Incident;

const wipes = [
  ['reset', (c: Container) => c.services.admin.reset(admin, FORCE),
    (c: Container) => c.repos.people.save(person({ checkInHistory: [{ id: 'ci1', sessionId: 's', sessionLabel: 'S', type: 'in', leaderId: 'AB', timestamp: T1 }] }))],
  ['resetLogs', (c: Container) => c.services.admin.resetLogs(admin, FORCE),
    async (c: Container) => { await c.repos.notes.save(note({ id: 'fa1', category: 'firstaid' })); await c.repos.incidents.save(incident); }],
  ['newYear', (c: Container) => c.services.admin.newYear(admin, 2027, FORCE),
    (c: Container) => c.repos.notes.save(note({}))],
] as const;

describe('L7.6 wipe guard: export newer than the latest record', () => {
  for (const [name, run, addRecord] of wipes) {
    it(`${name}: refused with an export older than the newest record, passes with a newer one`, async () => {
      const stale = await setup(T0);
      await addRecord(stale);
      await expect(run(stale)).rejects.toMatchObject({ statusCode: 409, code: 'WIPE_GUARD', message: expect.stringMatching(/newer than the last audit export/) });
      expect((await stale.repos.settings.getSingleton())!.lastExportedAt).toBe(T0); // nothing touched

      const fresh = await setup(T2);
      await addRecord(fresh);
      await expect(run(fresh)).resolves.toBeTruthy();
    });
  }
});
