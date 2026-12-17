import type { IRepository } from './base.repository';
import type { User } from '../../core/entities/user';
import type { Church } from '../../core/entities/church';
import type { Person, CheckInEntry, SignOutEvent } from '../../core/entities/person';
import type { AllocationOverride } from '../../core/entities/allocation-override';
import type { ResetKeep } from '../../core/entities/reset-keep';
import type { Classroom, RoomAllocation, ClassroomFreeze } from '../../core/entities/accommodation';
import type { StudentNote } from '../../core/entities/note';
import type { Notification } from '../../core/entities/notification';
import type { Incident } from '../../core/entities/incident';
import type { RevealAudit } from '../../core/entities/reveal-audit';
import type { PushSubscription } from '../../core/entities/push-subscription';
import type { ScheduleItem } from '../../core/entities/schedule';
import type { Devotional } from '../../core/entities/devotional';
import type { FaqItem } from '../../core/entities/content';
import type { CampSettings, CampDefaults } from '../../core/entities/settings';
import type { UserRole, PersonLifecycle } from '../../core/types/enums';

export interface IUserRepository extends IRepository<User> {
  findByUsername(username: string): Promise<User | null>;
  findByChurch(churchId: string): Promise<User[]>;
  findByRole(role: UserRole): Promise<User[]>;
  /** L7.3: write ONLY the failed-login list, so a failed attempt can never write back a stale
   *  password hash or status over a concurrent admin change. */
  saveFailedLogins(id: string, history: string[]): Promise<void>;
}

export interface IChurchRepository extends IRepository<Church> {
  findByZone(zone: string): Promise<Church[]>;
}

export interface IAllocationOverrideRepository extends IRepository<AllocationOverride> {
  findByPersonId(personId: string): Promise<AllocationOverride | null>;
}

/** L7.7: manual work a Full reset saved for the next Form import (see reset-keep.ts). */
export type IResetKeepRepository = IRepository<ResetKeep>;

/**
 * Unified person repository (design D2): registrants and campers in one store.
 *
 * P3 presence seam (2026-11-07). Presence = `atCamp`, `lifecycle`, `cancelledAt` and the two
 * history lists. It is written ONLY by `transition`, `transitionMany` and `clearPresence`:
 * - `save`/`saveMany` on an UPDATE never write presence (the stored values win), so a stale
 *   full-row save (PATCH, import) can't revert or resurrect a tap. An INSERT writes every field,
 *   histories included.
 * - `transition` is read-lock-decide-write for one person, atomic per person: `decide` sees the
 *   current stored row (Supabase: `select … for update`) and returns the write, or null for a
 *   no-op. If `decide` throws, nothing is written and the error propagates (the caller's 400).
 * - `transitionMany` is the same over many ids in ONE transaction, locking rows in id order
 *   (IA OQ-9: no deadlock between two bulk sweeps). Missing ids are skipped.
 *
 * ⚠ A plain save's return value is not a read-back (Supabase returns the caller's copy), so
 * don't trust its presence; `transition*` return the row as written.
 * Contract: src/repositories/contract/person.contract.ts.
 */
export interface PresenceWrite {
  atCamp: boolean;
  lifecycle: PersonLifecycle;
  /** Written only when present (cancel/uncancel). */
  cancelledAt?: string | null;
  appendCheckIn?: CheckInEntry;
  appendSignEvent?: SignOutEvent;
  updatedAt: string;
}
export type PresenceDecide = (current: Person) => PresenceWrite | null;

/** Apply a decided write to a person (pure; both adapters use it for the returned row). */
export function withPresenceWrite(p: Person, w: PresenceWrite): Person {
  return {
    ...p,
    atCamp: w.atCamp,
    lifecycle: w.lifecycle,
    ...(w.cancelledAt !== undefined ? { cancelledAt: w.cancelledAt } : {}),
    checkInHistory: w.appendCheckIn ? [...p.checkInHistory, w.appendCheckIn] : p.checkInHistory,
    signOutHistory: w.appendSignEvent ? [...p.signOutHistory, w.appendSignEvent] : p.signOutHistory,
    updatedAt: w.updatedAt,
  };
}

export interface IPersonRepository extends IRepository<Person> {
  save(person: Person): Promise<Person>;
  saveMany(people: Person[]): Promise<Person[]>;
  /** Throws NotFoundError when there is no such person. */
  transition(id: string, decide: PresenceDecide): Promise<Person>;
  transitionMany(ids: string[], decide: PresenceDecide): Promise<Person[]>;
  /**
   * Reset logs: delete every check-in and sign event; everyone at camp or with any history gets
   * atCamp=false and arrived/checked_out/departed -> registered (cancelled and registered keep
   * their lifecycle) and updatedAt=now. One transaction. Returns the number of people touched.
   */
  clearPresence(now: string): Promise<number>;
  /** Every whitespace-separated term must appear in "first last" (case-insensitive). */
  search(q: string): Promise<Person[]>;
  findByChurch(churchId: string): Promise<Person[]>;
  findByZone(zone: string): Promise<Person[]>;
  // deleteAll() inherited from IRepository.
}

