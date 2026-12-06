import { describe, it, expect, beforeEach } from 'vitest';
import { makeNotificationService } from './notification.service';
import {
  InMemoryNotificationRepository,
  InMemoryPersonRepository,
  InMemoryChurchRepository,
} from '../repositories/in-memory';
import type { Actor } from '../core/entities/user';
import type { Notification } from '../core/entities/notification';
import { ForbiddenError } from '../core/errors/app-error';

function actor(role: Actor['role'], over: Partial<Actor> = {}): Actor {
  return { id: 'u1', role, churchId: null, churchName: null, zone: null, displayName: role, ...over };
}

let notifs: InMemoryNotificationRepository;
let svc: ReturnType<typeof makeNotificationService>;

beforeEach(async () => {
  notifs = new InMemoryNotificationRepository();
  const persons = new InMemoryPersonRepository();
  const churches = new InMemoryChurchRepository();
  await notifs.init();
  await persons.init();
  await churches.init();
  svc = makeNotificationService(notifs);
});

function leadersOnlyCampNotice(): Notification {
  return {
    id: 'notif-inc-1',
    scope: 'camp',
    zone: null,
    churchId: null,
    priority: 'urgent',
    title: 'Incident logged',
    body: 'sensitive summary about a minor',
    senderId: 'z1',
    senderName: 'Zone Yellow',
    senderRole: 'zoneLeader',
    leadersOnly: true,
    audienceEstimate: 0,
    expiresAt: null,
    createdAt: new Date().toISOString(),
  };
}

describe('notification.service — leadersOnly feed filtering', () => {
  it('a leaders-only camp notice is hidden from church and firstAid feeds', async () => {
    await notifs.save(leadersOnlyCampNotice());
    for (const role of ['church', 'firstAid'] as const) {
      const feed = await svc.feed(actor(role, { churchId: 'c1', zone: 'Yellow' }));
      expect(feed.map((n) => n.id)).not.toContain('notif-inc-1');
    }
  });

  it('a leaders-only camp notice IS visible to zoneLeader, director and admin', async () => {
    await notifs.save(leadersOnlyCampNotice());
    for (const role of ['zoneLeader', 'director', 'admin'] as const) {
      const feed = await svc.feed(actor(role, { zone: 'Yellow' }));
      expect(feed.map((n) => n.id)).toContain('notif-inc-1');
    }
  });

  it('a normal camp notice is still visible to church (leadersOnly defaults off)', async () => {
    const normal = { ...leadersOnlyCampNotice(), id: 'notif-normal', leadersOnly: false, title: 'Welcome' };
    await notifs.save(normal);
    const feed = await svc.feed(actor('church', { churchId: 'c1' }));
    expect(feed.map((n) => n.id)).toContain('notif-normal');
  });
});

describe('notification.service — scheduled notices (item 9)', () => {
  const future = () => new Date(Date.now() + 60 * 60 * 1000).toISOString();
  const past = () => new Date(Date.now() - 60 * 60 * 1000).toISOString();

  async function schedule(over: Partial<Notification> = {}) {
    return svc.send(
      actor('director', { id: 'd1', displayName: 'Dir' }),
      { scope: 'camp', priority: 'normal', title: 'Later', body: 'body', scheduledFor: future(), ...over },
    );
  }

  it('a future-scheduled notice is withheld from every audience feed until due', async () => {
    await schedule();
    for (const role of ['church', 'zoneLeader', 'director', 'admin'] as const) {
      const feed = await svc.feed(actor(role, { zone: 'Yellow' }));
      expect(feed.map((n) => n.title)).not.toContain('Later');
    }
  });

  it('a scheduled notice whose time has passed appears in the feed', async () => {
    await svc.send(actor('director', { id: 'd1' }), { scope: 'camp', title: 'Due', body: 'b', scheduledFor: past() });
    const feed = await svc.feed(actor('church', { churchId: 'c1' }));
    expect(feed.map((n) => n.title)).toContain('Due');
  });

  it('scheduled() lists a creator\'s own pending notices; director/admin see all', async () => {
    const zActor = actor('zoneLeader', { id: 'z9', zone: 'Yellow' });
    await svc.send(zActor, { scope: 'zone', zone: 'Yellow', title: 'Zmine', body: 'b', scheduledFor: future() });
    await schedule({ title: 'DirOne' }); // sender d1

    const zList = await svc.scheduled(zActor);
    expect(zList.map((n) => n.title)).toEqual(['Zmine']); // only own

    const adminList = await svc.scheduled(actor('admin', { id: 'a1' }));
    expect(adminList.map((n) => n.title).sort()).toEqual(['DirOne', 'Zmine']);
  });

  it('a creator can edit and delete their own scheduled notice', async () => {
    const zActor = actor('zoneLeader', { id: 'z9', zone: 'Yellow' });
    const n = await svc.send(zActor, { scope: 'zone', zone: 'Yellow', title: 'Old', body: 'b', scheduledFor: future() });
    const edited = await svc.update(zActor, n.id, { title: 'New', scheduledFor: future() });
    expect(edited.title).toBe('New');
    await svc.remove(zActor, n.id);
    expect(await svc.scheduled(actor('admin', { id: 'a1' }))).toHaveLength(0);
  });

  it('a zoneLeader cannot edit a notice they did not create', async () => {
    const n = await schedule({ title: 'DirOwned' }); // sender d1
    const other = actor('zoneLeader', { id: 'zX', zone: 'Blue' });
    await expect(svc.update(other, n.id, { title: 'hijack' })).rejects.toThrow();
  });

  it('publishes AT THE TOP of the feed, not buried under notices composed later', async () => {
    // Regression: the feed was ordered by createdAt, which for a scheduled notice is when it
    // was COMPOSED. A notice scheduled two days out, with three ad-hoc notices sent in between,
    // published in 4th place — and Home renders only `feed.slice(0,3)`, so it published without
    // appearing on Home at all.
    const dir = actor('director', { id: 'd1' });
    await svc.send(dir, { scope: 'camp', title: 'Bus leaves 6am', body: 'b', scheduledFor: past() });
    // Composed after the scheduled one, but its publish time is EARLIER (it is already live).
    const older = new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString();
    await notifs.save({ ...leadersOnlyCampNotice(), id: 'x1', leadersOnly: false, title: 'Earlier notice', createdAt: older });

    const feed = await svc.feed(actor('church', { churchId: 'c1' }));
    expect(feed[0]?.title).toBe('Bus leaves 6am');
  });
});

