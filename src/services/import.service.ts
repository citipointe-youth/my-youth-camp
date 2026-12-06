import type { IPersonRepository, IChurchRepository, IAllocationOverrideRepository, IResetKeepRepository } from '../repositories/interfaces/entity-repositories';
import type { ResetKeep } from '../core/entities/reset-keep';
import { transition } from './presence';
import type { Person } from '../core/entities/person';
import type { Church } from '../core/entities/church';
import type { AllocationOverride } from '../core/entities/allocation-override';
import {
  UNALLOCATED_CHURCH_ID, UNALLOCATED_CHURCH_NAME, isUnlistedChurchCell,
  overrideNameKey, overrideMobileKey, matchOverride,
} from './church-allocation';
import type { Actor } from '../core/entities/user';
import type { ConsentType } from '../core/types/enums';
import type { ImportWarning } from '../core/types/import-warning';
import { assertCan } from './access-control';
// ⚠️ ONE copy of the phone rule, shared with the Ticket List / Invoice importers. This file
// used to carry its own identical digits-only copy; two copies of a matching rule is how the
// same person ends up matched differently by different importers.
import { phoneDigits, resolvePool } from './person-matching';
import { BadRequestError, ImportDeleteConfirmError } from '../core/errors/app-error';
import { parseCsv } from '../utils/csv';
import { newId } from '../utils/id';
import { nowISO } from '../utils/date';
import { stripControls } from '../core/validation/text';
import {
  CARE_COLUMNS, CONSENT_COLUMNS, cleanCareText, field, isBlankRow, missingColumns, normalizeDate,
  parseGradeOrLeader, parseMedicationConsent, submissionSortKey, titleCaseName, yesToConsent,
} from './elvanto-mapping';
import { stage, type ImportStore } from './import-store';
import { applyRow } from './field-ownership';
import { z } from 'zod';

const ImportOptionsSchema = z.object({
  csvData: z.string().min(1),
  churchId: z.string().optional(),
  updateExisting: z.boolean().optional().default(false),
  dryRun: z.boolean().optional().default(false),
  confirmDeletes: z.number().int().min(0).optional(),
});

export interface ImportResult {
  created: number;
  updated: number;
  skipped: number;
  deleted: number;
  retained: number;
  dryRun: boolean;
  /** DR-?1: `deleted` is at or over `deleteLimit`, so a commit needs `confirmDeletes`. */
  deleteConfirmRequired: boolean;
  deleteLimit: number;
  /** People in the store before the import, not counting cancelled. */
  campTotal: number;
  errors: Array<{ row: number; message: string }>;
  warnings: ImportWarning[];
  churchesCreated: string[];
  phantomChurches: string[];
}

export interface ImportService {
  /** Without `into`: runs on a fresh stage, flushed unless `dryRun`. With `into` (the batch
   *  preview): writes go to that stage and the caller owns it — nothing is flushed here. */
  importCsv(actor: Actor, input: unknown, into?: ImportStore): Promise<ImportResult>;
}

// Blank/whitespace-only input -> null (no data supplied — the caller decides how to treat
// that: keep the existing value on update, default to 'other' on create). A NON-blank input
// that doesn't match male/female legitimately parses to 'other' — that is a real answer, not
// a blank-cell default.
function parseGender(val: string): Person['gender'] | null {
  const v = val.toLowerCase().trim();
  if (v === '') return null;
  if (v === 'male' || v === 'm') return 'male';
  if (v === 'female' || v === 'f') return 'female';
  return 'other';
}

/** L7.7: put a Full reset's saved manual work back on a newly created person. A cancel goes
 *  through presence `transition` like any other; the original cancel stamp is kept. */
function restoreKept(p: Person, k: ResetKeep, actor: Actor, now: string): Person {
  const next: Person = {
    ...p, accommodationOverride: k.accommodationOverride, amountPaidOverride: k.amountPaidOverride,
    refundAmount: k.refundAmount, refundedAt: k.refundedAt,
  };
  if (!k.cancelled) return next;
  const o = transition(next, { kind: 'cancel' }, { actor, campMode: null, now });
  return o.result === 'applied' ? { ...o.next, cancelledAt: k.cancelledAt ?? now } : next;
}