export interface IClassroomRepository extends IRepository<Classroom> {}

export interface IAllocationRepository extends IRepository<RoomAllocation> {
  findByRoom(roomId: string): Promise<RoomAllocation[]>;
}

/** Soft-freeze snapshot — a singleton row (`CLASSROOM_FREEZE_ID`); absent = not frozen. */
export interface IClassroomFreezeRepository extends IRepository<ClassroomFreeze> {}

export interface INoteRepository extends IRepository<StudentNote> {
  findByCamper(camperId: string): Promise<StudentNote[]>;
  findByZone(zone: string, limit?: number): Promise<StudentNote[]>;
  findRecent(limit: number): Promise<StudentNote[]>;
}

export interface INotificationRepository extends IRepository<Notification> {
  findByZone(zone: string): Promise<Notification[]>;
  findByChurch(churchId: string): Promise<Notification[]>;
  findActive(): Promise<Notification[]>;
  /**
   * Atomically claim notices for push. Sets `push_sent_at = now()` for the given ids that
   * are still unclaimed and returns ONLY the ids actually claimed. Two concurrent callers
   * get disjoint sets, so nothing is ever pushed twice. Claim BEFORE sending: a crash
   * between claim and send loses a push, which is the correct trade here (the in-app feed
   * is the guaranteed channel; a duplicate safeguarding alert is worse than a missed one).
   * Only this sets `pushSentAt`; `save` never clears a stored claim (B-6).
   */
  claimForPush(ids: string[]): Promise<string[]>;
}

export interface IIncidentRepository extends IRepository<Incident> {
  /** Incidents newest-first, optionally capped. */
  findRecent(limit?: number): Promise<Incident[]>;
}

export interface IRevealAuditRepository extends IRepository<RevealAudit> {
  /** Reveals newest-first, optionally capped. */
  findRecent(limit?: number): Promise<RevealAudit[]>;
}

export interface IPushSubscriptionRepository extends IRepository<PushSubscription> {
  findByUser(userId: string): Promise<PushSubscription[]>;
  findByEndpoint(endpoint: string): Promise<PushSubscription | null>;
  deleteByEndpoint(endpoint: string): Promise<boolean>;
  deleteByUser(userId: string): Promise<number>;
  /**
   * A push to this phone was accepted: set lastSuccessAt, reset failureCount, and prepend `at`
   * to deliveryHistory (capped). Must be ATOMIC per row — two notices in one tick can succeed
   * against the same phone at once, and a read-modify-write would lose one entry.
   */
  recordSuccess(endpoint: string, at: string): Promise<void>;
}

export interface IScheduleRepository extends IRepository<ScheduleItem> {
  findByDay(day: string): Promise<ScheduleItem[]>;
  /**
   * Replace a day's entire schedule in one call (item 6) — the SPA used to delete then
   * re-create every row sequentially (~2N round trips per save). Implementations do the
   * delete+insert as one transaction, not a per-row loop.
   */
  replaceDay(day: string, items: ScheduleItem[]): Promise<ScheduleItem[]>;
}

export interface IDevotionalRepository extends IRepository<Devotional> {
  findByDay(day: string): Promise<Devotional | null>;
}

export interface IFaqRepository extends IRepository<FaqItem> {
  findOrdered(): Promise<FaqItem[]>;
}

export interface ISettingsRepository {
  /** The row WITHOUT `siteMapImage` in the Supabase store (it is 370 KB): read that with getSiteMapImage. */
  getSingleton(): Promise<CampSettings | null>;
  getSiteMapImage(): Promise<string | null>;
  /** Full-row write, for seed and first insert only. Every other settings write uses patchSingleton (B-7). */
  saveSingleton(settings: CampSettings): Promise<CampSettings>;
  /**
   * Column-scoped update of the existing row: writes only the keys present in `fields` (a key
   * set to null is written, an undefined key is skipped) plus updatedAt, so it can never revert
   * a concurrent change to another column. Returns the row after the write.
   */
  patchSingleton(fields: Partial<CampSettings>): Promise<CampSettings>;
  init(): Promise<void>;
}

export interface ISnapshotRepository {
  getDefaults(): Promise<CampDefaults | null>;
  saveDefaults(defaults: CampDefaults): Promise<CampDefaults>;
  init(): Promise<void>;
}
