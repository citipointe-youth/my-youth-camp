import { describe, it, expect, beforeEach } from 'vitest';
import { makeImportService } from './import.service';
import { InMemoryPersonRepository, InMemoryChurchRepository, InMemoryAllocationOverrideRepository } from '../repositories/in-memory';
import type { Church } from '../core/entities/church';
import type { Actor } from '../core/entities/user';
import { ForbiddenError, BadRequestError, ImportDeleteConfirmError } from '../core/errors/app-error';
import { UNALLOCATED_CHURCH_ID } from './church-allocation';
import { CONSENT_COLUMNS } from './elvanto-mapping';

// ---------------------------------------------------------------------------
// ImportService tests — focus on the C1 fix: church/camper indexing, in-file
// dedup (last row wins), batched write, and correct created/updated/skipped counts.
// ---------------------------------------------------------------------------

function actor(role: Actor['role'], over: Partial<Actor> = {}): Actor {
  return { id: 'u', role, churchId: null, churchName: null, zone: null, displayName: role, ...over };
}

function church(over: Partial<Church>): Church {
  const now = '2026-01-01T00:00:00.000Z';
  return {
    id: 'c1', name: 'Victory', zone: 'Yellow',
    contacts: { male: { primary: { name: '', phone: '' }, backup: { name: '', phone: '' } }, female: { primary: { name: '', phone: '' }, backup: { name: '', phone: '' } } },
    createdAt: now, updatedAt: now, ...over,
  };
}

async function build(churches: Church[] = [church({ id: 'c1', name: 'Victory' })]) {
  const personRepo = new InMemoryPersonRepository();
  const churchRepo = new InMemoryChurchRepository();
  const overrideRepo = new InMemoryAllocationOverrideRepository();
  await personRepo.init();
  await churchRepo.init();
  await overrideRepo.init();
  for (const c of churches) await churchRepo.save(c);
  const rawSvc = makeImportService(personRepo, churchRepo, overrideRepo);
  // A-1: a missing consent column now stops the import. Most fixtures here predate that, so
  // `svc` appends the three consent headers (blank cells) when a fixture lacks them. Use
  // `rawSvc` to exercise the hard stop itself.
  const svc: typeof rawSvc = {
    ...rawSvc,
    importCsv: (a, input) => {
      const i = input as { csvData: string };
      return rawSvc.importCsv(a, { ...i, csvData: withConsentColumns(i.csvData) });
    },
  };
  return { svc, rawSvc, personRepo, churchRepo, overrideRepo };
}

function withConsentColumns(csv: string): string {
  const nl = csv.indexOf('\n');
  const header = nl < 0 ? csv : csv.slice(0, nl);
  const missing = CONSENT_COLUMNS.filter((c) => !header.includes(c));
  if (missing.length === 0) return csv;
  return `${header},${missing.join(',')}${nl < 0 ? '' : csv.slice(nl)}`;
}

describe('ImportService.importCsv — RBAC + validation', () => {
  it('forbids roles without import:run (church, zoneLeader)', async () => {
    const { svc } = await build();
    for (const role of ['church', 'zoneLeader'] as const) {
      await expect(svc.importCsv(actor(role), { csvData: 'First Name,Last Name\nA,B' })).rejects.toBeInstanceOf(ForbiddenError);
    }
  });

  it('throws BadRequest when there are no data rows', async () => {
    const { svc } = await build();
    await expect(svc.importCsv(actor('admin'), { csvData: 'First Name,Last Name' })).rejects.toBeInstanceOf(BadRequestError);
  });
});

describe('ImportService.importCsv — create / counts', () => {
  let h: Awaited<ReturnType<typeof build>>;
  beforeEach(async () => { h = await build(); });

  it('creates new campers and resolves churchId by church name', async () => {
    const csv = 'First Name,Last Name,Church,Zone,Grade\nAda,Lovelace,Victory,Yellow,9\nGrace,Hopper,Victory,Yellow,8';
    const res = await h.svc.importCsv(actor('admin'), { csvData: csv });
    expect(res).toMatchObject({ created: 2, updated: 0, skipped: 0 });
    const all = await h.personRepo.findAll();
    expect(all).toHaveLength(2);
    expect(all.every((c) => c.churchId === 'c1')).toBe(true);
  });

  it('records an error + skip for a row missing a name', async () => {
    const csv = 'First Name,Last Name,Church\nAda,,Victory\nGrace,Hopper,Victory';
    const res = await h.svc.importCsv(actor('admin'), { csvData: csv });
    expect(res.created).toBe(1);
    expect(res.skipped).toBe(1);
    expect(res.errors).toHaveLength(1);
    expect(res.errors[0]!.row).toBe(2);
  });

  it('C1: de-duplicates rows for the same person in one file (last row wins, one create)', async () => {
    const csv = 'First Name,Last Name,Church,Grade\nAda,Lovelace,Victory,9\nAda,Lovelace,Victory,11';
    const res = await h.svc.importCsv(actor('admin'), { csvData: csv });
    expect(res.created).toBe(1); // not 2 — same person de-duped
    const all = await h.personRepo.findAll();
    expect(all).toHaveLength(1);
    expect(all[0]!.grade).toBe(11); // last row wins
  });

  it('title-cases an ALL-CAPS name on import (JOHN SMITH -> John/Smith)', async () => {
    const csv = 'First Name,Last Name,Church,Grade\nJOHN,SMITH,Victory,9';
    const res = await h.svc.importCsv(actor('admin'), { csvData: csv });
    expect(res.created).toBe(1);
    const all = await h.personRepo.findAll();
    expect(all[0]!.firstName).toBe('John');
    expect(all[0]!.lastName).toBe('Smith');
  });
});