export function makeImportService(
  personRepo: IPersonRepository,
  churchRepo: IChurchRepository,
  overrideRepo: IAllocationOverrideRepository,
  /** L7.7: Full reset's side table. Optional so existing wiring builds unchanged. */
  keepRepo?: IResetKeepRepository,
): ImportService {
  const real: ImportStore = { people: personRepo, churches: churchRepo, overrides: overrideRepo };
  return {
    async importCsv(actor, input, into) {
      assertCan(actor, 'import:run');
      const opts = ImportOptionsSchema.parse(input);
      const staged = into ? null : stage(real);
      const store = into ?? staged!;
      const rawRows = parseCsv(opts.csvData);
      if (rawRows.length === 0) throw new BadRequestError('CSV has no data rows');

      /* Item 7 (2026-07-31) — THE SAME STUDENT REGISTERED TWICE.
         Real case: a family registers, then registers again to upgrade tent -> classroom and
         pays the difference with a code. Both submissions are in the Form export.

         The merge below is already "latest wins, but a BLANK cell never clobbers a known value"
         (see the blank-cell guard on the matched branch). That is exactly the behaviour the
         owner asked for — but it only produces the right answer if the LATEST submission is
         processed LAST, and Elvanto does not guarantee the export is in chronological order.
         So order the rows by `Date Submitted` before the loop.

         Two details that are load-bearing:
         - The sort is STABLE and rows with no/unparseable date sort as if they came first, so
           a file with no Date Submitted column keeps its original row order exactly (which was
           the behaviour before this change — nothing regresses on a file that never had the
           duplicate problem).
         - `rowNum` is captured from the ORIGINAL position. Reporting a sorted index would point
           the admin at the wrong line of their spreadsheet, which is worse than not reporting.

         2026-08-01 follow-up: the sort key comes from `submissionSortKey`, not `normalizeDate`
         — it keeps a TIME component when the cell has one, so a same-day upgrade ("register,
         then re-register an hour later") orders correctly within the day instead of tying and
         falling back to file order (which Elvanto does not guarantee is chronological). Today's
         real export is date-only, so this parses identically to before for every current file;
         see the duplicate-warning tie check below for the case this still cannot resolve. */
      const ordered = rawRows
        .map((row, idx) => ({
          row,
          rowNum: idx + 2,
          submittedAt: submissionSortKey(field(row, 'Date Submitted')),
        }))
        .sort((a, b) => a.submittedAt.localeCompare(b.submittedAt) || a.rowNum - b.rowNum);
      const rows = ordered.map((o) => o.row);

      /* Names seen in THIS file, so a second submission for the same person can be reported.
         Silent merging is correct behaviour but invisible: the admin has no way to know the
         cost they are looking at came from two registrations unless we say so. */
      const seenInFile = new Map<string, number>();
      // Sort keys already seen per person (by nameChurchKey), so a duplicate whose ORDER could
      // not actually be determined from the file — same-day/no-time tie, or no Date Submitted at
      // all — gets a warning that says so, instead of implying "most recent wins" applied when
      // it silently couldn't.
      const seenSortKeys = new Map<string, string[]>();

      let created = 0;
      let updated = 0;
      let skipped = 0;
      const errors: ImportResult['errors'] = [];
      const warnings: ImportResult['warnings'] = [];
      const churchesCreated: string[] = [];
      const phantomChurches: string[] = [];

      /* A care column that is ABSENT is not the same as a care column that is EMPTY, and
         `field()` returns '' for both. Renaming `Medical Conditions` upstream would import
         every registrant with no medical data and report complete success. Row 1 = the
         header row the admin is looking at in their spreadsheet. */
      for (const missing of missingColumns(rawRows[0], CARE_COLUMNS)) {
        warnings.push({
          code: 'missing-care-column',
          row: 1,
          message: `Column "${missing}" is not in this file — every registrant will import with that field BLANK. Check the Elvanto export includes it before confirming.`,
        });
      }

      /* A-1 (ruling Q3): a missing or renamed CONSENT column is a hard stop, not a warning. It
         would read as blank for everyone, and blank now means "keep" on an update but "not
         granted" on a create. Thrown before anything is written or stamped. */
      const missingConsent = missingColumns(rawRows[0], CONSENT_COLUMNS);
      if (missingConsent.length > 0) {
        throw new BadRequestError(
          `Consent column missing from this file: "${missingConsent.join('", "')}". Import stopped — check the Elvanto export includes every consent question.`,
        );
      }

      const churches = await store.churches.findAll();
      const churchIdByName = new Map<string, string>();
      const churchZoneById = new Map<string, string>();
      const churchOverrideById = new Map<string, Person['accommodationKind']>();
      for (const c of churches) {
        churchIdByName.set(c.name.toLowerCase(), c.id);
        churchZoneById.set(c.id, c.zone);
        if (c.accommodationOverride) churchOverrideById.set(c.id, c.accommodationOverride);
      }
      const newlyCreated = new Map<string, string>(); // lowercased name -> id

      const allPersons = await store.people.findAll();
      const nameChurchKey = (churchId: string, first: string, last: string): string =>
        `${churchId}::${stripControls(first).toLowerCase()}::${stripControls(last).toLowerCase()}`;
      const poolByNameChurch = new Map<string, Person[]>();
      for (const p of allPersons) {
        const k = nameChurchKey(p.churchId, p.firstName, p.lastName);
        const pool = poolByNameChurch.get(k);
        if (pool) pool.push(p);
        else poolByNameChurch.set(k, [p]);
      }

      // Manual church allocations re-applied at church-resolution time (keyed by name identity),
      // so they win over the CSV and survive the delete-absent sweep below.
      const overrides = await store.overrides.findAll();
      const overridesByName = new Map<string, AllocationOverride[]>();
      for (const o of overrides) {
        const k = `${o.firstNameKey}::${o.lastNameKey}`;
        const list = overridesByName.get(k);
        if (list) list.push(o);
        else overridesByName.set(k, [o]);
      }

      // L7.7: manual work a Full reset saved, put back on the person this file creates again.
      const keepsByName = new Map<string, ResetKeep[]>();
      for (const k of keepRepo ? await keepRepo.findAll() : []) {
        const key = `${k.firstNameKey}::${k.lastNameKey}`;
        keepsByName.set(key, [...(keepsByName.get(key) ?? []), k]);
      }
      const keepsUsed: string[] = [];

      // Resolve a church name to an id, creating a minimal church on a miss (phantom). The church
      // goes into the stage like any other write, so a preview resolves the same way a commit
      // does; the preview just names it `church-would-be-created` (once per church, I2) instead
      // of `church-created`.
      async function resolveChurch(name: string, rowNum: number, createdAt: string): Promise<string> {
        if (!name) return '';
        const key = name.toLowerCase();
        const existing = churchIdByName.get(key) ?? newlyCreated.get(key);
        if (existing) return existing;
        const id = newId('church');
        const church: Church = {
          id,
          name,
          zone: 'Yellow',
          contacts: {
            male: { primary: { name: '', phone: '' }, backup: { name: '', phone: '' } },
            female: { primary: { name: '', phone: '' }, backup: { name: '', phone: '' } },
          },
          createdAt,
          updatedAt: createdAt,
        };
        await store.churches.save(church);
        newlyCreated.set(key, id);
        churchZoneById.set(id, church.zone);
        if (opts.dryRun) {
          phantomChurches.push(name);
          warnings.push({ code: 'church-would-be-created', row: rowNum, message: `Church "${name}" not found — would be created (dry-run)` });
        } else {
          churchesCreated.push(name);
          warnings.push({ code: 'church-created', row: rowNum, message: `Church "${name}" not found — created (zone defaulted to Yellow)` });
        }
        return id;
      }

      /* A-1 (Q3 + IA OQ-2): each answer is tri-state. `undefined` = blank cell: on an update it
         keeps the earlier value AND timestamp (`prior`); on a create it is not granted. Any
         non-blank answer applies, so an explicit "No" revokes. */
      type ConsentAnswers = Record<ConsentType, boolean | undefined>;
      function buildConsents(answers: ConsentAnswers, ts: string, prior?: Person['consents']): Person['consents'] {
        const mk = (t: ConsentType): { granted: boolean; timestamp: string | null } => {
          const granted = answers[t];
          if (granted === undefined) return prior ? { ...prior[t] } : { granted: false, timestamp: null };
          return { granted, timestamp: granted ? ts : null };
        };
        return { medical: mk('medical'), media: mk('media'), supervision: mk('supervision') };
      }

      const touched = new Map<string, Person>();
      const createdIds = new Set<string>();
      // seenIds: every person matched or created from the CSV (present in the upload).
      // Used to compute absent deletions — separate from touched so skipped persons
      // (updateExisting=false path) are not deleted.
      const seenIds = new Set<string>();

      for (let i = 0; i < ordered.length; i++) {
        const entry = ordered[i]!;
        const row = entry.row;
        // Original spreadsheet line, NOT the sorted index — see the ordering note above.
        const rowNum = entry.rowNum;
        // Item 12 (2026-07-28): an entirely-blank row (trailing newline / spreadsheet padding) is
        // padding, not a defect — skip it silently instead of reporting a missing-name error on a
        // file that otherwise imports perfectly.
        if (isBlankRow(row)) { skipped++; continue; }

        try {
          const firstName = titleCaseName(field(row, 'First Name', 'firstName', 'first_name'));
          const lastName = titleCaseName(field(row, 'Last Name', 'lastName', 'last_name'));
          if (!firstName || !lastName) {
            errors.push({ row: rowNum, message: 'Missing firstName or lastName' });
            skipped++;
            continue;
          }

          const now = nowISO();

          const churchName = field(row, "Attendee's Church", 'churchName', 'church_name', 'Church');
          const churchUnlistedNote =
            field(row, 'If from a church not listed, please specify church name & Youth Pastor') || null;

          // null when the CSV cell is blank/absent — the merge/create branches below decide
          // the fallback (keep existing value on update, default to 'other' on create).
          const gender = parseGender(field(row, 'Gender', 'gender'));
          const gradeRaw = field(row, 'School Grade', 'grade', 'Grade');
          const { kind, grade } = parseGradeOrLeader(gradeRaw);
          if (gradeRaw && grade === null && kind === 'youth') {
            warnings.push({ code: 'unknown-grade', row: rowNum, message: `Unrecognized School Grade "${gradeRaw}" — grade left blank` });
          }

          const dob = normalizeDate(field(row, 'Date of Birth', 'dateOfBirth', 'dob', 'DOB'));
          const mobile = field(row, 'Mobile Number', 'mobile', 'Mobile') || null;

          // ----- Church resolution (override → explicit → unlisted-sentinel → by-name) -----
          const explicitChurchId = field(row, 'churchId', 'church_id') || opts.churchId || '';
          const rowMobileKey = overrideMobileKey(mobile);
          const ovCandidates = overridesByName.get(overrideNameKey(firstName, lastName)) ?? [];
          const ovMatch = matchOverride(ovCandidates, rowMobileKey);
          let resolvedChurchId: string;
          let resolvedChurchName: string;
          if (ovMatch === 'ambiguous') {
            warnings.push({ code: 'manual-allocation-ambiguous', row: rowNum, message: `Manual allocation for "${firstName} ${lastName}" skipped — duplicate name/mobile can't be disambiguated` });
          }
          if (ovMatch && ovMatch !== 'ambiguous') {
            resolvedChurchId = ovMatch.assignedChurchId;
            resolvedChurchName = ovMatch.assignedChurchName;
            warnings.push({ code: 'manual-allocation-church-forced', row: rowNum, message: `Church forced to "${resolvedChurchName}" by manual allocation` });
          } else if (explicitChurchId) {
            resolvedChurchId = explicitChurchId;
            resolvedChurchName = churchName || explicitChurchId;
          } else if (isUnlistedChurchCell(churchName)) {
            resolvedChurchId = UNALLOCATED_CHURCH_ID;
            resolvedChurchName = UNALLOCATED_CHURCH_NAME;
          } else {
            resolvedChurchId = await resolveChurch(churchName, rowNum, now);
            resolvedChurchName = churchName;
          }

          const email = field(row, 'Email Address', 'email', 'Email') || null;
          const suburb = field(row, 'Suburb', 'suburb') || null;
          const postcode = field(row, 'Postcode', 'postcode') || null;
          const state = field(row, 'State', 'state') || null;
          const medicareNumber = field(row, 'Medicare Number') || null;
          const medical = cleanCareText(field(row, 'Medical Conditions', 'medical', 'Medical'));
          const dietary = cleanCareText(field(row, 'Dietary Requirements', 'dietary', 'Dietary'));
          const otherMedications =
            cleanCareText(field(row, 'List Other Medical Conditions or Medication Taken')) || null;
          const medicationConsent = parseMedicationConsent(
            field(row, 'Do you consent to your child being given these medications as needed?'),
          );
          const blueCardNumber = field(row, 'Blue Card/Working with Children Card Number') || null;
          const blueCardExpiry = normalizeDate(field(row, 'Blue Card/Working with Children Card Expiry'));
          const parentName = field(row, 'Parent/Guardian Name', 'parentGuardianName', 'parent_name', 'Parent') || null;
          const parentRelation = field(row, 'Relation to Child', 'parentRelation') || null;
          const parentPhone = field(row, 'Parent/Guardian Phone Number', 'parentPhone', 'parent_phone') || null;
          // Zone is a property of the church, not the CSV row — a person's zone always follows
          // their (resolved) church's current zone. There is no per-row zone override: if the
          // church's zone is changed later, re-importing is what brings people's zone up to date.
          // Unallocated (sentinel) people get no zone, so no zoneLeader can see them.
          const zone = resolvedChurchId === UNALLOCATED_CHURCH_ID ? '' : (churchZoneById.get(resolvedChurchId) ?? 'Yellow');
          // 'Type' is the canonical Elvanto column; fall back to explicit aliases
          const typeRaw = field(row, 'Type', 'Registration Type', 'registrationType', 'registration_type');
          const registrationType = typeRaw || null;
          // 'Type' values 'Classroom'/'Tent' drive accommodation grouping
          const accommodationKindRaw = typeRaw.toLowerCase();
          const csvAccommodationKind: Person['accommodationKind'] =
            accommodationKindRaw === 'classroom' ? 'classroom'
            : accommodationKindRaw === 'tent' ? 'tent'
            : null;
          // Church accommodation override: EVERYONE at a church with an override — students
          // AND leaders — always gets the override kind (corrects wrong ticket-type purchases;
          // Bug 2, 2026-07-17 — previously students-only, leaders silently kept the CSV value).
          const churchOverride = churchOverrideById.get(resolvedChurchId);
          const accommodationKind: Person['accommodationKind'] = churchOverride ?? csvAccommodationKind;
          if (churchOverride && csvAccommodationKind && csvAccommodationKind !== churchOverride) {
            warnings.push({
              code: 'accommodation-church-override',
              row: rowNum,
              message: `Accommodation "${csvAccommodationKind}" overridden to "${churchOverride}" (church override)`,
            });
          }
          const registrationCostRaw = field(row, 'Cost', 'Registration Cost', 'registrationCost', 'registration_cost') || '';
          const registrationCost = registrationCostRaw
            ? parseFloat(registrationCostRaw.replace(/[^0-9.]/g, '')) || null
            : null;
          // 'Code' is the canonical Elvanto column for discount codes
          const discountCode = field(row, 'Code', 'Discount Code', 'discountCode', 'discount_code') || null;

          // Verbatim submission metadata (kept for byte-for-byte export round-trip).
          const raw = (h: string): string => (row[h] ?? '').trim();
          const elvantoMeta = {
            dateSubmitted: raw('Date Submitted'),
            submissionStatus: raw('Submission Status'),
            person: raw('Person'),
            personStatus: raw('Person Status'),
            todaysDate: raw("Today's Date"),
          };

          const submitted = normalizeDate(field(row, 'Date Submitted'));
          const consentTs = submitted ? `${submitted}T00:00:00.000Z` : now;
          const answer = (col: string): boolean | undefined => {
            const v = field(row, col);
            return v ? yesToConsent(v) : undefined;
          };
          const consentAnswers: ConsentAnswers = {
            // Same header strings as the A-1 stop check, so a rename can't desync the two.
            medical: answer(CONSENT_COLUMNS[0]),
            media: answer(CONSENT_COLUMNS[1]),
            supervision: answer(CONSENT_COLUMNS[2]),
          };

          const nck = nameChurchKey(resolvedChurchId, firstName, lastName);

          // Item 7: report a repeat submission for the same person in this same file.
          const timesSeen = (seenInFile.get(nck) ?? 0) + 1;
          seenInFile.set(nck, timesSeen);
          // 2026-08-01: did this row TIE with an earlier one for the same person on the sort
          // key? A tie (including two rows that both had no usable Date Submitted at all) means
          // the file gave us no way to tell which submission is actually the most recent one —
          // "most recent wins" could not be applied, and the admin needs to know that explicitly
          // rather than trusting a result that's really just file order.
          const priorKeys = seenSortKeys.get(nck) ?? [];
          const orderUndetermined = priorKeys.includes(entry.submittedAt);
          seenSortKeys.set(nck, [...priorKeys, entry.submittedAt]);
          if (timesSeen > 1) {
            const message = orderUndetermined
              ? `${firstName} ${lastName} appears ${timesSeen} times in this file with the same ` +
                `(or no) submission date/time — the file's order could NOT be used to determine ` +
                `which submission is most recent. Check the ticket type and cost by hand.`
              : `${firstName} ${lastName} appears ${timesSeen} times in this file — ` +
                `the most recent submission wins field by field, and a blank cell in it keeps ` +
                `the earlier value. Check the ticket type and cost.`;
            warnings.push({
              code: orderUndetermined
                ? 'duplicate-submission-order-undetermined'
                : 'duplicate-submission',
              row: rowNum,
              message,
            });
          }

          const rowPhone = phoneDigits(mobile);
          const pool = poolByNameChurch.get(nck);
          const match = resolvePool(pool, rowPhone, 'phone-must-agree'); // I3: the Form's rule, explicit
          const isExisting = match !== undefined && !createdIds.has(match.id);

          if (match && isExisting && !opts.updateExisting) {
            seenIds.add(match.id);
            skipped++;
          } else if (match) {
            /* I1: what this row says; `applyRow` and the field-ownership table decide what lands
               (blank cells keep, B-16 seed-only for Ticket/Invoice-owned fields, zone always).
               A School Grade cell that is blank says nothing about grade OR kind (both derive
               from it); an unrecognised one still clears the grade (the "grade left blank"
               warning above). A person CREATED earlier in this same file is the Form's own, so a
               later duplicate submission still wins field by field (item 7). */
            const merged = applyRow('form', match, {
              firstName,
              lastName,
              gender,
              ...(gradeRaw ? { grade, kind } : {}),
              dateOfBirth: dob,
              mobile,
              email,
              suburb,
              postcode,
              state,
              medicareNumber,
              zone,
              medicalConditions: medical ? [medical] : [],
              dietaryRequirements: dietary ? [dietary] : [],
              otherMedications,
              medicationConsent,
              blueCardNumber,
              blueCardExpiry,
              churchUnlistedNote,
              ...(elvantoMeta.dateSubmitted ? { elvantoMeta } : {}),
              accommodationKind,
              accommodationKindRaw: accommodationKind,
              registrationType,
              registrationCost,
              discountCode,
              consents: buildConsents(consentAnswers, consentTs, match.consents),
              parentGuardianName: parentName,
              parentRelation,
              parentPhone,
              updatedAt: now,
            }, { createdThisRun: !isExisting });
            if (pool) {
              const idx = pool.indexOf(match);
              if (idx >= 0) pool[idx] = merged;
            }
            const firstTouch = !touched.has(merged.id);
            touched.set(merged.id, merged);
            seenIds.add(merged.id);
            if (isExisting && firstTouch) updated++;
          } else {
            let person: Person = {
              id: newId('person'),
              firstName,
              lastName,
              // Creating a brand-new person is the one place a blank Gender cell legitimately
              // needs a concrete default, since Person.gender is required/non-nullable.
              gender: gender ?? 'other',
              dateOfBirth: dob,
              grade,
              zone,
              kind,
              mobile,
              email,
              suburb,
              postcode,
              state,
              medicalConditions: medical ? [medical] : [],
              dietaryRequirements: dietary ? [dietary] : [],
              otherMedications,
              medicationConsent,
              medicareNumber,
              churchUnlistedNote,
              elvantoMeta,
              consents: buildConsents(consentAnswers, consentTs),
              parentGuardianName: parentName,
              parentPhone,
              parentRelation,
              blueCardNumber,
              blueCardExpiry,
              churchId: resolvedChurchId,
              churchName: resolvedChurchName,
              paymentStatus: 'unpaid',
              accommodationKind,
              accommodationKindRaw: accommodationKind,
              accommodationLabel: null,
              registrationType,
              registrationCost,
              discountCode,
              lifecycle: 'registered',
              atCamp: false,
              needsReview: false,
              checkInHistory: [],
              signOutHistory: [],
              createdAt: now,
              updatedAt: now,
            };
            const keepKey = overrideNameKey(firstName, lastName);
            const keep = matchOverride(keepsByName.get(keepKey) ?? [], rowMobileKey);
            if (keep && keep !== 'ambiguous') {
              person = restoreKept(person, keep, actor, now);
              keepsUsed.push(keep.id);
              keepsByName.set(keepKey, keepsByName.get(keepKey)!.filter((k) => k !== keep));
            }
            touched.set(person.id, person);
            createdIds.add(person.id);
            seenIds.add(person.id);
            const p = poolByNameChurch.get(nck);
            if (p) p.push(person);
            else poolByNameChurch.set(nck, [person]);
            created++;
          }
        } catch (err) {
          errors.push({ row: rowNum, message: err instanceof Error ? err.message : String(err) });
          skipped++;
        }
      }

      // Anyone in the DB but not in the uploaded CSV is removed (the upload is authoritative)…
      const absentIdsAll = allPersons.map((p) => p.id).filter((id) => !seenIds.has(id));

      /* …EXCEPT anyone carrying an admin decision that this CSV knows nothing about. The Form
         export is Elvanto's view of who is registered, so a cancelled student or someone with a
         hand-set override is EXACTLY the person who stops appearing in it — and hard-deleting
         them would take the override, the refund and their whole record with it. Overrides must
         survive re-imports in any order, any number of times.

         ponytail: these five columns live ON `people`, so this guard is the only thing protecting
         them from a hard delete. If a new delete path ever appears (another importer, a manual
         purge, the new-year rollover) it needs the same guard — or move the data to the
         `allocation_overrides` side-table pattern keyed on firstNameKey/lastNameKey/mobileKey
         (src/core/entities/allocation-override.ts:12-18), which survives a delete by design. */
      // ⚠ This guard does NOT test `refundedAt`/`cancelledAt` directly — it's safe only because
      // `person.service.ts`'s `update()` keeps those two fields in lockstep with `refundAmount`/
      // `lifecycle` in both directions (the cancel/refund patch). If that invariant is ever
      // relaxed, re-check this guard before assuming it still covers what it claims to.
      /* 2026-09-25: anyone who has CHECKED IN is protected too. Uploads keep running during camp
         (11.1's daily 09:00 camp job, plus manual runs for late registrations), and an Elvanto form
         edited or deleted mid-camp must not hard-delete a camper and their check-in history.
         `lifecycle !== 'registered'` covers cancelled + every at-camp state; the history test
         catches a camper since reset back to registered. */
      const isProtected = (p: Person) =>
        p.lifecycle !== 'registered' ||
        (p.checkInHistory?.length ?? 0) > 0 ||
        p.accommodationOverride != null ||
        p.amountPaidOverride != null ||
        p.refundAmount != null;
      /* A-Q12 (ruling Q12, literal per Tom 2026-11-07): anyone holding a ticket number, an invoice
         number or Ticket/Invoice money is also kept, and reported "kept, needs review" — a real
         withdrawal is deleted by hand. Only Ticket/Invoice-owned fields count: the Form itself
         writes registrationCost/discountCode/paymentStatus, so those would protect everyone.
         `!= null` so a recorded 0 counts. In a season where Ticket + Invoice have run, this
         keeps almost everyone absent (incl. the stale duplicate twins the sweep used to collapse). */
      const hasTicketOrMoney = (p: Person) =>
        !!p.ticketNumber ||
        !!p.invoiceNumber ||
        (p.invoiceNumbers?.length ?? 0) > 0 ||
        p.amountPaid != null ||
        p.discountAmount != null ||
        p.feesAmount != null ||
        p.taxAmount != null ||
        // CH-1: the Form only writes 'unpaid', so any other status was set by hand or a Ticket run.
        (p.paymentStatus != null && p.paymentStatus !== 'unpaid');
      const absentSetAll = new Set(absentIdsAll);
      const protectedPeople = allPersons.filter((p) => absentSetAll.has(p.id) && isProtected(p));
      const protectedIds = new Set(protectedPeople.map((p) => p.id));
      const needsReviewPeople = allPersons.filter(
        (p) => absentSetAll.has(p.id) && !protectedIds.has(p.id) && hasTicketOrMoney(p),
      );
      for (const p of needsReviewPeople) protectedIds.add(p.id);
      const absentIds = absentIdsAll.filter((id) => !protectedIds.has(id));
      const deleted = absentIds.length;
      const retained = protectedIds.size;

      /* DR-?1 delete guard (design-W0.md): 20 or more, or a quarter of the camp or more, needs
         `confirmDeletes` equal to the count. A sent count that no longer matches is refused too
         (stale preview). Sits before every stage write and the flush, so a refusal writes nothing.
         ponytail: check then flush is not atomic (flush has no transaction); same window as before. */
      const campTotal = allPersons.filter((p) => p.lifecycle !== 'cancelled').length;
      const deleteLimit = Math.max(1, Math.min(20, Math.ceil(campTotal / 4)));
      const deleteConfirmRequired = deleted >= deleteLimit;
      if (!opts.dryRun && opts.confirmDeletes !== deleted
          && (deleteConfirmRequired || opts.confirmDeletes !== undefined)) {
        throw new ImportDeleteConfirmError(deleted, deleteLimit, campTotal);
      }

      for (const p of protectedPeople) {
        warnings.push({
          code: 'absent-but-retained',
          row: 0,
          message:
            `${p.firstName} ${p.lastName} (${p.churchName || 'no church'}) is no longer in this file but ` +
            'was KEPT — they have a cancellation, refund, individual override or check-in recorded',
        });
      }
      for (const p of needsReviewPeople) {
        warnings.push({
          code: 'absent-kept-needs-review',
          row: 0,
          // W0.4: one short row; the sentence and where to act are the group header in the SPA.
          message: `${p.firstName} ${p.lastName} · ${p.churchName || 'no church'}`,
        });
      }

      /* Item A follow-up (2026-07-28): NAME the people this import is about to delete.
         The result already carried a `deleted` COUNT, but a count gives an admin no way to spot
         that a spelling change or a wrong export has silently dropped real registrants — the
         deletion only becomes visible after it has happened. Each absent person now gets its own
         warning row, so the dry-run preview lists them by name and church before anything is
         confirmed. Capped so a first-ever import against a populated DB can't produce hundreds
         of rows; the count is still authoritative. */
      const DELETE_WARNING_CAP = 50;
      const absentSetForWarning = new Set(absentIds);
      const absentPeople = allPersons.filter((p) => absentSetForWarning.has(p.id));
      for (const p of absentPeople.slice(0, DELETE_WARNING_CAP)) {
        warnings.push({
          code: 'absent-will-delete',
          row: 0,
          message:
            `${p.firstName} ${p.lastName} (${p.churchName || 'no church'}) is no longer in this file ` +
            'and will be DELETED — check the name spelling in the export if this is unexpected',
        });
      }
      if (absentPeople.length > DELETE_WARNING_CAP) {
        warnings.push({
          code: 'absent-delete-truncated',
          row: 0,
          message: `…and ${absentPeople.length - DELETE_WARNING_CAP} more people will be deleted (${absentPeople.length} in total)`,
        });
      }

      if (touched.size > 0) await store.people.saveMany([...touched.values()]);
      for (const id of absentIds) await store.people.delete(id);
      // Prune overrides whose person was just deleted (withdrew) — they're now stale.
      const absentSet = new Set(absentIds);
      for (const o of overrides) {
        if (absentSet.has(o.personId)) await store.overrides.delete(o.id);
      }
      if (!opts.dryRun && staged) {
        await staged.flush();
        // L7.7: consumed, so a later import never re-applies them over a change made since.
        for (const id of keepsUsed) await keepRepo?.delete(id);
      }

      return { created, updated, skipped, deleted, retained, dryRun: opts.dryRun, deleteConfirmRequired, deleteLimit, campTotal, errors, warnings, churchesCreated, phantomChurches };
    },
  };
}
