import type {
  IUserRepository,
  IChurchRepository,
  IPersonRepository,
  IClassroomRepository,
  IAllocationRepository,
  IClassroomFreezeRepository,
  IFaqRepository,
  IScheduleRepository,
  INotificationRepository,
  INoteRepository,
  IDevotionalRepository,
  ISettingsRepository,
  ISnapshotRepository,
  IAllocationOverrideRepository,
  IIncidentRepository,
  IRevealAuditRepository,
  IPushSubscriptionRepository,
  IResetKeepRepository,
} from '../repositories/interfaces/entity-repositories';
import type { CampSettings } from '../core/entities/settings';
import type { Church } from '../core/entities/church';
import type { User } from '../core/entities/user';
import type { Classroom } from '../core/entities/accommodation';
import type { FaqItem } from '../core/entities/content';
import type { ScheduleItem } from '../core/entities/schedule';
import type { Devotional } from '../core/entities/devotional';
import type { CampMode } from '../core/types/enums';
import type { Actor } from '../core/entities/user';
import type { Person } from '../core/entities/person';
import { assertCan } from './access-control';
import { ForbiddenError, NotFoundError, BadRequestError, WipeGuardError } from '../core/errors/app-error';
import { nowISO, zonedNow } from '../utils/date';
import { newId } from '../utils/id';
import { makeSettingsService } from './settings.service';
import { generateTempPassword } from '../utils/temp-password';
import { hashPassword } from '../utils/crypto';
import { transition, writeOf } from './presence';
import { overrideNameKey, overrideMobileKey } from './church-allocation';

export interface TempPasswordEntry {
  username: string;
  tempPassword: string;
}

export interface NewYearResult extends CampSettings {
  tempPasswords: TempPasswordEntry[];
}

export interface WipeOpts {
  force?: boolean;
  confirmWipe?: string;
}

const CONFIRM_WIPE_STRING = 'I understand this cannot be undone';

/** What `resetLogs` cleared, for the confirmation toast. */
export interface ResetLogsResult {
  people: number;      // people whose attendance history was cleared
  notes: number;       // notes + testimonies + first-aid records deleted
  incidents: number;
}

export interface AdminService {
  reset(actor: Actor, opts?: WipeOpts): Promise<{ ok: true }>;
  resetLogs(actor: Actor, opts?: WipeOpts): Promise<ResetLogsResult>;
  saveDefaults(actor: Actor): Promise<{ ok: true }>;
  newYear(actor: Actor, year: number, opts?: WipeOpts): Promise<NewYearResult>;
  clearNotifications(actor: Actor): Promise<{ deleted: number }>;
  setMode(actor: Actor, mode: CampMode): Promise<CampSettings>;
}

/** True when the camp-zone date falls within the camp (startDate..endDate, widened by checkInDays). */
export function isCampDay(s: CampSettings, at: Date = new Date()): boolean {
  const days = [s.startDate, s.endDate, ...(s.checkInDays ?? [])].filter(Boolean).sort();
  const first = days[0];
  const last = days[days.length - 1];
  if (!first || !last) return false;
  const today = zonedNow(s.timezone || 'Australia/Brisbane', at).date;
  return today >= first && today <= last;
}