describe('ImportService.importCsv — same-name disambiguation by phone', () => {
  let h: Awaited<ReturnType<typeof build>>;
  beforeEach(async () => { h = await build(); });

  it('creates TWO people with the same name in the same church when phones differ', async () => {
    const csv =
      'First Name,Last Name,Church,Mobile,Grade\n' +
      'Sam,Lee,Victory,0400 111 111,9\n' +
      'Sam,Lee,Victory,0400 222 222,11';
    const res = await h.svc.importCsv(actor('admin'), { csvData: csv });
    expect(res.created).toBe(2); // distinct phones => two distinct people
    expect((await h.personRepo.findAll())).toHaveLength(2);
  });

  it('treats same name + same church + same phone as ONE person (collapsed)', async () => {
    const csv =
      'First Name,Last Name,Church,Mobile,Grade\n' +
      'Sam,Lee,Victory,0400 111 111,9\n' +
      'Sam,Lee,Victory,0400111111,11'; // same digits, different formatting
    const res = await h.svc.importCsv(actor('admin'), { csvData: csv });
    expect(res.created).toBe(1);
    const all = await h.personRepo.findAll();
    expect(all).toHaveLength(1);
    expect(all[0]!.grade).toBe(11);
  });

  it('a single existing person updates even when the re-import omits the phone', async () => {
    await h.svc.importCsv(actor('admin'), { csvData: 'First Name,Last Name,Church,Mobile,Grade\nAda,Lovelace,Victory,0400 999 999,9' });
    const res = await h.svc.importCsv(actor('admin'), {
      csvData: 'First Name,Last Name,Church,Grade\nAda,Lovelace,Victory,12', // no Mobile column
      updateExisting: true,
    });
    expect(res).toMatchObject({ created: 0, updated: 1 });
    const all = await h.personRepo.findAll();
    expect(all).toHaveLength(1);
    expect(all[0]!.grade).toBe(12);
  });

  it('updates the phone-matching twin and deletes the absent twin on re-import', async () => {
    await h.svc.importCsv(actor('admin'), {
      csvData:
        'First Name,Last Name,Church,Mobile,Grade\n' +
        'Sam,Lee,Victory,0400 111 111,9\n' +
        'Sam,Lee,Victory,0400 222 222,9',
    });
    const res = await h.svc.importCsv(actor('admin'), {
      // Only 0400 222 222 in the CSV — 0400 111 111 is absent and should be deleted
      csvData: 'First Name,Last Name,Church,Mobile,Grade\nSam,Lee,Victory,0400 222 222,12',
      updateExisting: true,
      confirmDeletes: 1, // 1 of 2 is a quarter or more (DR-?1)
    });
    // The absent twin (0400 111 111) is deleted; deleted count reflects it
    expect(res).toMatchObject({ created: 0, updated: 1, deleted: 1 });
    const all = await h.personRepo.findAll();
    expect(all).toHaveLength(1);
    expect(all[0]!.grade).toBe(12); // the phone-matched twin updated
  });
});

describe('ImportService.importCsv — updateExisting', () => {
  it('skips an existing camper when updateExisting is false', async () => {
    const h = await build();
    await h.svc.importCsv(actor('admin'), { csvData: 'First Name,Last Name,Church,Grade\nAda,Lovelace,Victory,9' });
    const res = await h.svc.importCsv(actor('admin'), { csvData: 'First Name,Last Name,Church,Grade\nAda,Lovelace,Victory,12' });
    expect(res).toMatchObject({ created: 0, updated: 0, skipped: 1 });
    const all = await h.personRepo.findAll();
    expect(all[0]!.grade).toBe(9); // unchanged
  });

  it('updates an existing camper when updateExisting is true', async () => {
    const h = await build();
    await h.svc.importCsv(actor('admin'), { csvData: 'First Name,Last Name,Church,Grade\nAda,Lovelace,Victory,9' });
    const res = await h.svc.importCsv(actor('admin'), { csvData: 'First Name,Last Name,Church,Grade\nAda,Lovelace,Victory,12', updateExisting: true });
    expect(res).toMatchObject({ created: 0, updated: 1, skipped: 0 });
    const all = await h.personRepo.findAll();
    expect(all).toHaveLength(1);
    expect(all[0]!.grade).toBe(12);
  });
});

describe('ImportService.importCsv — dryRun', () => {
  it('dryRun:true returns counts but does NOT persist any persons', async () => {
    const { svc, personRepo } = await build();
    const res = await svc.importCsv(actor('admin'), {
      csvData: 'First Name,Last Name,Church,Grade\nAda,Lovelace,Victory,9',
      dryRun: true,
    });
    expect(res.dryRun).toBe(true);
    expect(res.created).toBe(1);
    const all = await personRepo.findAll();
    expect(all).toHaveLength(0); // nothing written
  });

  it('dryRun:true flags unrecognised church names as phantomChurches with a warning', async () => {
    const { svc, churchRepo } = await build([]);
    const res = await svc.importCsv(actor('admin'), {
      csvData: 'First Name,Last Name,Church,Grade\nAda,Lovelace,New Church,9',
      dryRun: true,
    });
    expect(res.phantomChurches).toContain('New Church');
    expect(res.warnings.length).toBeGreaterThan(0);
    const churches = await churchRepo.findAll();
    expect(churches).toHaveLength(0); // not created in dry-run
  });

  it('dryRun result has dryRun:true in the returned object', async () => {
    const { svc } = await build();
    const res = await svc.importCsv(actor('admin'), {
      csvData: 'First Name,Last Name,Church\nAda,Lovelace,Victory',
      dryRun: true,
    });
    expect(res.dryRun).toBe(true);
  });
});

describe('ImportService.importCsv — church accommodation override', () => {
  const HDR = 'First Name,Last Name,Church,Gender,School Grade,Type';

  it('forces a STUDENT to the church override when the CSV kind differs (with a warning)', async () => {
    const h = await build([church({ id: 'c1', name: 'Victory', accommodationOverride: 'classroom' })]);
    const res = await h.svc.importCsv(actor('admin'), { csvData: `${HDR}\nAda,Lovelace,Victory,Female,9,Tent` });
    const p = (await h.personRepo.findAll())[0]!;
    expect(p.accommodationKind).toBe('classroom');
    expect(res.warnings.some((w) => w.message.includes('overridden'))).toBe(true);
  });

  it('applies the override even when the CSV has no Type value (no warning)', async () => {
    const h = await build([church({ id: 'c1', name: 'Victory', accommodationOverride: 'tent' })]);
    const res = await h.svc.importCsv(actor('admin'), { csvData: `${HDR}\nAda,Lovelace,Victory,Female,9,` });
    const p = (await h.personRepo.findAll())[0]!;
    expect(p.accommodationKind).toBe('tent');
    expect(res.warnings.some((w) => w.message.includes('overridden'))).toBe(false);
  });

  it('Bug 2 (2026-07-17): also forces a LEADER to the church override (with a warning) — was students-only', async () => {
    const h = await build([church({ id: 'c1', name: 'Victory', accommodationOverride: 'classroom' })]);
    const res = await h.svc.importCsv(actor('admin'), { csvData: `${HDR}\nAlelia,Ino,Victory,Female,18+ Leader,Tent` });
    const p = (await h.personRepo.findAll())[0]!;
    expect(p.kind).toBe('leader');
    expect(p.accommodationKind).toBe('classroom');
    expect(res.warnings.some((w) => w.message.includes('overridden'))).toBe(true);
  });

  it('keeps the CSV kind when the church has no override', async () => {
    const h = await build(); // default church, no override
    await h.svc.importCsv(actor('admin'), { csvData: `${HDR}\nAda,Lovelace,Victory,Female,9,Tent` });
    const p = (await h.personRepo.findAll())[0]!;
    expect(p.accommodationKind).toBe('tent');
  });

  it('applies the override on a re-import update (updateExisting:true)', async () => {
    const h = await build([church({ id: 'c1', name: 'Victory', accommodationOverride: 'classroom' })]);
    await h.svc.importCsv(actor('admin'), { csvData: `${HDR}\nAda,Lovelace,Victory,Female,9,Tent` });
    await h.svc.importCsv(actor('admin'), { csvData: `${HDR}\nAda,Lovelace,Victory,Female,9,Tent`, updateExisting: true });
    const p = (await h.personRepo.findAll())[0]!;
    expect(p.accommodationKind).toBe('classroom');
  });
});

