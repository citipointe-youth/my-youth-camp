import type { IPersonRepository, IChurchRepository } from '../repositories/interfaces/entity-repositories';
import type { Person } from '../core/entities/person';
import type { Actor } from '../core/entities/user';
import type { AccommodationKind, PaymentStatus } from '../core/types/enums';
import type { ImportWarning } from '../core/types/import-warning';
import { assertCan } from './access-control';
import { BadRequestError } from '../core/errors/app-error';
import { parseCsv } from '../utils/csv';
import { field, isBlankRow, titleCaseName } from './elvanto-mapping';
import { newId } from '../utils/id';
import { nowISO } from '../utils/date';
import {
  buildNameIndex, addToIndex, findPersonMatch,
} from './person-matching';
import { applyRow } from './field-ownership';
import { stage, NO_OVERRIDES, type ImportStore } from './import-store';
import { z } from 'zod';

// ---------------------------------------------------------------------------
// ticket-import.service.ts — Ticket List CSV importer (Elvanto 3-CSV split, leg
// 1 of 3 alongside the Form import in `import.service.ts` and the Invoice
// import in `invoice-import.service.ts`). This CSV carries per-ticket
// accommodation/payment data (ticket #, invoice #, ticket type, payment
// status) and is matched cross-church by name (+phone tiebreak) via
// `person-matching.ts`, since it has no church column of its own. Unmatched
// rows create a flagged "orphan" Person (needsReview:true) rather than being
// dropped — someone must reconcile them against the Form import later. This
// service NEVER deletes a person: absence from a Ticket List upload is not
// evidence the person doesn't exist (that's the Form import's job).
// ---------------------------------------------------------------------------

const TicketImportOptionsSchema = z.object({
  csvData: z.string().min(1),
  eventOccurrence: z.string().optional(),
  dryRun: z.boolean().optional().default(false),
});

export interface TicketImportResult {
  created: number; // orphans created
  updated: number; // matched persons updated
  skipped: number; // missing name / ambiguous match / occurrence-filtered / row error
  dryRun: boolean;
  errors: Array<{ row: number; message: string }>;
  warnings: ImportWarning[];
  orphansCreated: string[]; // "First Last" labels
}

export interface TicketImportService {
  /** `into`: see ImportService.importCsv — the caller owns that stage, nothing is flushed here. */
  importTicketsCsv(actor: Actor, input: unknown, into?: ImportStore): Promise<TicketImportResult>;
}

/** 'Classroom'/'Tent' (any case, substring) → AccommodationKind; anything else → null (unrecognized). */
function mapTicketType(raw: string): AccommodationKind | null {
  const v = raw.toLowerCase();
  if (v.includes('classroom')) return 'classroom';
  if (v.includes('tent')) return 'tent';
  return null;
}

/** Common Payment Status spellings → PaymentStatus; anything else → null (unrecognized). */
export function mapPaymentStatus(raw: string): PaymentStatus | null {
  const v = raw.trim().toLowerCase();
  if (v === 'paid' || v === 'complete' || v === 'completed') return 'paid';
  if (v === 'partial' || v === 'part paid' || v === 'part-paid' || v === 'deposit') return 'deposit';
  if (v === 'pending' || v === 'unpaid' || v === 'not paid' || v === 'awaiting payment') return 'unpaid';
  if (v === 'free') return 'free';
  if (v === 'refunded') return 'refunded';
  return null;
}

function blankConsents(): Person['consents'] {
  const mk = (): { granted: boolean; timestamp: null } => ({ granted: false, timestamp: null });
  return { medical: mk(), media: mk(), supervision: mk() } as Person['consents'];
}

