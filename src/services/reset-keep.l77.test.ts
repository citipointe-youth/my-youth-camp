/**
 * L7.7 (EST Q-7, 6 Dec 2026): Full reset keeps manual work. Accommodation overrides (incl. the
 * amount-paid override on the same tool), refunds and cancellations go to a side table keyed on
 * first name, last name and mobile, and come back on re-import. New Year starts clean.
 * Memory mode only: never run a wipe against a real database.
 */
import { describe, it, expect, vi } from 'vitest';
import { buildMemoryContainer, type Container } from '../container';
import { env } from '../config/env';
import { SETTINGS_ID, type CampSettings } from '../core/entities/settings';
import type { Actor } from '../core/entities/user';
import type { Person } from '../core/entities/person';
import { CONSENT_COLUMNS } from './elvanto-mapping';

if (env.PERSISTENCE !== 'memory' || env.DATABASE_URL) {
  throw new Error('reset-keep.l77.test.ts must run with PERSISTENCE=memory and no DATABASE_URL');
}

const T0 = '2026-09-01T00:00:00.000Z';
const FORCE = { force: true, confirmWipe: 'I understand this cannot be undone' };
const admin = { id: 'a1', role: 'admin', churchId: null, churchName: null, zone: null, displayName: 'Ana Admin' } as Actor;
const CSV = [
  `First Name,Last Name,Church,Gender,Grade,Mobile Number,${CONSENT_COLUMNS.join(',')}`,
  'Zed,Quill,Victory,male,9,0400 111 222',
  'Mira,Vantle,Victory,female,10,',
  'Oren,Pask,Victory,male,11,0400 333 444',
  'Lio,Brack,Victory,male,8,0400 555 666',
].join('\n');

async function setup(): Promise<Container> {
  const c = await buildMemoryContainer();
  await c.repos.settings.saveSingleton({
    id: SETTINGS_ID, campName: 'Camp', year: 2026, startDate: '2026-09-28', endDate: '2026-10-01', timezone: 'UTC',
    checkInDays: [], campMode: 'pre-camp', lastExportedAt: T0, createdAt: T0, updatedAt: T0,
  } as unknown as CampSettings);
  await c.services.importService.importCsv(admin, { csvData: CSV, dryRun: false });
  const byName = async (first: string) => (await c.repos.people.findAll()).find((p) => p.firstName === first)!;
  await c.services.person.update(admin, (await byName('Zed')).id, { accommodationOverride: 'classroom', amountPaidOverride: 120 });
  await c.services.person.update(admin, (await byName('Mira')).id, { refundAmount: 50 });
  await c.services.person.update(admin, (await byName('Oren')).id, { lifecycle: 'cancelled' });
  return c;
}

const manual = (people: Person[]) =>
  people
    .map((p) => `${p.firstName}: acc=${p.accommodationOverride ?? '-'} paid=${p.amountPaidOverride ?? '-'} refund=${p.refundAmount ?? '-'}${p.refundedAt ? '@' : ''} ${p.lifecycle}${p.cancelledAt ? '@' : ''}`)
    .sort();

describe('L7.7 Full reset keeps manual work', () => {
  it('full reset then re-import of the same file gives the same overrides, refunds and cancellations back', async () => {
    const c = await setup();
    const before = manual(await c.repos.people.findAll());
    expect(before).toEqual([
      'Lio: acc=- paid=- refund=- registered',
      'Mira: acc=- paid=- refund=50@ registered',
      'Oren: acc=- paid=- refund=- cancelled@',
      'Zed: acc=classroom paid=120 refund=- registered',
    ]);
    await c.services.admin.reset(admin, FORCE);
    expect(await c.repos.people.findAll()).toEqual([]);

    // A preview shows them too but keeps the side table for the commit.
    const preview = await c.services.importService.importCsv(admin, { csvData: CSV, dryRun: true });
    expect(preview.created).toBe(4);
    await c.services.importService.importCsv(admin, { csvData: CSV, dryRun: false });
    const after = await c.repos.people.findAll();
    expect(manual(after)).toEqual(before);
    const oren = after.find((p) => p.firstName === 'Oren')!;
    expect(oren.atCamp).toBe(false);

    // Consumed: a second import does not re-apply them over a later change.
    await c.services.person.update(admin, oren.id, { lifecycle: 'registered' });
    await c.services.importService.importCsv(admin, { csvData: CSV, dryRun: false });
    expect((await c.repos.people.findById(oren.id))!.lifecycle).toBe('registered');
  });

  it('New Year gives none back', async () => {
    const c = await setup();
    await c.services.admin.saveDefaults(admin);
    await c.services.admin.reset(admin, FORCE); // side table now holds the three
    await c.services.settings.stampExport();
    await c.services.admin.newYear(admin, 2027, FORCE);
    await c.services.importService.importCsv(admin, { csvData: CSV, dryRun: false });
    expect(manual(await c.repos.people.findAll())).toEqual([
      'Lio: acc=- paid=- refund=- registered',
      'Mira: acc=- paid=- refund=- registered',
      'Oren: acc=- paid=- refund=- registered',
      'Zed: acc=- paid=- refund=- registered',
    ]);
  });

  it('a reset retried after a part-way failure still gives everything back (no duplicate keeps)', async () => {
    const c = await setup();
    const before = manual(await c.repos.people.findAll());
    vi.spyOn(c.repos.people, 'deleteAll').mockRejectedValueOnce(new Error('boom'));
    await expect(c.services.admin.reset(admin, FORCE)).rejects.toThrow('boom'); // keeps saved, people still there
    await c.services.settings.stampExport();
    await c.services.admin.reset(admin, FORCE);
    await c.services.importService.importCsv(admin, { csvData: CSV, dryRun: false });
    expect(manual(await c.repos.people.findAll())).toEqual(before);
  });
});