describe('ImportService.importCsv — Elvanto export shape', () => {
  const ELVANTO_HEADER =
    'Date Submitted,Submission Status,Person,Person Status,First Name,Last Name,Gender,Date of Birth,School Grade,Mobile Number,Email Address,Suburb,Postcode,State,Medicare Number,Medical Conditions,Dietary Requirements,List Other Medical Conditions or Medication Taken,Attendee\'s Church,"If from a church not listed, please specify church name & Youth Pastor",Blue Card/Working with Children Card Number,Blue Card/Working with Children Card Expiry,I give medical consent for my child as listed above.,I give photography and video consent for my child as listed above.,I understand and agree to the Supervision policy.,Parent/Guardian Name,Relation to Child,Parent/Guardian Phone Number,Today\'s Date';

  // Liam: youth, grade 11, medical list + dietary sentence, consents all Yes, known church.
  const LIAM =
    '21/06/2026,Pending,"Est, Liam",Pending,Liam,Est,Male,30/09/2009,11,0402113441,liam@x.com,Carindale,4152,QLD,4148431533,"Anaphylaxis, Dairy Intolerance, Egg Allergy, Nut Allergy",No dairy no eggs no nuts no fish no sesame,,Victory,,,,Yes,Yes,Yes,Penny Est,Mother,0413510011,21/06/2026';
  // Alelia: LEADER (18+ Leader), blank Person cell, church NOT in system, blue card, dietary blank.
  const ALELIA =
    '21/06/2026,Pending,,Pending,Alelia,Ino,Female,31/12/2006,18+ Leader,0434998611,ale@x.com,Woodhill,4285,QLD,4285242212,"Gluten Intolerance, Lactose Intolerance",,,REDACTED Church,Josh Gazzard,2532285 / 2,30/04/2029,Yes,Yes,Yes,Nyree Ino,Mother,0481092411,21/06/2026';
  // Cooper: dietary "NA" (junk), multi-line Other meds. Quoted field spans two lines.
  const COOPER =
    '21/06/2026,Pending,"Haw, Cooper",Pending,Cooper,Haw,Male,24/03/2010,11,0499 259 222,coop@x.com,Morayfield,4506,Queensland,2582677511,,NA,"Ritalin\nFluexotine",Victory,,,,Yes,Yes,Yes,Tracy-Lee Ba,Mother,0448835711,21/06/2026';

  it('imports a youth with all fields normalized', async () => {
    const { svc, personRepo } = await build();
    const res = await svc.importCsv(actor('admin'), { csvData: `${ELVANTO_HEADER}\n${LIAM}` });
    expect(res.created).toBe(1);
    const p = (await personRepo.findAll())[0]!;
    expect(p.kind).toBe('youth');
    expect(p.grade).toBe(11);
    expect(p.dateOfBirth).toBe('2009-09-30');
    expect(p.gender).toBe('male');
    expect(p.churchId).toBe('c1');
    expect(p.suburb).toBe('Carindale');
    expect(p.postcode).toBe('4152');
    expect(p.state).toBe('QLD');
    expect(p.medicareNumber).toBe('4148431533');
    expect(p.medicalConditions).toEqual(['Anaphylaxis, Dairy Intolerance, Egg Allergy, Nut Allergy']);
    expect(p.dietaryRequirements).toEqual(['No dairy no eggs no nuts no fish no sesame']);
    expect(p.parentRelation).toBe('Mother');
    expect(p.parentPhone).toBe('0413510011');
    expect(p.consents.medical.granted).toBe(true);
    expect(p.consents.media.granted).toBe(true);
    expect(p.consents.supervision.granted).toBe(true);
  });

  it('detects a leader and auto-creates an unknown church', async () => {
    const { svc, personRepo, churchRepo } = await build();
    const res = await svc.importCsv(actor('admin'), { csvData: `${ELVANTO_HEADER}\n${ALELIA}` });
    expect(res.created).toBe(1);
    expect(res.churchesCreated).toContain('REDACTED Church');
    expect(res.warnings.length).toBeGreaterThan(0);
    const p = (await personRepo.findAll())[0]!;
    expect(p.kind).toBe('leader');
    expect(p.grade).toBeNull();
    expect(p.blueCardNumber).toBe('2532285 / 2');
    expect(p.blueCardExpiry).toBe('2029-04-30');
    expect(p.churchUnlistedNote).toBe('Josh Gazzard');
    const created = await churchRepo.findAll();
    const kh = created.find((c) => c.name === 'REDACTED Church')!;
    expect(kh).toBeTruthy();
    expect(p.churchId).toBe(kh.id);
    // The "unlisted church / youth pastor" free-text note is preserved on the PERSON
    // (asserted above); the auto-created church no longer stores a youth-pastor field.
  });

  it('strips junk dietary and preserves multi-line medication text', async () => {
    const { svc, personRepo } = await build();
    await svc.importCsv(actor('admin'), { csvData: `${ELVANTO_HEADER}\n${COOPER}` });
    const p = (await personRepo.findAll())[0]!;
    expect(p.dietaryRequirements).toEqual([]); // "NA" → empty
    expect(p.medicalConditions).toEqual([]);   // blank
    expect(p.otherMedications).toBe('Ritalin\nFluexotine');
    expect(p.mobile).toBe('0499 259 222');
  });
});

/* A-1 (camp arch 2026-11-07, report bug 1, ruling Q3 + IA OQ-2): consents on a Form re-import.
   Blank cell keeps the earlier value AND timestamp; an explicit non-blank answer applies (No
   revokes); a missing/renamed consent column stops the import before anything is written. */
