import { describe, it, expect, beforeEach } from 'vitest';
import { makeSettingsService } from './settings.service';
import { InMemorySettingsRepository } from '../repositories/in-memory';
import { SETTINGS_ID } from '../core/entities/settings';
import type { Actor } from '../core/entities/user';

// L6.6 (XW-36): a save sent with the updatedAt it loaded is refused with 409 when the row has
// moved on, and nothing is written. A save with no expectedUpdatedAt keeps today's behaviour.
const admin: Actor = { id: 'u', role: 'admin', churchId: null, churchName: null, zone: null, displayName: 'Admin' };
const T0 = '2026-12-01T00:00:00.000Z';
let repo: InMemorySettingsRepository;

beforeEach(async () => {
  repo = new InMemorySettingsRepository();
  await repo.saveSingleton({
    id: SETTINGS_ID, campName: 'Camp', year: 2026, startDate: '2026-07-01', endDate: '2026-07-05',
    timezone: 'Australia/Brisbane', checkInDays: [], accommodationLocked: false,
    churchLoginLocked: false, zoneLeaderLoginLocked: false, churchCheckinTimeRestricted: false,
    checkinSwitchoverTime: '14:00', checkinPhaseOverride: 'auto', campMode: 'pre-camp',
    createdAt: T0, updatedAt: T0,
  });
});

describe('L6.6: stale settings save', () => {
  it('refuses a stale save with 409 and writes nothing', async () => {
    const svc = makeSettingsService(repo);
    await svc.update(admin, { campName: 'Other device' }); // moves updatedAt on
    const err = await svc.update(admin, { campName: 'Stale tab', expectedUpdatedAt: T0 }).catch((e) => e);
    expect(err.statusCode).toBe(409);
    expect(err.message).toBe('Settings changed on another device. Reload.');
    expect((await repo.getSingleton())?.campName).toBe('Other device');
  });

  it('saves a fresh one, and the next save needs the new updatedAt', async () => {
    const svc = makeSettingsService(repo);
    const saved = await svc.update(admin, { campName: 'Fresh', expectedUpdatedAt: T0 });
    expect(saved.campName).toBe('Fresh');
    expect(saved).not.toHaveProperty('expectedUpdatedAt'); // R19 S3: the guard is never stored
    expect((await repo.getSingleton()) as object).not.toHaveProperty('expectedUpdatedAt');
    await expect(svc.update(admin, { campName: 'Again', expectedUpdatedAt: saved.updatedAt })).resolves.toMatchObject({ campName: 'Again' });
  });

  it('a save without expectedUpdatedAt is unchanged', async () => {
    const svc = makeSettingsService(repo);
    await svc.update(admin, { campName: 'A' });
    await expect(svc.update(admin, { campName: 'B' })).resolves.toMatchObject({ campName: 'B' });
  });
});
