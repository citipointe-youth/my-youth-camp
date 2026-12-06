import { describe, it, expect, beforeAll } from 'vitest';
import { buildContainer, type Container } from '../container';
import { seedAll } from '../data/seed';
import { env } from '../config/env';
import { canSeeNotification } from './notification-visibility';
import type { Notification } from '../core/entities/notification';
import { isAppError } from '../core/errors/app-error';
import type { Actor } from '../core/entities/user';

/**
 * L7.4 (HM-?3, 6 Dec 2026): who reads, sends and deletes a notice, and who reaches incidents, for
 * every A1 actor. The care-role rows are also pinned in access-policy.a1.test.ts.
 * Cells: camp, urgent, leadersOnly, zone Yellow, church pc1 (Y/N); then send, delete, incident
 * list/log/delete ('throw' = validation after the role check passed).
 */

if (env.PERSISTENCE !== 'memory' || env.DATABASE_URL) {
  throw new Error('notice-access.l74.test.ts must run with PERSISTENCE=memory and no DATABASE_URL');
}

const base = { churchName: null, displayName: 'T', genderScope: null } as const;
const ACTORS: Record<string, Actor> = {
  admin: { ...base, id: 'x-admin', role: 'admin', churchId: null, zone: null },
  director: { ...base, id: 'x-dir', role: 'director', churchId: null, zone: null },
  firstAid: { ...base, id: 'x-fa', role: 'firstAid', churchId: null, zone: null },
  prayer: { ...base, id: 'x-pr', role: 'prayer', churchId: null, zone: null },
  zoneYellow: { ...base, id: 'x-zy', role: 'zoneLeader', churchId: null, zone: 'Yellow' },
  zoneNull: { ...base, id: 'x-zn', role: 'zoneLeader', churchId: null, zone: null },
  church: { ...base, id: 'x-c', role: 'church', churchId: 'pc1', zone: 'Yellow' },
  churchBoys: { ...base, id: 'x-cb', role: 'church', churchId: 'pc1', zone: 'Yellow', genderScope: 'male' },
  churchGirls: { ...base, id: 'x-cg', role: 'church', churchId: 'pc1', zone: 'Yellow', genderScope: 'female' },
} as Record<string, Actor>;
const NOW = '2026-11-07T00:00:00.000Z';

let c: Container;
beforeAll(async () => {
  c = await buildContainer();
  await seedAll(c);
});

const outcome = async (p: Promise<unknown>) => {
  try { await p; return 'ok'; } catch (e) { return isAppError(e) ? String(e.statusCode) : 'throw'; }
};

describe('L7.4 notice and incident access, every role', () => {
  // firstAidZoned/prayerZoned carry a stray zone + church on the login and must still see camp only.
  it('notices and incidents', async () => {
    const nb = { zone: null, churchId: null, priority: 'normal', title: 't', body: 'b', senderId: 'x-other', senderName: 'O',
      senderRole: 'director', leadersOnly: false, audienceEstimate: 0, expiresAt: null, scheduledFor: null, createdAt: NOW } as const;
    const N: Record<string, Notification> = {
      camp: { ...nb, id: 'a1-camp', scope: 'camp' },
      urgent: { ...nb, id: 'a1-urgent', scope: 'camp', priority: 'urgent' },
      leadersOnly: { ...nb, id: 'a1-lo', scope: 'camp', leadersOnly: true },
      zoneYellow: { ...nb, id: 'a1-zy', scope: 'zone', zone: 'Yellow' },
      churchPc1: { ...nb, id: 'a1-cp', scope: 'church', churchId: 'pc1' },
    };
    const who: Record<string, Actor> = {
      ...ACTORS,
      firstAidZoned: { ...ACTORS.firstAid!, zone: 'Yellow', churchId: 'pc1' },
      prayerZoned: { ...ACTORS.prayer!, zone: 'Yellow', churchId: 'pc1' },
    };
    const out: Record<string, string> = {};
    for (const [an, a] of Object.entries(who)) {
      const see = Object.entries(N).map(([k, n]) => `${k}=${canSeeNotification(a, n, NOW) ? 'Y' : 'N'}`).join(' ');
      const sent = await outcome(c.services.notification.send(a, { scope: 'camp', title: 'a1', body: 'a1' }));
      const del = await c.repos.notifications.save({ ...N.camp!, id: `a1-del-${an}` });
      const rm = await outcome(c.services.notification.remove(a, del.id));
      const inc = [
        await outcome(c.services.incident.list(a, 5)),
        await outcome(c.services.incident.log(a, {} as never)),
        await outcome(c.services.incident.remove(a, 'a1-no-incident')),
      ].join('/');
      out[an] = `${see} send=${sent} delete=${rm} incidents=${inc}`;
    }
    expect(out).toMatchInlineSnapshot(`
      {
        "admin": "camp=Y urgent=Y leadersOnly=Y zoneYellow=Y churchPc1=Y send=ok delete=ok incidents=ok/throw/404",
        "church": "camp=Y urgent=Y leadersOnly=N zoneYellow=Y churchPc1=Y send=403 delete=403 incidents=403/403/403",
        "churchBoys": "camp=Y urgent=Y leadersOnly=N zoneYellow=Y churchPc1=Y send=403 delete=403 incidents=403/403/403",
        "churchGirls": "camp=Y urgent=Y leadersOnly=N zoneYellow=Y churchPc1=Y send=403 delete=403 incidents=403/403/403",
        "director": "camp=Y urgent=Y leadersOnly=Y zoneYellow=Y churchPc1=Y send=ok delete=ok incidents=ok/throw/404",
        "firstAid": "camp=Y urgent=Y leadersOnly=N zoneYellow=N churchPc1=N send=403 delete=403 incidents=403/403/403",
        "firstAidZoned": "camp=Y urgent=Y leadersOnly=N zoneYellow=N churchPc1=N send=403 delete=403 incidents=403/403/403",
        "prayer": "camp=Y urgent=Y leadersOnly=N zoneYellow=N churchPc1=N send=403 delete=403 incidents=403/403/403",
        "prayerZoned": "camp=Y urgent=Y leadersOnly=N zoneYellow=N churchPc1=N send=403 delete=403 incidents=403/403/403",
        "zoneNull": "camp=Y urgent=Y leadersOnly=Y zoneYellow=N churchPc1=N send=403 delete=403 incidents=ok/throw/403",
        "zoneYellow": "camp=Y urgent=Y leadersOnly=Y zoneYellow=Y churchPc1=N send=403 delete=403 incidents=ok/throw/403",
      }
    `);
  });
});