describe('ImportService.importCsv — consents tri-state (A-1)', () => {
  const H = `First Name,Last Name,Church,Grade,Date Submitted,${CONSENT_COLUMNS.join(',')}`;

  it('a blank consent cell on re-import keeps the earlier grant and its timestamp', async () => {
    const { svc, personRepo } = await build();
    await svc.importCsv(actor('admin'), { csvData: `${H}\nAda,Lovelace,Victory,9,01/08/2026,Yes,Yes,Yes` });
    await svc.importCsv(actor('admin'), { csvData: `${H}\nAda,Lovelace,Victory,9,01/09/2026,,,`, updateExisting: true });
    const p = (await personRepo.findAll())[0]!;
    for (const t of ['medical', 'media', 'supervision'] as const) {
      expect(p.consents[t]).toEqual({ granted: true, timestamp: '2026-08-01T00:00:00.000Z' });
    }
  });

  it('an explicit No on re-import revokes (an answer, not a silent revoke)', async () => {
    const { svc, personRepo } = await build();
    await svc.importCsv(actor('admin'), { csvData: `${H}\nAda,Lovelace,Victory,9,01/08/2026,Yes,Yes,Yes` });
    await svc.importCsv(actor('admin'), { csvData: `${H}\nAda,Lovelace,Victory,9,01/09/2026,No,,Yes`, updateExisting: true });
    const p = (await personRepo.findAll())[0]!;
    expect(p.consents.medical).toEqual({ granted: false, timestamp: null });
    expect(p.consents.media.granted).toBe(true);
    expect(p.consents.supervision).toEqual({ granted: true, timestamp: '2026-09-01T00:00:00.000Z' });
  });

  it('a missing consent column stops the import (dry run and commit), nothing written', async () => {
    const { rawSvc, personRepo } = await build();
    const csv = 'First Name,Last Name,Church,Grade,' +
      'I give photography and video consent for my child as listed above.,' +
      'I understand and agree to the Supervision policy.\nAda,Lovelace,Victory,9,Yes,Yes';
    for (const dryRun of [true, false]) {
      await expect(rawSvc.importCsv(actor('admin'), { csvData: csv, dryRun })).rejects.toThrow(
        /I give medical consent for my child as listed above\./,
      );
    }
    expect(await personRepo.findAll()).toHaveLength(0);
  });
});

describe('ImportService.importCsv — blank-cell guard on update (no clobbering)', () => {
  let h: Awaited<ReturnType<typeof build>>;
  beforeEach(async () => { h = await build(); });

  it('a blank Gender cell on re-import preserves the existing gender (does not reset to "other")', async () => {
    await h.svc.importCsv(actor('admin'), {
      csvData: 'First Name,Last Name,Church,Gender,Grade\nAda,Lovelace,Victory,Female,9',
    });
    const res = await h.svc.importCsv(actor('admin'), {
      csvData: 'First Name,Last Name,Church,Grade\nAda,Lovelace,Victory,10', // no Gender column
      updateExisting: true,
    });
    expect(res).toMatchObject({ created: 0, updated: 1 });
    const p = (await h.personRepo.findAll())[0]!;
    expect(p.gender).toBe('female'); // preserved, not reset to 'other'
    expect(p.grade).toBe(10); // the field that WAS present still updates
  });

  it('a brand-new person with a blank Gender cell still defaults to "other"', async () => {
    const res = await h.svc.importCsv(actor('admin'), {
      csvData: 'First Name,Last Name,Church,Grade\nGrace,Hopper,Victory,8', // no Gender column
    });
    expect(res.created).toBe(1);
    const p = (await h.personRepo.findAll())[0]!;
    expect(p.gender).toBe('other');
  });

  it('a non-blank Gender cell on re-import still overwrites as before', async () => {
    await h.svc.importCsv(actor('admin'), {
      csvData: 'First Name,Last Name,Church,Gender,Grade\nAda,Lovelace,Victory,Female,9',
    });
    const res = await h.svc.importCsv(actor('admin'), {
      csvData: 'First Name,Last Name,Church,Gender,Grade\nAda,Lovelace,Victory,Male,10',
      updateExisting: true,
    });
    expect(res).toMatchObject({ created: 0, updated: 1 });
    const p = (await h.personRepo.findAll())[0]!;
    expect(p.gender).toBe('male');
  });

  it('parses the panadol/ibuprofen/antihistamine consent column, and a later blank re-import never clobbers a recorded yes/no', async () => {
    const created = await h.svc.importCsv(actor('admin'), {
      csvData:
        'First Name,Last Name,Church,Do you consent to your child being given these medications as needed?\n' +
        'Ada,Lovelace,Victory,"Yes, I consent to my child being given these medications as needed."',
    });
    expect(created.created).toBe(1);
    expect((await h.personRepo.findAll())[0]!.medicationConsent).toBe('yes');

    // A re-import where the column is missing entirely (e.g. an older export) must not reset
    // the recorded answer back to "not specified".
    const res = await h.svc.importCsv(actor('admin'), {
      csvData: 'First Name,Last Name,Church,Grade\nAda,Lovelace,Victory,9',
      updateExisting: true,
    });
    expect(res).toMatchObject({ created: 0, updated: 1 });
    const p = (await h.personRepo.findAll())[0]!;
    expect(p.medicationConsent).toBe('yes');
    expect(p.grade).toBe(9);
  });

  it('a brand-new person with the medication-consent column blank imports as "not specified" (null), not "no"', async () => {
    const res = await h.svc.importCsv(actor('admin'), {
      csvData:
        'First Name,Last Name,Church,Do you consent to your child being given these medications as needed?\n' +
        'Grace,Hopper,Victory,',
    });
    expect(res.created).toBe(1);
    expect((await h.personRepo.findAll())[0]!.medicationConsent).toBeNull();
  });

  it('a non-blank medication-consent cell on re-import still overwrites as before', async () => {
    await h.svc.importCsv(actor('admin'), {
      csvData:
        'First Name,Last Name,Church,Do you consent to your child being given these medications as needed?\n' +
        'Ada,Lovelace,Victory,"Yes, I consent to my child being given these medications as needed."',
    });
    const res = await h.svc.importCsv(actor('admin'), {
      csvData:
        'First Name,Last Name,Church,Do you consent to your child being given these medications as needed?\n' +
        'Ada,Lovelace,Victory,"No, I do not consent to my child being given these medications."',
      updateExisting: true,
    });
    expect(res).toMatchObject({ created: 0, updated: 1 });
    expect((await h.personRepo.findAll())[0]!.medicationConsent).toBe('no');
  });

  it('blank Mobile/Email/Suburb/State cells on re-import preserve existing values', async () => {
    await h.svc.importCsv(actor('admin'), {
      csvData:
        'First Name,Last Name,Church,Mobile,Email Address,Suburb,State,Grade\n' +
        'Ada,Lovelace,Victory,0400 111 111,ada@example.com,Newtown,QLD,9',
    });
    const res = await h.svc.importCsv(actor('admin'), {
      // Same phone (so the same-name pool still resolves to this one person), but
      // Email/Suburb/State columns are missing entirely from this re-upload.
      csvData: 'First Name,Last Name,Church,Mobile,Grade\nAda,Lovelace,Victory,0400 111 111,11',
      updateExisting: true,
    });
    expect(res).toMatchObject({ created: 0, updated: 1 });
    const p = (await h.personRepo.findAll())[0]!;
    expect(p.mobile).toBe('0400 111 111');
    expect(p.email).toBe('ada@example.com');
    expect(p.suburb).toBe('Newtown');
    expect(p.state).toBe('QLD');
    expect(p.grade).toBe(11);
  });

  it('a blank School Grade cell on re-import preserves the existing grade and kind', async () => {
    await h.svc.importCsv(actor('admin'), {
      csvData: 'First Name,Last Name,Church,Grade\nAda,Lovelace,Victory,9',
    });
    const res = await h.svc.importCsv(actor('admin'), {
      csvData: 'First Name,Last Name,Church,Mobile\nAda,Lovelace,Victory,0400 555 555', // no Grade column
      updateExisting: true,
    });
    expect(res).toMatchObject({ created: 0, updated: 1 });
    const p = (await h.personRepo.findAll())[0]!;
    expect(p.grade).toBe(9);
    expect(p.kind).toBe('youth');
    expect(p.mobile).toBe('0400 555 555'); // the field that WAS present still updates
  });
});