export function makeTicketImportService(
  personRepo: IPersonRepository,
  churchRepo: IChurchRepository,
): TicketImportService {
  const real: ImportStore = { people: personRepo, churches: churchRepo, overrides: NO_OVERRIDES };
  return {
    async importTicketsCsv(actor, input, into) {
      assertCan(actor, 'import:run');
      const opts = TicketImportOptionsSchema.parse(input);
      const staged = into ? null : stage(real);
      const store = into ?? staged!;
      const rows = parseCsv(opts.csvData);
      if (rows.length === 0) throw new BadRequestError('CSV has no data rows');

      let created = 0;
      let updated = 0;
      let skipped = 0;
      const errors: TicketImportResult['errors'] = [];
      const warnings: TicketImportResult['warnings'] = [];
      const orphansCreated: string[] = [];

      const churches = await store.churches.findAll();
      const churchOverrideById = new Map<string, Person['accommodationKind']>();
      for (const c of churches) {
        if (c.accommodationOverride) churchOverrideById.set(c.id, c.accommodationOverride);
      }

      const allPersons = await store.people.findAll();
      const index = buildNameIndex(allPersons);
      const touched = new Map<string, Person>();
      const occurrencesSeen = new Set<string>();
      // Item A/B: how many Active ticket rows in THIS file resolved to each person (see the
      // duplicate-ticket note in the matched branch below).
      const ticketRowsByPerson = new Map<string, number>();
      /* EVERY invoice number this file gives each person, in row order. `Person.invoiceNumber`
         is a scalar, so on a two-ticket person the second ticket's number used to overwrite the
         first and became unreachable — the Invoice import matches on invoice number, so that
         invoice then fell through to the billing-contact-name tier and was LOST whenever the
         payer was a parent rather than the registrant (real case: Dylan Foo, $40, 2026-09).
         ⚠️ Rebuilt from THIS file every run, never appended to the stored array — same rule as
         `moneyByPerson` in the Invoice import. A ticket that disappears from the export (or is
         no longer Active) must drop its invoice back off, or a cancelled ticket keeps pulling
         money in forever. */
      const invoicesByPerson = new Map<string, string[]>();

      for (let i = 0; i < rows.length; i++) {
        const row = rows[i]!;
        const rowNum = i + 2;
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

          const eventOccurrenceRaw = field(row, 'Event Occurrence information', 'Event Occurrence', 'Occurrence', 'Event');
          if (eventOccurrenceRaw) occurrencesSeen.add(eventOccurrenceRaw);
          if (
            opts.eventOccurrence &&
            eventOccurrenceRaw.toLowerCase() !== opts.eventOccurrence.trim().toLowerCase()
          ) {
            warnings.push({
              code: 'occurrence-mismatch',
              row: rowNum,
              message:
                `Row occurrence "${eventOccurrenceRaw || '(blank)'}" does not match filter ` +
                `"${opts.eventOccurrence}", skipped`,
            });
            skipped++;
            continue;
          }

          // A cancelled/refunded ticket must never be treated as confirmed accommodation truth —
          // "Active" is the only value observed in a real export; anything else explicitly not
          // active is skipped so it can't silently overwrite a good value. Blank/unrecognized
          // (e.g. a differently-worded export) passes through unfiltered rather than blocking.
          const ticketStatusRaw = field(row, 'Ticket Status');
          if (ticketStatusRaw && ticketStatusRaw.trim().toLowerCase() !== 'active') {
            warnings.push({
              code: 'ticket-not-active',
              row: rowNum,
              message: `Ticket Status "${ticketStatusRaw}" is not Active, row skipped`,
            });
            skipped++;
            continue;
          }

          const now = nowISO();

          const ticketNumber = field(row, 'Ticket Number', 'Ticket #', 'ticketNumber', 'ticket_number');
          const invoiceNumber = field(row, 'Invoice Number', 'Invoice #', 'invoiceNumber', 'invoice_number');
          const ticketTypeRaw = field(row, 'Ticket Type', 'Type', 'ticketType', 'ticket_type');
          const parsedKind = ticketTypeRaw ? mapTicketType(ticketTypeRaw) : null;
          if (ticketTypeRaw && parsedKind === null) {
            warnings.push({
              code: 'unknown-ticket-type',
              row: rowNum,
              message: `Unrecognized Ticket Type "${ticketTypeRaw}", accommodation left unchanged`,
            });
          }
          const phoneRaw = field(row, 'Phone', 'Phone Number', 'Mobile', 'Mobile Number');
          const paymentStatusRaw = field(row, 'Invoice Payment Status', 'Payment Status', 'paymentStatus', 'Status');
          const parsedPaymentStatus = paymentStatusRaw ? mapPaymentStatus(paymentStatusRaw) : null;
          if (paymentStatusRaw && parsedPaymentStatus === null) {
            warnings.push({
              code: 'unknown-payment-status',
              row: rowNum,
              message: `Unrecognized Payment Status "${paymentStatusRaw}", left unchanged`,
            });
          }

          const match = findPersonMatch(index, { firstName, lastName, phone: phoneRaw });

          /* A-4 (ruling Q5): a FUZZY match is never applied — it would overwrite another
             student's ticket#, invoice#, payment status and confirmed kind. The matcher reports
             it as 'possible' (I3), so the row takes the orphan branch below with a
             'ticket-possible-match' warning for review. */
          if (match.status === 'matched') {
            const existing = touched.get(match.person.id) ?? match.person;
            /* Item A/B (2026-07-28) — SECOND ACTIVE TICKET FOR THE SAME PERSON.
               The "bought the wrong ticket, then bought the right one with a difference-only
               discount code" flow produces two Active ticket rows for one registrant. Matching
               already handles it correctly (same person, later row's ticket type wins — which is
               the corrected ticket), so no duplicate person is created. What was missing was any
               SIGNAL: the admin had no way to know a person's accommodation had been decided by
               one of two competing tickets. Warn, and flag for review so the roster gets a human
               check before it's trusted. */
            const dupTickets = (ticketRowsByPerson.get(match.person.id) ?? 0) + 1;
            ticketRowsByPerson.set(match.person.id, dupTickets);
            const seenInvoices = invoicesByPerson.get(match.person.id) ?? [];
            if (invoiceNumber && !seenInvoices.includes(invoiceNumber)) seenInvoices.push(invoiceNumber);
            invoicesByPerson.set(match.person.id, seenInvoices);
            // Bug 2: the church accommodation override applies to EVERYONE in the church
            // (students AND leaders), not just youth — matches import.service + allocate.
            const churchOverride = churchOverrideById.get(existing.churchId);

            // RAW, not the resolved effective value: this import owns accommodation_kind and must
            // never write an individual override back into its own column.
            // ⚠️ `!== undefined`, never `??` — a genuine `null` raw (accommodation_kind blank,
            // accommodation_override set) must NOT fall through to `existing.accommodationKind`
            // (the resolved/effective value), or a re-import with no ticket carries the override
            // back into this import's own column.
            let finalKind: Person['accommodationKind'] =
              existing.accommodationKindRaw !== undefined ? existing.accommodationKindRaw : (existing.accommodationKind ?? null);
            let finalConfidence: Person['accommodationKindConfidence'] = existing.accommodationKindConfidence;
            if (churchOverride) {
              finalKind = churchOverride;
              finalConfidence = 'confirmed';
              if (parsedKind && parsedKind !== churchOverride) {
                /* Severity 'note', so this group always sorts LAST. A blanket church override
                   is the ONLY thing separating "bought a tent ticket, sleeping in a classroom"
                   from "paid for an upgrade" — and it cannot tell them apart, because the
                   override applies to the whole church regardless of what anyone paid. Whether
                   a difference is owed depends on each family's arrangement, so this reports
                   the fact and asserts nothing about the money in either direction.
                   ⚠️ The message NAMES the person: the old wording ("Accommodation \"tent\"
                   overridden to \"classroom\"") identified nobody, which made the list
                   unusable as something to work through. */
                const isUpgradeQuestion = parsedKind === 'tent' && churchOverride === 'classroom';
                warnings.push({
                  code: 'accommodation-church-override',
                  row: rowNum,
                  message: isUpgradeQuestion
                    ? `${firstName} ${lastName} holds a "${ticketTypeRaw}" ticket but their church houses everyone in classrooms. Whether an upgrade is owed depends on their arrangement, so no amount is assumed either way.`
                    : `${firstName} ${lastName}: accommodation "${parsedKind}" overridden to "${churchOverride}" by the church override`,
                });
              }
            } else if (parsedKind != null) {
              // Ticket List always overwrites unconditionally — even over an existing 'guessed' value.
              finalKind = parsedKind;
              finalConfidence = 'confirmed';
            }

            // I1: field-ownership.ts decides what lands (blank ticket#/invoice#/status/type keep;
            // invoiceNumbers and the kind trio always land).
            const merged = applyRow('ticket', existing, {
              ticketNumber, invoiceNumber,
              paymentStatus: parsedPaymentStatus,
              registrationType: ticketTypeRaw,
              invoiceNumbers: seenInvoices.length > 0 ? [...seenInvoices] : null,
              accommodationKind: finalKind,
              accommodationKindRaw: finalKind,
              accommodationKindConfidence: finalConfidence,
              updatedAt: now,
            });

            if (dupTickets > 1) {
              const kindLabel = finalKind ?? 'unchanged';
              warnings.push({
                code: 'multiple-active-tickets',
                row: rowNum,
                message:
                  `${firstName} ${lastName} has ${dupTickets} active tickets in this file: ` +
                  `kept "${kindLabel}" from ticket ${ticketNumber ? '#' + ticketNumber : '(no number)'} (this row). Flagged for review.`,
              });
              merged.needsReview = true;
              merged.needsReviewReason =
                `Multiple active tickets found (${dupTickets}): accommodation taken from ticket ${ticketNumber ? '#' + ticketNumber : '(no number)'}`;
            }

            const firstTouch = !touched.has(merged.id);
            touched.set(merged.id, merged);
            addToIndex(index, merged);
            if (firstTouch) updated++;
          } else {
            const possible = match.status === 'possible' ? match : null;
            // OQ-57: an ambiguous name keeps the same code; only the text now says why.
            const ambiguous = match.status === 'no_match' && match.reason === 'ambiguous' ? match.candidates.length : 0;
            const whyNoMatch = ambiguous
              ? `No single match for "${firstName} ${lastName}": ${ambiguous} people share or nearly share this name and the phone did not tell them apart`
              : `No matching person found for "${firstName} ${lastName}"`;
            const possibleText = possible
              ? `possible match: ${possible.person.firstName} ${possible.person.lastName} (${possible.person.churchName || 'no church'})`
              : '';
            const person: Person = {
              id: newId('person'),
              firstName,
              lastName,
              gender: 'other',
              dateOfBirth: null,
              grade: null,
              zone: '',
              kind: 'youth',
              mobile: phoneRaw || null,
              email: null,
              suburb: null,
              postcode: null,
              state: null,
              medicalConditions: [],
              dietaryRequirements: [],
              otherMedications: null,
              medicareNumber: null,
              churchUnlistedNote: null,
              elvantoMeta: null,
              consents: blankConsents(),
              parentGuardianName: null,
              parentPhone: null,
              parentRelation: null,
              blueCardNumber: null,
              blueCardExpiry: null,
              churchId: '',
              churchName: '',
              paymentStatus: parsedPaymentStatus ?? 'unpaid',
              accommodationKind: parsedKind,
              accommodationKindRaw: parsedKind,
              accommodationLabel: null,
              registrationType: ticketTypeRaw || null,
              registrationCost: null,
              discountCode: null,
              ticketNumber: ticketNumber || null,
              invoiceNumber: invoiceNumber || null,
              invoiceNumbers: invoiceNumber ? [invoiceNumber] : null,
              accommodationKindConfidence: parsedKind ? 'confirmed' : null,
              discountAmount: null,
              amountPaid: null,
              feesAmount: null,
              taxAmount: null,
              needsReview: true,
              needsReviewReason:
                (ambiguous
                  ? `${ambiguous} people share or nearly share this name: no single match for ticket row ${rowNum} (ticket ${ticketNumber ? '#' + ticketNumber : '(no number)'}); `
                  : `No matching person found for ticket row ${rowNum} (ticket ${ticketNumber ? '#' + ticketNumber : '(no number)'}): `) +
                'created as an unmatched orphan' + (possible ? ` (${possibleText})` : ''),
              lifecycle: 'registered',
              atCamp: false,
              checkInHistory: [],
              signOutHistory: [],
              createdAt: now,
              updatedAt: now,
            };

            touched.set(person.id, person);
            addToIndex(index, person);
            orphansCreated.push(`${firstName} ${lastName}`);
            // One warning per row: the near-miss one replaces the generic orphan one (Gate A UX 3).
            warnings.push(possible
              ? {
                  code: 'ticket-possible-match',
                  row: rowNum,
                  message:
                    `"${firstName} ${lastName}": ${possibleText}. The spelling is not exact, so the ticket was not ` +
                    'attached to them; a "Needs review" entry was made instead. Fix the name in the Ticket List and import again.',
                }
              : {
                  code: 'unmatched-orphan-created',
                  row: rowNum,
                  message: `${whyNoMatch}. Created as an unmatched orphan`,
                });
            created++;
          }
        } catch (err) {
          errors.push({ row: rowNum, message: err instanceof Error ? err.message : String(err) });
          skipped++;
        }
      }

      if (!opts.eventOccurrence && occurrencesSeen.size > 1) {
        warnings.push({
          code: 'multiple-occurrences',
          row: 0,
          message:
            `Multiple event occurrences found in this file (${[...occurrencesSeen].join(', ')}). ` +
            'Consider using the eventOccurrence filter to import one at a time',
        });
      }

      if (touched.size > 0) await store.people.saveMany([...touched.values()]);
      if (!opts.dryRun) await staged?.flush();

      return { created, updated, skipped, dryRun: opts.dryRun, errors, warnings, orphansCreated };
    },
  };
}