describe('notification.service — targeted notices', () => {
  it('a targeted notice reaches only its own login, not the church pair or oversight', async () => {
    await notifs.save({
      ...leadersOnlyCampNotice(),
      id: 'warn-1',
      leadersOnly: false,
      scope: 'church',
      churchId: 'ch_victory',
      title: 'Check-in closing soon',
      targetUserId: 'usr_boys',
    });

    const boys = await svc.feed(actor('church', { id: 'usr_boys', churchId: 'ch_victory' }));
    const girls = await svc.feed(actor('church', { id: 'usr_girls', churchId: 'ch_victory' }));
    const admin = await svc.feed(actor('admin', { id: 'usr_admin' }));

    expect(boys.map((n) => n.id)).toEqual(['warn-1']);
    expect(girls).toHaveLength(0);
    expect(admin).toHaveLength(0);
  });
});

describe('B-6: an edit racing the push claim never un-claims it', () => {
  it('repo: a whole-row save with pushSentAt null keeps an existing claim', async () => {
    const n = leadersOnlyCampNotice();
    await notifs.save(n);
    expect(await notifs.claimForPush([n.id])).toEqual([n.id]);
    await notifs.save({ ...n, pushSentAt: null });
    expect((await notifs.findById(n.id))?.pushSentAt).toBeTruthy();
  });

  it('service: update() that read the row before the claim does not re-arm the push', async () => {
    const n = leadersOnlyCampNotice();
    await notifs.save(n);
    const realFind = notifs.findById.bind(notifs);
    notifs.findById = async (id: string) => {
      const snap = await realFind(id); // read happens first (pushSentAt unset) …
      await notifs.claimForPush([id]); // … then the tick claims it mid-request
      return snap;
    };
    await svc.update(actor('admin'), n.id, { title: 'Edited' });
    notifs.findById = realFind;
    const after = await notifs.findById(n.id);
    expect(after?.title).toBe('Edited');
    expect(after?.pushSentAt).toBeTruthy();
  });
});

/* INC-2 (ruled KEEP, 6 Dec): notice delete per role. A zone leader may delete any zone notice
   for their own zone, a director's included; nothing else they did not create. The SPA's
   `canDel(n)` (public/index.html, notices list) mirrors this table. */
describe('notification.service: notice delete per role (INC-2)', () => {
  const base = leadersOnlyCampNotice();
  const notice = (id: string, over: Partial<Notification>): Notification =>
    ({ ...base, id, leadersOnly: false, senderId: 'dir1', senderRole: 'director', ...over });
  const cases = {
    camp: notice('n-camp', { scope: 'camp' }),
    ownZone: notice('n-yellow', { scope: 'zone', zone: 'Yellow' }),
    otherZone: notice('n-blue', { scope: 'zone', zone: 'Blue' }),
    own: notice('n-own', { scope: 'camp', senderId: 'u1' }),
  };
  const table: Array<[Actor['role'], Record<keyof typeof cases, boolean>]> = [
    ['admin', { camp: true, ownZone: true, otherZone: true, own: true }],
    ['director', { camp: true, ownZone: true, otherZone: true, own: true }],
    ['zoneLeader', { camp: false, ownZone: true, otherZone: false, own: true }],
    ['church', { camp: false, ownZone: false, otherZone: false, own: true }],
    ['firstAid', { camp: false, ownZone: false, otherZone: false, own: true }],
    ['prayer', { camp: false, ownZone: false, otherZone: false, own: true }],
  ];
  it.each(table)('%s', async (role, expected) => {
    const who = actor(role, { zone: role === 'zoneLeader' ? 'Yellow' : null, churchId: role === 'church' ? 'c1' : null });
    const got: Record<string, boolean> = {};
    for (const [k, n] of Object.entries(cases)) {
      await notifs.save(n);
      got[k] = await svc.remove(who, n.id).then(() => true, (e) => {
        expect(e).toBeInstanceOf(ForbiddenError);
        return false;
      });
    }
    expect(got).toEqual(expected);
  });
});

describe('notification.service: leadersOnly alerts (INC-4)', () => {
  it('a non-oversight login cannot edit a leadersOnly alert, even the zone leader who raised it', async () => {
    const n = await notifs.save(leadersOnlyCampNotice());
    const creator = actor('zoneLeader', { id: 'z1', zone: 'Yellow' });
    await expect(svc.update(creator, n.id, { expiresAt: '2099-01-01T00:00:00.000Z' })).rejects.toBeInstanceOf(ForbiddenError);
    expect((await notifs.findById(n.id))!.expiresAt).toBe(n.expiresAt);
    await expect(svc.update(actor('director'), n.id, { title: 'Edited' })).resolves.toMatchObject({ title: 'Edited' });
  });
});