describe('ImportService.importCsv — null raw with an individual override (fix round)', () => {
  it('does not let a null accommodationKindRaw fall through to the resolved (overridden) accommodationKind on re-import', async () => {
    const h = await build([church({ id: 'c1', name: 'Victory' })]); // no CHURCH override
    // Create the person, then simulate the mapper state for someone with an INDIVIDUAL
    // accommodation override and no ticket-derived value at all: the raw column is genuinely
    // null, but accommodationKind reads as the resolved 'classroom'.
    await h.svc.importCsv(actor('admin'), { csvData: 'First Name,Last Name,Church\nAda,Lovelace,Victory' });
    const before = (await h.personRepo.findAll())[0]!;
    await h.personRepo.save({
      ...before,
      accommodationKind: 'classroom',
      accommodationKindRaw: null,
      accommodationOverride: 'classroom',
    });

    // Re-import with no Type column at all — the Form CSV has nothing to say about it.
    const res = await h.svc.importCsv(actor('admin'), {
      csvData: 'First Name,Last Name,Church\nAda,Lovelace,Victory',
      updateExisting: true,
    });
    expect(res).toMatchObject({ created: 0, updated: 1 });
    const after = (await h.personRepo.findAll())[0]!;
    expect(after.accommodationKind).toBe('classroom'); // read resolves override ?? raw (B4)
    expect(after.accommodationKindRaw).toBeNull();
    // The override itself is untouched — the Form import never reads or writes it.
    expect(after.accommodationOverride).toBe('classroom');
  });
});

describe('ImportService.importCsv — Form is seed-only for Ticket/Invoice-owned fields (B-16)', () => {
  const HDR = 'First Name,Last Name,Church,Type,Cost,Code';

  it('a Form-only re-import does not overwrite ticket type, cost, discount code, raw kind, or the confirmed flag', async () => {
    const h = await build();
    await h.svc.importCsv(actor('admin'), { csvData: `${HDR}
Ada,Lovelace,Victory,Tent,100,FORM1` });
    // Ticket + Invoice imports have since set their own values (kind confirmed).
    const before = (await h.personRepo.findAll())[0]!;
    await h.personRepo.save({
      ...before,
      registrationType: 'Classroom Student',
      registrationCost: 150,
      discountCode: 'INV9',
      accommodationKind: 'classroom',
      accommodationKindRaw: 'classroom',
      accommodationKindConfidence: 'confirmed',
    });
    // Form-only re-import with different non-blank cells.
    await h.svc.importCsv(actor('admin'), { csvData: `${HDR}
Ada,Lovelace,Victory,Tent,200,FORM2`, updateExisting: true });
    const after = (await h.personRepo.findAll())[0]!;
    expect(after.registrationType).toBe('Classroom Student');
    expect(after.registrationCost).toBe(150);
    expect(after.discountCode).toBe('INV9');
    expect(after.accommodationKindRaw).toBe('classroom'); // raw stored column, not the derived kind
    expect(after.accommodationKind).toBe('classroom');
    expect(after.accommodationKindConfidence).toBe('confirmed');
  });

  it('seeds the four fields on create and when the stored value is blank', async () => {
    const h = await build();
    await h.svc.importCsv(actor('admin'), { csvData: 'First Name,Last Name,Church\nAda,Lovelace,Victory' });
    const blank = (await h.personRepo.findAll())[0]!;
    expect(blank.registrationType ?? null).toBeNull();
    expect(blank.accommodationKindRaw ?? null).toBeNull();
    await h.svc.importCsv(actor('admin'), { csvData: `${HDR}
Ada,Lovelace,Victory,Tent,100,FORM1`, updateExisting: true });
    const after = (await h.personRepo.findAll())[0]!;
    expect(after.registrationType).toBe('Tent');
    expect(after.registrationCost).toBe(100);
    expect(after.discountCode).toBe('FORM1');
    expect(after.accommodationKind).toBe('tent');
    expect(after.accommodationKindRaw).toBe('tent');
  });
});

