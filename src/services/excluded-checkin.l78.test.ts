import { describe, it, expect } from 'vitest';
import ExcelJS from 'exceljs';
import { makeAuditExportService, checkInLogEntries } from './audit-export.service';
import { isCheckedInFor } from './session-roster';
import { toRosterEntry } from '../api/dto/person.dto';
import { InMemoryNoteRepository, InMemoryPersonRepository, InMemoryIncidentRepository, InMemorySettingsRepository } from '../repositories/in-memory';
import type { Person, CheckInEntry } from '../core/entities/person';
import type { Actor } from '../core/entities/user';

// L7.8 (EST Q-16): a check-in history row can be flagged excluded (with a reason). It stays in the
// table, but leaves pulse (roster checkedIn), totals (isCheckedInFor) and the check-in log; the audit workbook lists it on its own sheet (IA-26).
const now = '2026-09-28T00:00:00.000Z';
const e = (id: string, type: 'in' | 'out', over: Partial<CheckInEntry> = {}): CheckInEntry =>
  ({ id, sessionId: '2026-09-28~pm', sessionLabel: 'Mon PM', type, leaderId: 'XX', timestamp: `2026-09-28T0${id.slice(-1)}:00:00.000Z`, ...over });
const person = (history: CheckInEntry[]): Person => ({
  id: 'p1', firstName: 'Ada', lastName: 'Wren', gender: 'female', kind: 'youth', churchId: 'c1', churchName: 'Victory', zone: 'Yellow',
  medicalConditions: [], dietaryRequirements: [], consents: {}, paymentStatus: 'unpaid', needsReview: false,
  lifecycle: 'arrived', atCamp: true, checkInHistory: history, signOutHistory: [], createdAt: now, updatedAt: now,
} as unknown as Person);

describe('L7.8 excluded check-in events', () => {
  it('an excluded last "in" does not count as checked in; the row is still in the history', () => {
    const p = person([e('a1', 'in'), e('a2', 'out'), e('a3', 'in', { excluded: true, excludedReason: '28 Sep extra' })]);
    expect(isCheckedInFor(p, '2026-09-28~pm')).toBe(false);
    expect(toRosterEntry(p, '2026-09-28~pm').checkedIn).toBe(false);
    expect(p.checkInHistory).toHaveLength(3);
  });
  it('an unflagged entry counts as before', () => {
    const p = person([e('a1', 'in')]);
    expect(isCheckedInFor(p, '2026-09-28~pm')).toBe(true);
    expect(toRosterEntry(p, '2026-09-28~pm').checkedIn).toBe(true);
  });
  it('the log sheet and CSV skip excluded rows; the workbook keeps them on their own sheet (IA-26)', async () => {
    const people = new InMemoryPersonRepository(); const notes = new InMemoryNoteRepository();
    const incidents = new InMemoryIncidentRepository(); const settings = new InMemorySettingsRepository();
    await people.init(); await notes.init(); await incidents.init(); await settings.init();
    await people.save(person([e('a1', 'in'), e('a3', 'in', { excluded: true, excludedReason: 'dup' })]));
    const svc = makeAuditExportService(people, notes, incidents, settings);
    const actor: Actor = { id: 'u', role: 'admin', churchId: null, churchName: null, zone: null, displayName: 'A' };
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load((await svc.exportMasterWorkbook(actor)) as never);
    expect(wb.getWorksheet('Daily Check-in Log')!.rowCount).toBe(2); // header + the one counted row
    const ex = wb.getWorksheet('Excluded check-in events')!;
    expect(ex.rowCount).toBe(2);
    expect(ex.getRow(2).getCell(8).value).toBe('dup');
    const csv = (await svc.exportCheckInLogCsv(actor)).trim().split(/\r?\n/);
    expect(csv.length).toBe(2); // header + the one counted row (the CSV loop)
  });
  it('R19b S2: one helper splits the log, counted and excluded, each newest first', () => {
    const p = person([e('a1', 'in'), e('a3', 'in', { excluded: true }), e('a2', 'out'), e('a4', 'out', { excluded: true })]);
    expect(checkInLogEntries([p], false).map((x) => x.ci.id)).toEqual(['a2', 'a1']);
    expect(checkInLogEntries([p], true).map((x) => x.ci.id)).toEqual(['a4', 'a3']);
  });
  it('no excluded row: no Excluded check-in events sheet', async () => {
    const people = new InMemoryPersonRepository(); const notes = new InMemoryNoteRepository();
    const incidents = new InMemoryIncidentRepository(); const settings = new InMemorySettingsRepository();
    await people.init(); await notes.init(); await incidents.init(); await settings.init();
    await people.save(person([e('a1', 'in')]));
    const svc = makeAuditExportService(people, notes, incidents, settings);
    const actor: Actor = { id: 'u', role: 'admin', churchId: null, churchName: null, zone: null, displayName: 'A' };
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load((await svc.exportMasterWorkbook(actor)) as never);
    expect(wb.getWorksheet('Excluded check-in events')).toBeUndefined();
  });
});