export function makeAdminService(
  userRepo: IUserRepository,
  churchRepo: IChurchRepository,
  personRepo: IPersonRepository,
  classroomRepo: IClassroomRepository,
  allocationRepo: IAllocationRepository,
  faqRepo: IFaqRepository,
  scheduleRepo: IScheduleRepository,
  notifRepo: INotificationRepository,
  noteRepo: INoteRepository,
  devotionalRepo: IDevotionalRepository,
  settingsRepo: ISettingsRepository,
  snapshotRepo: ISnapshotRepository,
  overrideRepo: IAllocationOverrideRepository,
  // Bug 16 (2026-07-28): incidents (and push subscriptions) survived a "full reset" because the
  // service was never given those repos — the wipe list was silently incomplete. Added here so
  // reset() clears them; also backs the new resetLogs().
  incidentRepo: IIncidentRepository,
  pushSubRepo: IPushSubscriptionRepository,
  // 2026-07-31: the reveal audit is a log of THIS year's people, so it is purged by all three
  // destructive paths (reset, resetLogs, newYear) — same standing rule as the two above.
  revealAuditRepo: IRevealAuditRepository,
  // 2026-09-24: the classroom soft-freeze snapshot describes THIS year's people and placements —
  // cleared by reset and newYear alongside the allocations it refers to. Optional so older test
  // wiring builds unchanged.
  classroomFreezeRepo?: IClassroomFreezeRepository,
  // L7.7 (EST Q-7): Full reset saves manual work here for the next Form import; New Year clears it.
  resetKeepRepo?: IResetKeepRepository,
): AdminService {
  const settingsService = makeSettingsService(settingsRepo);

  // A-2 (ruling Q7): every wipe needs an export taken AFTER the last wipe, whether or not
  // force is sent (the SPA always sends it). force still requires the typed phrase. Each wipe
  // calls clearExportStamp() once its non-destructive checks pass and before its first
  // delete, so even a wipe that fails part-way needs a fresh export next time.
  async function assertExported(opts?: WipeOpts): Promise<void> {
    if (opts?.force && opts.confirmWipe !== CONFIRM_WIPE_STRING) {
      throw new BadRequestError(`force requires confirmWipe: "${CONFIRM_WIPE_STRING}"`);
    }
    const settings = await settingsRepo.getSingleton();
    if (!settings?.lastExportedAt) {
      throw new WipeGuardError();
    }
    // L7.6 (DR-?2): an export from before camp must not back a wipe of what camp recorded. The
    // export must be at least as new as the newest check-in, sign event, note (first-aid and
    // prayer records are notes) or incident (all server-stamped).
    // ponytail: reads every person, note and incident; fine for one camp (~1,500 people) on a rare admin action.
    const [people, notes, incidents] = await Promise.all([personRepo.findAll(), noteRepo.findAll(), incidentRepo.findAll()]);
    // Date.parse, not string order: a client timestamp may carry an offset instead of Z.
    const stamps = [
      ...people.flatMap((p) => [...(p.checkInHistory ?? []), ...(p.signOutHistory ?? [])].map((e) => e.timestamp)),
      ...notes.map((n) => n.createdAt),
      ...incidents.map((i) => i.createdAt),
    ];
    const exportedAt = Date.parse(settings.lastExportedAt);
    if (stamps.some((t) => Date.parse(t) > exportedAt)) {
      throw new WipeGuardError(
        'There are check-ins, notes, first-aid records or incidents newer than the last audit export. ' +
          'Download the audit workbook export again (Records & Export), then retry.',
      );
    }
  }

  const clearExportStamp = () => settingsService.clearExportStamp();

  /** Replace a repository's whole contents with the given records (clear then save). */
  async function replaceAll<T extends { id: string }>(
    repo: { deleteAll(): Promise<number>; save(e: T): Promise<T> },
    records: T[],
  ): Promise<void> {
    await repo.deleteAll();
    for (const r of records) await repo.save(r);
  }

  return {
    // FULL RESET (decision 2026-06-18): wipe ALL data back to bare — people,
    // scaffold (churches/accommodation/FAQ/schedule/devotionals), notifications and
    // notes. Keeps ONLY the admin account + camp settings. Does NOT restore from the
    // defaults snapshot (that is newYear's job) — this fixes defect A4, which used to
    // load the snapshot purely as a guard and then never restore from it. Non-admin
    // accounts are deleted; the single admin is preserved.
    async reset(actor, opts) {
      if (actor.role !== 'admin') throw new ForbiddenError('Only admin can reset data');
      await assertExported(opts);
      await clearExportStamp();

      // L7.7: save each person's accommodation/amount-paid override, refund and cancellation
      // before the people go, keyed like allocation_overrides. Saved first, so a failure here
      // stops the reset before anything is deleted.
      if (resetKeepRepo) {
        const now = nowISO();
        const keeps = (await personRepo.findAll())
          .filter((p) => p.accommodationOverride != null || p.amountPaidOverride != null || p.refundAmount != null || p.lifecycle === 'cancelled')
          .map((p) => {
            const [firstNameKey = '', lastNameKey = ''] = overrideNameKey(p.firstName, p.lastName).split('::');
            return {
              id: newId('keep'), firstNameKey, lastNameKey, mobileKey: overrideMobileKey(p.mobile),
              accommodationOverride: p.accommodationOverride ?? null, amountPaidOverride: p.amountPaidOverride ?? null,
              refundAmount: p.refundAmount ?? null, refundedAt: p.refundedAt ?? null,
              cancelled: p.lifecycle === 'cancelled', cancelledAt: p.cancelledAt ?? null, createdAt: now,
            };
          });
        // The current state supersedes an older keep for the same person (a retried reset, or a keep
        // never consumed): two keeps on one key would match as ambiguous and restore nothing.
        // Not deleteAll: a reset with no people must not wipe unconsumed keeps.
        const keyOf = (k: { firstNameKey: string; lastNameKey: string; mobileKey: string }) => `${k.firstNameKey}::${k.lastNameKey}::${k.mobileKey}`;
        const fresh = new Set(keeps.map(keyOf));
        for (const old of await resetKeepRepo.findAll()) if (fresh.has(keyOf(old))) await resetKeepRepo.delete(old.id);
        await resetKeepRepo.saveMany(keeps);
      }

      await Promise.all([
        personRepo.deleteAll(),
        churchRepo.deleteAll(),
        classroomRepo.deleteAll(),
        allocationRepo.deleteAll(),
        classroomFreezeRepo?.deleteAll() ?? Promise.resolve(0),
        faqRepo.deleteAll(),
        scheduleRepo.deleteAll(),
        notifRepo.deleteAll(),
        noteRepo.deleteAll(),
        devotionalRepo.deleteAll(),
        overrideRepo.deleteAll(),
        // Bug 16: these two were missing — incidents survived a "full reset" (reported), and
        // orphaned push subscriptions would have kept pushing to deleted accounts' devices.
        incidentRepo.deleteAll(),
        pushSubRepo.deleteAll(),
        revealAuditRepo.deleteAll(),
      ]);

      // Delete every non-admin account. ALL admins survive, not just the original
      // (2026-07-31, when secondary admins became creatable): reset() requires an admin
      // actor, so deleting secondary admins would let a secondary admin destroy their own
      // account mid-operation and lock themselves out of the wipe they just started.
      const users = await userRepo.findAll();
      await Promise.all(users.filter((u) => u.role !== 'admin').map((u) => userRepo.delete(u.id)));

      return { ok: true };
    },

    /**
     * RESET LOGS (item 9, 2026-07-28) — clears everything a compliance workbook export
     * contains, and nothing else. Registrations, churches, accounts, accommodation, schedule,
     * devotionals, FAQ and settings are all kept, so the camp stays fully configured.
     *
     * Cleared: every person's check-in and sign-in/sign-out history (and their presence is
     * returned to "not signed in", so the roster is genuinely back to a pre-activity state
     * rather than showing people at camp with no arrival record), all notes/testimonies/
     * first-aid records, and all incidents. Notifications are DELIBERATELY not touched — they
     * are their own button on the same screen.
     *
     * Guarded by the same export-after-last-wipe gate as a full reset: destroying the audit
     * trail without a saved export is exactly what that guard exists to prevent.
     */
    async resetLogs(actor, opts) {
      if (actor.role !== 'admin') throw new ForbiddenError('Only admin can reset logs');
      await assertExported(opts);
      await clearExportStamp();

      // P3 (absorbs A-2(a)): one repo op, one transaction — deletes every check-in and sign row and
      // puts everyone at camp or with history back to not signed in (arrived/checked_out ->
      // registered; cancelled and registered keep their lifecycle).
      const touched = await personRepo.clearPresence(nowISO());

      const [notes, incidents] = await Promise.all([noteRepo.findAll(), incidentRepo.findAll()]);
      // The reveal audit is exactly the class of thing resetLogs() exists to clear — it is a
      // sheet in the same compliance workbook as the notes and incidents beside it.
      await Promise.all([noteRepo.deleteAll(), incidentRepo.deleteAll(), revealAuditRepo.deleteAll()]);

      return { people: touched, notes: notes.length, incidents: incidents.length };
    },

    async saveDefaults(actor) {
      if (actor.role !== 'admin') throw new ForbiddenError('Only admin can save defaults');
      const [churches, users, classrooms, faqs, schedule, devotionals] = await Promise.all([
        churchRepo.findAll(),
        userRepo.findAll(),
        classroomRepo.findAll(),
        faqRepo.findAll(),
        scheduleRepo.findAll(),
        devotionalRepo.findAll(),
      ]);

      await snapshotRepo.saveDefaults({
        id: 'defaults',
        churches,
        // The optional dual-gender login (2026-09-14) is deliberately EXCLUDED from the
        // scaffold — it's a same-season convenience, not part of what a new year starts from.
        // This is the ONLY guard needed to keep it out of new-year rollover: newYear() below
        // deletes every non-admin account unconditionally and restores only from this
        // snapshot, so a login never captured here simply cannot come back, regardless of
        // when in the year it was created relative to the last Save Defaults.
        // loginHistory is excluded for the same class of reason: it's per-year login activity,
        // not part of what a new year starts from.
        users: users.filter((u) => !u.isDualGenderLogin).map((u) => {
          const { passwordHash: _pw, loginHistory: _lh, failedLoginHistory: _fl, ...rest } = u;
          return rest;
        }),
        classrooms,
        faqs,
        schedule,
        devotionals,
        createdAt: nowISO(),
      });

      // Stamp when defaults were last saved so the Data screen + close-out checklist can
      // show it (bugs 6 & 10). Tolerate a missing settings row (first-run/tests).
      if (await settingsRepo.getSingleton()) {
        await settingsRepo.patchSingleton({ defaultsSavedAt: nowISO(), updatedAt: nowISO() });
      }

      return { ok: true };
    },

    // NEW YEAR (decision 2026-06-18): the routine annual rollover. Purges this
    // year's people + transient data (registrants, campers, notes, notifications)
    // and RESTORES the scaffold (churches, accounts, accommodation, FAQ, schedule,
    // devotionals) from the saved defaults snapshot. Keeps the admin account and the
    // camp settings (bumps year, forces pre-camp). Requires a saved snapshot.
    async newYear(actor, year, opts) {
      if (actor.role !== 'admin') throw new ForbiddenError('Only admin can advance the year');
      // Handover B8: refused on any camp day (camp-zone date, any mode), before anything is
      // read for the wipe or written. Also the 404 if the settings row is missing.
      const current = await settingsService.get();
      if (isCampDay(current)) {
        throw new BadRequestError('Camp is running. The roll-over is locked until after the last camp day.');
      }
      await assertExported(opts);
      const defaults = await snapshotRepo.getDefaults();
      if (!defaults) {
        throw new NotFoundError('No defaults snapshot saved — run Save Defaults before New Year');
      }
      await clearExportStamp();
      // ponytail: an incident filed between assertExported's read and the deletes below is deleted unexported (camp-day guard makes it very unlikely); one transaction (re-check + delete) if it ever matters.

      // Purge this year's people + transient data. Allocations are people-dependent
      // and never restored from the scaffold snapshot — wipe them here too.
      await Promise.all([
        personRepo.deleteAll(),
        noteRepo.deleteAll(),
        notifRepo.deleteAll(),
        allocationRepo.deleteAll(),
        classroomFreezeRepo?.deleteAll() ?? Promise.resolve(0),
        overrideRepo.deleteAll(),
        // L7.7: New Year starts clean; a Full reset's saved manual work does not cross years.
        resetKeepRepo?.deleteAll() ?? Promise.resolve(0),
        // Last year's leaders must not carry alerts into a new camp with a partly different
        // team. `reset()` already did this (bug 16); newYear did not, and was relying by
        // accident on the users FK cascade below — which does clean up on Supabase but not
        // in-memory, and would stop working the moment an account survived the rollover.
        // Same standing rule as reset(): a new repository must be added here in the same commit.
        pushSubRepo.deleteAll(),
        // The audit's rows name people who are about to be deleted; carrying them into a new
        // camp would leave an export full of names that no longer resolve to anyone.
        revealAuditRepo.deleteAll(),
        // Handover B5: last camp's incident summaries about minors must not cross years. The export guard above has already put them in the audit workbook (EST-Q6).
        incidentRepo.deleteAll(),
      ]);

      // Restore the scaffold from the baseline. Accounts: replace all EXCEPT the
      // admin (the snapshot strips passwordHash, so seeded users would be passwordless
      // — restore them with a temp password; an operator shares these at rollover).
      const admins = (await userRepo.findAll()).filter((u) => u.role === 'admin');
      await replaceAll<Church>(churchRepo, defaults.churches as Church[]);
      await replaceAll<Classroom>(classroomRepo, defaults.classrooms as Classroom[]);
      await replaceAll<FaqItem>(faqRepo, defaults.faqs as FaqItem[]);
      await replaceAll<ScheduleItem>(scheduleRepo, defaults.schedule as ScheduleItem[]);
      await replaceAll<Devotional>(devotionalRepo, defaults.devotionals as Devotional[]);

      const snapshotUsers = (defaults.users as Array<Omit<User, 'passwordHash'>>).map(
        (u) => ({ ...u, passwordHash: undefined }) as User,
      );
      await userRepo.deleteAll();
      for (const a of admins) await userRepo.save(a);

      const tempPasswords: TempPasswordEntry[] = [];
      for (const u of snapshotUsers) {
        if (u.role === 'admin') continue;
        const tempPassword = generateTempPassword();
        const passwordHash = await hashPassword(tempPassword);
        // Generated, not self-chosen — force the holder to set their own before anything
        // else is reachable (was previously advisory-only: "should set their own password").
        await userRepo.save({ ...u, passwordHash, mustChangePassword: true });
        if (u.username) tempPasswords.push({ username: u.username, tempPassword });
      }

      // Patch only what the rollover owns (B-7), so a concurrent settings write is kept.
      const updated = await settingsRepo.patchSingleton({
        year,
        campMode: 'pre-camp',
        // Handover B6: the new year's churches and zone leaders must be able to sign in.
        churchLoginLocked: false,
        zoneLeaderLoginLocked: false,
        lastTempPasswords: tempPasswords,
        // Keep the stamp cleared (A-2): the rollover is itself a wipe.
        lastExportedAt: null,
        updatedAt: nowISO(),
      });
      return { ...updated, tempPasswords };
    },

    async clearNotifications(actor) {
      assertCan(actor, 'admin:manage');
      const deleted = await notifRepo.deleteAll();
      return { deleted };
    },

    // Leaders are NOT auto-signed-in on the pre-camp -> at-camp transition (reverted
    // 2026-07-23 — see docs/superpowers/specs/2026-07-23-overnight-batch-design.md item 5).
    // They start atCamp:false at go-live like everyone else and are signed in manually via
    // the My-group "Late arrivals" -> "Sign in to camp" path (filterMyYouth already includes
    // leaders), the same as a real physical arrival. This keeps dashboard totalAtCamp from
    // counting un-arrived leaders. checkin.service/dashboard.service already exclude leaders
    // from the twice-daily roster regardless of this.
    async setMode(actor, mode) {
      const before = await settingsService.get();
      // 2026-09-28: an accidental "Switch to Pre-Camp" on camp day 1 signed out everyone who had
      // arrived (the revert sweep below). While camp is running the switch back is refused
      // outright; it opens again the day after the last camp day. Checked BEFORE the settings
      // write so a refused request changes nothing.
      if (before.campMode === 'at-camp' && mode === 'pre-camp' && isCampDay(before)) {
        assertCan(actor, 'admin:manage');
        throw new BadRequestError(
          'Camp is running — switching back to pre-camp is locked until after the last camp day.',
        );
      }
      const saved = await settingsService.setMode(actor, mode);
      if (before.campMode !== 'at-camp' && mode === 'at-camp') {
        // First-aid AND prayer records logged during pre-camp are necessarily test/practice
        // ones — nobody is physically at camp yet for a real first-aid incident or prayer
        // conversation to happen (see note.service.ts's preCampEligible, which lets a
        // first-aider/prayer-team member log/read a record against a not-yet-arrived
        // registrant specifically so this can be tested before going live). Wipe them all
        // now that the real camp is starting, so test entries against real minors never
        // surface at camp as real disclosures.
        const allNotes = await noteRepo.findAll();
        const testRecordNotes = allNotes.filter((n) => {
          const category = n.category ?? 'note';
          return category === 'firstaid' || category === 'prayer';
        });
        for (const n of testRecordNotes) await noteRepo.delete(n.id);
      } else if (before.campMode === 'at-camp' && mode === 'pre-camp') {
        // Reverting from at-camp back to pre-camp (e.g. an admin toggling modes during
        // setup/testing rather than a real end-of-camp rollover) must undo the presence
        // state or every person still marked atCamp becomes permanently invisible to every
        // pre-camp screen (Home, Budget, Data, accommodation) — those all read the
        // registrants view (`lifecycle==='registered'`), and the presence model has no
        // normal transition back to 'registered' (arrived/checked_out only cycle between
        // each other). The presence module's `modeRevert` intent is that transition: atCamp
        // people (not checked_out, not cancelled — B-X3) go back to registered with one audit
        // sign-out event so the history reflects what happened.
        // P3: candidates from a read, then one transaction that re-decides each on the locked row.
        const ids = (await personRepo.findAll()).filter((p) => p.atCamp && p.lifecycle !== 'cancelled').map((p) => p.id);
        const now = nowISO();
        if (ids.length > 0) {
          await personRepo.transitionMany(ids, (current) => writeOf(current, transition(current, { kind: 'modeRevert',
            event: { id: newId('so'), type: 'out', leaderName: actor.displayName, reason: 'Camp mode reverted to pre-camp',
              authorId: actor.id, timestamp: now } }, { actor, campMode: null, now }))); // modeRevert never reads campMode
        }
      }
      return saved;
    },
  };
}