describe('import: unallocated + overrides', () => {
  // The multi-word note column is quoted, exactly as a real Elvanto export has it.
  const HEADER = 'First Name,Last Name,Gender,School Grade,Mobile Number,Attendee\'s Church,"If from a church not listed, please specify church name & Youth Pastor"';

  function savedOverride(personId: string) {
    return {
      id: 'o1', personId, firstNameKey: 'john', lastNameKey: 'smith', mobileKey: '0411928301',
      assignedChurchId: 'c1', assignedChurchName: 'Grace Point', formChurch: 'OTHER - please specify below',
      kind: 'unallocated' as const, note: null, createdBy: 'Admin', createdAt: 't', updatedAt: 't',
    };
  }

  it('routes an OTHER registrant to the unallocated sentinel instead of creating a junk church', async () => {
    const { svc, personRepo, churchRepo } = await build();
    const csv = `${HEADER}\nJohn,Smith,Male,9,0411928301,OTHER - please specify below,Hope Church Ps Josh`;
    await svc.importCsv(actor('admin'), { csvData: csv, updateExisting: true });
    const john = (await personRepo.findAll()).find((p) => p.firstName === 'John')!;
    expect(john.churchId).toBe(UNALLOCATED_CHURCH_ID);
    expect(john.zone).toBe('');
    expect(john.churchUnlistedNote).toContain('Hope');
    expect((await churchRepo.findAll()).some((c) => c.name.toLowerCase().includes('other'))).toBe(false);
  });

  it('re-applies a saved override on re-import: person keeps their church, is not deleted or duplicated', async () => {
    const { svc, personRepo, overrideRepo } = await build([church({ id: 'c1', name: 'Grace Point', zone: 'Blue' })]);
    const csv = `${HEADER}\nJohn,Smith,Male,9,0411928301,OTHER - please specify below,Hope`;
    await svc.importCsv(actor('admin'), { csvData: csv, updateExisting: true });
    const john = (await personRepo.findAll()).find((p) => p.firstName === 'John')!;
    expect(john.churchId).toBe(UNALLOCATED_CHURCH_ID);

    // Admin allocates John to Grace Point (person move + override store).
    await personRepo.save({ ...john, churchId: 'c1', churchName: 'Grace Point', zone: 'Blue' });
    await overrideRepo.save(savedOverride(john.id));

    // Re-import the SAME form (John's row still says OTHER).
    await svc.importCsv(actor('admin'), { csvData: csv, updateExisting: true });

    const after = await personRepo.findAll();
    expect(after).toHaveLength(1);                 // no duplicate
    expect(after[0]!.id).toBe(john.id);            // same person, updated in place
    expect(after[0]!.churchId).toBe('c1');         // manual church retained
    expect(after[0]!.zone).toBe('Blue');
    expect(await overrideRepo.findAll()).toHaveLength(1); // not pruned — person still present
  });

  it('prunes an override when its person withdraws (absent from the re-imported file)', async () => {
    const { svc, personRepo, overrideRepo } = await build([church({ id: 'c1', name: 'Grace Point', zone: 'Blue' })]);
    const csv1 = `${HEADER}\nJohn,Smith,Male,9,0411928301,OTHER - please specify below,Hope`;
    await svc.importCsv(actor('admin'), { csvData: csv1, updateExisting: true });
    const john = (await personRepo.findAll()).find((p) => p.firstName === 'John')!;
    await overrideRepo.save(savedOverride(john.id));

    // Re-import with John absent (a different registrant only).
    const csv2 = `${HEADER}\nMary,Jones,Female,10,0422000000,Grace Point,`;
    await svc.importCsv(actor('admin'), { csvData: csv2, updateExisting: true, confirmDeletes: 1 });
    expect(await overrideRepo.findAll()).toHaveLength(0);
  });
});

/* Item A follow-up (2026-07-28) — NAME who is about to be deleted.
   The Form import is authoritative: anyone absent from the file is removed. The result carried
   only a `deleted` COUNT, so a spelling change or a wrong export could silently drop real
   registrants and the admin would only find out afterwards. Each absent person now gets its own
   warning row, visible in the dry-run preview BEFORE anything is confirmed. */
describe('ImportService.importCsv — warns by name about pending deletions', () => {
  const seed = 'First Name,Last Name,Church,Grade\nSam,Lee,Victory,9\nJo,Kim,Victory,10';

  it('names each absent person in a warning, and does so on a DRY RUN before any deletion', async () => {
    const { svc, personRepo } = await build();
    await svc.importCsv(actor('admin'), { csvData: seed });

    const res = await svc.importCsv(actor('admin'), {
      csvData: 'First Name,Last Name,Church,Grade\nSam,Lee,Victory,9',
      dryRun: true,
    });
    expect(res.deleted).toBe(1);
    expect(res.warnings.some((w) => /Jo Kim/.test(w.message) && /DELETED/.test(w.message))).toBe(true);
    // Dry run: nobody was actually removed.
    expect(await personRepo.findAll()).toHaveLength(2);
  });

  it('raises no deletion warning when everyone in the DB is still in the file', async () => {
    const { svc } = await build();
    await svc.importCsv(actor('admin'), { csvData: seed });
    const res = await svc.importCsv(actor('admin'), { csvData: seed, updateExisting: true });
    expect(res.deleted).toBe(0);
    expect(res.warnings.filter((w) => /will be DELETED/.test(w.message))).toEqual([]);
  });
});

/* Task 9: protect overridden/cancelled people from the Form import's delete sweep.
   The Form export is Elvanto's view of who is registered, so a cancelled student or someone
   with a hand-set individual override is exactly the person who stops appearing in it — and the
   delete sweep above must never take their record (and the override/refund/cancellation stamped
   on it) with it. */
