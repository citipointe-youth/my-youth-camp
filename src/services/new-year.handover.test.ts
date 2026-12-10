/**
 * Handover round (10 Dec 2026), lane L2: the New Year roll-over.
 * S8: refused on a camp day (Brisbane date), before anything is written.
 * Memory mode only: never run a wipe against a real database.
 */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { buildMemoryContainer, type Container } from '../container';
import { env } from '../config/env';
import { SETTINGS_ID, type CampSettings } from '../core/entities/settings';
import type { Person } from '../core/entities/person';
import type { Incident } from '../core/entities/incident';
import type { User, Actor } from '../core/entities/user';
import { zonedNow } from '../utils/date';

if (env.PERSISTENCE !== 'memory' || env.DATABASE_URL) {
  throw new Error('new-year.handover.test.ts must run with PERSISTENCE=memory and no DATABASE_URL');
}

const T0 = '2026-01-01T00:00:00.000Z'; // records: older than the export
const EXPORTED = '2026-01-02T00:00:00.000Z';
const FORCE = { force: true, confirmWipe: 'I understand this cannot be undone' };
const CAMP_DAY_MSG = 'Camp is running. The roll-over is locked until after the last camp day.';
const admin = { id: 'a1', role: 'admin', churchId: null, churchName: null, zone: null, displayName: 'Ana Admin' } as Actor;

/** YYYY-MM-DD in Brisbane, offset by whole days from the (possibly faked) clock. */
const bne = (offsetDays = 0) => zonedNow('Australia/Brisbane', new Date(Date.now() + offsetDays * 86_400_000)).date;

async function setup(dates: { startDate: string; endDate: string; checkInDays: string[] }, locked = false): Promise<Container> {
  const c = await buildMemoryContainer();
  await c.repos.settings.saveSingleton({
    id: SETTINGS_ID, campName: 'Camp', year: 2026, ...dates, timezone: 'Australia/Brisbane',
    campMode: 'at-camp', lastExportedAt: EXPORTED, churchLoginLocked: locked, zoneLeaderLoginLocked: locked,
    churchSessionsValidFrom: T0, createdAt: T0, updatedAt: T0,
  } as unknown as CampSettings);
  await c.repos.users.save({
    id: 'u-church', firstName: 'Victory', lastName: 'Church', username: 'victory', role: 'church', churchId: 'c1',
    churchName: 'Victory', zone: 'Yellow', status: 'active', passwordHash: 'x', createdAt: T0, updatedAt: T0,
  } as unknown as User);
  await c.services.admin.saveDefaults(admin);
  await c.repos.people.save({
    id: 'p1', firstName: 'Zed', lastName: 'Quill', gender: 'male', kind: 'youth', churchId: 'c1', churchName: 'Victory',
    zone: 'Yellow', medicalConditions: [], dietaryRequirements: [], consents: {}, lifecycle: 'arrived', atCamp: true,
    checkInHistory: [], signOutHistory: [], createdAt: T0, updatedAt: T0,
  } as unknown as Person);
  await c.repos.incidents.save({
    id: 'i1', summary: 's', severity: 'low', createdById: 'a1', createdByName: 'A', createdByRole: 'admin', createdAt: T0,
  } as unknown as Incident);
  return c;
}

afterEach(() => {
  vi.useRealTimers();
});

describe('S8: newYear refused on a camp day', () => {
  it('dates set to today (Brisbane): refused with the copy, nothing written', async () => {
    const c = await setup({ startDate: bne(), endDate: bne(), checkInDays: [bne()] }, true);
    await expect(c.services.admin.newYear(admin, 2027, FORCE)).rejects.toMatchObject({ statusCode: 400, message: CAMP_DAY_MSG });
    expect(await c.repos.people.findAll()).toHaveLength(1);
    expect(await c.repos.incidents.findAll()).toHaveLength(1);
    const s = (await c.repos.settings.getSingleton())!;
    expect(s.lastExportedAt).toBe(EXPORTED);
    expect(s.churchLoginLocked).toBe(true);
    expect(s.zoneLeaderLoginLocked).toBe(true);
    expect(s.year).toBe(2026);
  });

  it('refused in pre-camp mode too (any mode)', async () => {
    const c = await setup({ startDate: bne(-1), endDate: bne(1), checkInDays: [] });
    await c.repos.settings.patchSingleton({ campMode: 'pre-camp' });
    await expect(c.services.admin.newYear(admin, 2027, FORCE)).rejects.toMatchObject({ message: CAMP_DAY_MSG });
    expect(await c.repos.people.findAll()).toHaveLength(1);
  });

  it('dates ending yesterday: goes through', async () => {
    const c = await setup({ startDate: bne(-3), endDate: bne(-1), checkInDays: [bne(-3), bne(-2)] });
    await expect(c.services.admin.newYear(admin, 2027, FORCE)).resolves.toMatchObject({ year: 2027 });
    expect(await c.repos.people.findAll()).toHaveLength(0);
  });

  it('a check-in day after the end date still counts as a camp day', async () => {
    const c = await setup({ startDate: bne(-3), endDate: bne(-1), checkInDays: [bne()] });
    await expect(c.services.admin.newYear(admin, 2027, FORCE)).rejects.toMatchObject({ message: CAMP_DAY_MSG });
  });

  // Review Focus 2: 14:30Z on the 9th is 00:30 Brisbane on the 10th, so UTC and Brisbane disagree.
  it('single-day camp at just past midnight Brisbane uses the Brisbane date, not UTC', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-09T14:30:00Z'));
    const today = await setup({ startDate: '2026-12-10', endDate: '2026-12-10', checkInDays: ['2026-12-10'] });
    await expect(today.services.admin.newYear(admin, 2027, FORCE)).rejects.toMatchObject({ message: CAMP_DAY_MSG });
    const yesterday = await setup({ startDate: '2026-12-09', endDate: '2026-12-09', checkInDays: ['2026-12-09'] });
    await expect(yesterday.services.admin.newYear(admin, 2027, FORCE)).resolves.toMatchObject({ year: 2027 });
  });
});

describe('S5/S6: newYear deletes incidents and turns both login locks off', () => {
  const ended = () => ({ startDate: bne(-3), endDate: bne(-1), checkInDays: [] as string[] });

  it('incidents: one before, zero after', async () => {
    const c = await setup(ended());
    expect(await c.repos.incidents.findAll()).toHaveLength(1);
    await c.services.admin.newYear(admin, 2027, FORCE);
    expect(await c.repos.incidents.findAll()).toHaveLength(0);
  });

  it('both locks on before, both off after; churchSessionsValidFrom untouched', async () => {
    const c = await setup(ended(), true);
    await c.services.admin.newYear(admin, 2027, FORCE);
    const s = (await c.repos.settings.getSingleton())!;
    expect(s.churchLoginLocked).toBe(false);
    expect(s.zoneLeaderLoginLocked).toBe(false);
    expect(s.churchSessionsValidFrom).toBe(T0);
  });

  it('a church temp password from the result logs in', async () => {
    const c = await setup(ended(), true);
    const res = await c.services.admin.newYear(admin, 2027, FORCE);
    const entry = res.tempPasswords.find((t) => t.username === 'victory')!;
    expect(entry).toBeTruthy();
    await expect(c.services.auth.login({ username: 'victory', password: entry.tempPassword }))
      .resolves.toMatchObject({ user: { username: 'victory' } });
  });
});