describe('ImportService.importCsv — protects overridden/cancelled people from the delete sweep', () => {
  async function seedPerson(
    h: Awaited<ReturnType<typeof build>>,
    over: { firstName: string; lastName: string } & Record<string, unknown>,
  ) {
    await h.svc.importCsv(actor('admin'), {
      csvData: `First Name,Last Name,Church,Grade\n${over.firstName},${over.lastName},Victory,9`,
    });
    const all = await h.personRepo.findAll();
    const created = all.find((p) => p.firstName === over.firstName && p.lastName === over.lastName)!;
    const updated = { ...created, ...over };
    // P3: a save on an existing id never writes presence, so the fixture re-inserts the row.
    await h.personRepo.delete(created.id);
    await h.personRepo.save(updated);
    return updated;
  }

  function csvWithNobody() {
    // A non-empty CSV (importCsv rejects a file with no data rows) naming someone who matches
    // none of the seeded people, so every seeded person is genuinely absent from this "upload".
    return 'First Name,Last Name,Church,Grade\nNobody,Placeholder,Victory,9';
  }

  it('never deletes an absent person who carries an override, a refund or a cancellation', async () => {
    const h = await build();
    // Someone withdrew, was refunded, and is no longer in the church's Elvanto export.
    const keep = await seedPerson(h, { firstName: 'Cancelled', lastName: 'Camper', lifecycle: 'cancelled' });
    const overridden = await seedPerson(h, { firstName: 'Over', lastName: 'Ridden', accommodationOverride: 'tent' });
    const ordinary = await seedPerson(h, { firstName: 'Plain', lastName: 'Person' });

    const res = await h.svc.importCsv(actor('admin'), { csvData: csvWithNobody(), dryRun: false, confirmDeletes: 1 });

    expect(await h.personRepo.findById(keep.id)).not.toBeNull();
    expect(await h.personRepo.findById(overridden.id)).not.toBeNull();
    expect(await h.personRepo.findById(ordinary.id)).toBeNull();
    expect(res.deleted).toBe(1);
    expect(res.retained).toBe(2);
  });

  it('never deletes an absent person who has checked in at camp (2026-09-25)', async () => {
    const h = await build();
    const arrived = await seedPerson(h, { firstName: 'At', lastName: 'Camp', lifecycle: 'arrived', atCamp: true });
    const reset = await seedPerson(h, {
      firstName: 'Was', lastName: 'Here', lifecycle: 'registered',
      checkInHistory: [{ id: 'ci1', sessionId: 's1', sessionLabel: 'Mon AM', type: 'in', leaderId: 'u1', timestamp: '2026-10-05T09:30:00Z' }],
    });
    const ordinary = await seedPerson(h, { firstName: 'Plain', lastName: 'Person' });

    const res = await h.svc.importCsv(actor('admin'), { csvData: csvWithNobody(), dryRun: false, confirmDeletes: 1 });

    expect(await h.personRepo.findById(arrived.id)).not.toBeNull();
    expect(await h.personRepo.findById(reset.id)).not.toBeNull();
    expect(await h.personRepo.findById(ordinary.id)).toBeNull();
    expect(res.retained).toBe(2);
    expect(res.warnings.filter((w) => w.code === 'absent-but-retained')).toHaveLength(2);
  });

  it('does not warn that a protected person will be deleted in a dry run', async () => {
    const h = await build();
    await seedPerson(h, { firstName: 'Cancelled', lastName: 'Camper', lifecycle: 'cancelled' });
    const res = await h.svc.importCsv(actor('admin'), { csvData: csvWithNobody(), dryRun: true });
    expect(res.warnings.some((w) => w.message.includes('will be DELETED'))).toBe(false);
    expect(res.retained).toBe(1);
  });

  /* A-Q12 (ruling Q12, literal per Tom 7 Nov): anyone with a ticket number, invoice number or
     Ticket/Invoice money is KEPT and reported "kept, needs review"; withdrawals go by hand. */
  it('keeps an absent person with a ticket, an invoice or invoice money, as needs-review (A-Q12)', async () => {
    for (const dryRun of [true, false]) {
      const h = await build();
      const ticketed = await seedPerson(h, { firstName: 'Ticket', lastName: 'Orphan', churchId: '', churchName: '', ticketNumber: 'TKT-1' });
      const invoiced = await seedPerson(h, { firstName: 'Has', lastName: 'Invoice', invoiceNumbers: ['INV-7'] });
      const paid = await seedPerson(h, { firstName: 'Paid', lastName: 'Zero', amountPaid: 0 });
      const ordinary = await seedPerson(h, { firstName: 'Plain', lastName: 'Person' });

      const res = await h.svc.importCsv(actor('admin'), { csvData: csvWithNobody(), dryRun, confirmDeletes: 1 });

      for (const kept of [ticketed, invoiced, paid]) expect(await h.personRepo.findById(kept.id)).not.toBeNull();
      if (dryRun) expect(await h.personRepo.findById(ordinary.id)).not.toBeNull();
      else expect(await h.personRepo.findById(ordinary.id)).toBeNull();
      expect(res.deleted).toBe(1);
      expect(res.retained).toBe(3);
      const kept = res.warnings.filter((w) => w.code === 'absent-kept-needs-review');
      expect(kept.map((w) => w.message.split(' · ')[0]).sort()).toEqual(['Has Invoice', 'Paid Zero', 'Ticket Orphan']);
      // W0.4 (HB-B2): one short row per person; the sentence and the real place (Registration cancels) are the SPA group header.
      for (const w of kept) expect(w.message).toMatch(/^[^·]+ · .+$/);
      expect(kept.some((w) => /Student data table/.test(w.message))).toBe(false);
      expect(res.warnings.filter((w) => w.code === 'absent-will-delete').map((w) => w.message)).toEqual([
        expect.stringContaining('Plain Person'),
      ]);
    }
  });

  it('Form-owned money fields (registrationCost, discountCode) do not protect (A-Q12)', async () => {
    const h = await build();
    const p = await seedPerson(h, { firstName: 'Form', lastName: 'Only', registrationCost: 150, discountCode: 'EARLY' });
    const res = await h.svc.importCsv(actor('admin'), { csvData: csvWithNobody(), confirmDeletes: 1 });
    expect(await h.personRepo.findById(p.id)).toBeNull();
    expect(res.deleted).toBe(1);
  });
});

/* Item 12 (2026-07-28): a trailing blank line is spreadsheet padding, not a defect. It used to
   report "Missing firstName or lastName" on a file that otherwise imported perfectly — the
   reported "throws first/last name not detected but then imports successfully" symptom. */
describe('ImportService.importCsv — blank padding rows (item 12)', () => {
  it('skips an entirely-blank row without an error', async () => {
    const { svc } = await build();
    const res = await svc.importCsv(actor('admin'), {
      csvData: 'First Name,Last Name,Church,Grade\nSam,Lee,Victory,9\n,,,',
    });
    expect(res.errors).toEqual([]);
    expect(res.created).toBe(1);
    expect(res.skipped).toBe(1);
  });

  it('still reports a genuinely half-filled row as an error', async () => {
    const { svc } = await build();
    const res = await svc.importCsv(actor('admin'), {
      csvData: 'First Name,Last Name,Church,Grade\nSam,,Victory,9',
    });
    expect(res.errors.some((e) => /Missing firstName or lastName/.test(e.message))).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// AU phone normalisation — the duplicate-person bug (2026-09-09)
//
// `phoneKey` here and `phoneDigits` in person-matching.ts were both a bare
// `replace(/\D/g,'')`, which strips punctuation but does NOT normalise. Elvanto's export
// carries the same person's number written both ways, so `+61424498183` reduced to
// `61424498183` while `0424498183` reduced to itself, `pickMatch` found no phone match, and
// the create branch made a SECOND person. Measured on the real 2026-09-08 export: Chloe Blom
// and Daniella Daniel were duplicated exactly this way (+2 headcount, +2 phantom classroom
// beds), and neither carried a review flag because every importer believed it had a clean
// unique match.
//
// 🔴 This fix is only safe on top of `Person.invoiceNumbers` (migration 0023). Before that,
// their money landed BECAUSE they were split — one invoice number per record — and merging
// them would have orphaned a $40 upgrade invoice each.
// ---------------------------------------------------------------------------

describe('ImportService.importCsv — AU phone normalisation (2026-09-09)', () => {
  const HDR = 'First Name,Last Name,Church,Mobile Number,Date Submitted';

  it('two submissions spelling ONE number differently update ONE person, not two', async () => {
    const h = await build();
    const csv = `${HDR}\nChloe,Blom,Victory,0424498183,14/07/2026\nChloe,Blom,Victory,+61424498183,12/08/2026`;
    const res = await h.svc.importCsv(actor('admin'), { csvData: csv, updateExisting: true });

    const all = await h.personRepo.findAll();
    expect(all).toHaveLength(1);
    expect(res.created).toBe(1);
    // Both rows resolve to the same person, so the run reports a duplicate submission.
    expect(res.warnings.some((w) => w.code === 'duplicate-submission')).toBe(true);
  });

  it('an ALREADY-DUPLICATED pair collapses on the next import, and the stale record is DELETED', async () => {
    const h = await build();
    // Seed prod's exact state: two person records for one human, split by phone spelling.
    const seed = `${HDR}\nChloe,Blom,Victory,0424498183,14/07/2026`;
    await h.svc.importCsv(actor('admin'), { csvData: seed });
    const first = (await h.personRepo.findAll())[0]!;
    await h.personRepo.save({ ...first, id: 'p-dup', mobile: '+61424498183' });
    expect(await h.personRepo.findAll()).toHaveLength(2);

    // The real export contains both submissions; both now key to the same normalised number.
    const csv = `${HDR}\nChloe,Blom,Victory,0424498183,14/07/2026\nChloe,Blom,Victory,+61424498183,12/08/2026`;
    const res = await h.svc.importCsv(actor('admin'), { csvData: csv, updateExisting: true, confirmDeletes: 1 });

    const all = await h.personRepo.findAll();
    expect(all).toHaveLength(1);
    // The loser is removed by the delete-absent sweep — no data operation is needed to merge
    // these. Verified against prod first: neither duplicate had notes or anything `isProtected`.
    expect(res.deleted).toBe(1);
    expect(res.retained).toBe(0);
    expect(res.warnings.some((w) => w.code === 'absent-will-delete')).toBe(true);
  });

  it('does NOT merge two genuinely different people who share a name', async () => {
    const h = await build();
    const csv = `${HDR}\nChloe,Blom,Victory,0424498183,14/07/2026\nChloe,Blom,Victory,0499999999,12/08/2026`;
    await h.svc.importCsv(actor('admin'), { csvData: csv, updateExisting: true });
    expect(await h.personRepo.findAll()).toHaveLength(2);
  });
});

/* W0.2 (DR-?1): a Form commit that would delete 20 or more people, or a quarter of the camp or
   more (registered, not cancelled), is refused unless `confirmDeletes` equals the count. */
describe('ImportService.importCsv: delete confirm guard (DR-?1)', () => {
  const HEAD = 'First Name,Last Name,Church,Grade\n';
  const row = (i: number) => `Camper${i},Testperson,Victory,9`;

  /** Seeds `total` registered people (plus `cancelled` cancelled ones), returns a file that keeps
   *  all but `drop` of the registered, adds one new person and names a new church. */
  async function setup(total: number, drop: number, cancelled = 0) {
    const h = await build();
    const seedRows = Array.from({ length: total }, (_, i) => row(i));
    await h.svc.importCsv(actor('admin'), { csvData: HEAD + seedRows.join('\n') });
    for (let i = 0; i < cancelled; i++) {
      const p = { ...(await h.personRepo.findAll())[0]!, id: `cx${i}`, firstName: `Gone${i}`, lifecycle: 'cancelled' as const };
      await h.personRepo.save(p);
    }
    const keep = seedRows.slice(drop);
    const csvData = HEAD + [...keep, 'Newcomer,Freshface,Brand New Church,8'].join('\n');
    return { h, csvData };
  }

  async function readAll(h: Awaited<ReturnType<typeof build>>) {
    return {
      people: await h.personRepo.findAll(),
      churches: await h.churchRepo.findAll(),
      overrides: await h.overrideRepo.findAll(),
    };
  }

  it.each([
    [8, 1],
    [100, 19],
  ])('under the limit: a commit passes with no confirmDeletes (%i people, %i deleted)', async (total, drop) => {
    const { h, csvData } = await setup(total, drop);
    const res = await h.svc.importCsv(actor('admin'), { csvData, updateExisting: true });
    expect(res.deleted).toBe(drop);
    expect(res.deleteConfirmRequired).toBe(false);
    expect(await h.personRepo.findAll()).toHaveLength(total - drop + 1);
  });

  it.each([
    [8, 2, 0],
    [100, 20, 0],
    [8, 2, 4],
  ])('at the limit with no confirmDeletes: refused 409 import-delete-confirm-required, store unchanged (%i people, %i deleted, %i cancelled)', async (total, drop, cancelled) => {
    const { h, csvData } = await setup(total, drop, cancelled);
    const before = await readAll(h);
    const err = await h.svc.importCsv(actor('admin'), { csvData, updateExisting: true }).catch((e) => e);
    expect(err).toBeInstanceOf(ImportDeleteConfirmError);
    expect(err).toMatchObject({ statusCode: 409, code: 'import-delete-confirm-required' });
    expect(err.details).toEqual({ deleted: drop, limit: Math.min(20, Math.ceil(total / 4)), campTotal: total });
    expect(await readAll(h)).toEqual(before);
  });

  it('wrong confirmDeletes: refused with the current count in details, store unchanged', async () => {
    const { h, csvData } = await setup(8, 1);
    const before = await readAll(h);
    // The person agreed to 3 on a stale preview; the file now deletes 1 (under the limit).
    const err = await h.svc.importCsv(actor('admin'), { csvData, updateExisting: true, confirmDeletes: 3 }).catch((e) => e);
    expect(err).toBeInstanceOf(ImportDeleteConfirmError);
    expect(err.details).toEqual({ deleted: 1, limit: 2, campTotal: 8 });
    expect(await readAll(h)).toEqual(before);
  });

  it('right confirmDeletes: passes and deletes exactly that many', async () => {
    const { h, csvData } = await setup(8, 3);
    const res = await h.svc.importCsv(actor('admin'), { csvData, updateExisting: true, confirmDeletes: 3 });
    expect(res.deleted).toBe(3);
    expect(res.deleteConfirmRequired).toBe(true);
    expect(await h.personRepo.findAll()).toHaveLength(8 - 3 + 1);
  });

  it('dry run: never refused, reports deleteConfirmRequired, deleteLimit, campTotal', async () => {
    const { h, csvData } = await setup(8, 3);
    const res = await h.svc.importCsv(actor('admin'), { csvData, updateExisting: true, dryRun: true });
    expect(res).toMatchObject({ deleted: 3, deleteConfirmRequired: true, deleteLimit: 2, campTotal: 8 });
    expect(await h.personRepo.findAll()).toHaveLength(8);
  });
});
