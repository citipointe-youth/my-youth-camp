import { describe, it, expect } from 'vitest';
import { nameRuleChanges, formatNameReport, type NameRow } from './name-rule';

const r = (church: string, firstName: string, lastName: string, row = 2): NameRow => ({ file: 'f.csv', row, church, firstName, lastName });

describe('L7.9 name rule report', () => {
  it("same church, apostrophe only: would start matching", () => {
    const c = nameRuleChanges([r('Victory', 'Ada', "O'Brien"), r('Victory', 'Ada', 'OBrien', 3)]);
    expect(c.map((x) => x.kind)).toEqual(['gained-in-church']);
  });
  it('case-only difference does not change (Form already lowercases)', () => {
    expect(nameRuleChanges([r('Victory', 'ada', 'wren'), r('Victory', 'Ada', 'Wren', 3)])).toEqual([]);
  });
  it('same name in two churches: would stop matching across churches', () => {
    const c = nameRuleChanges([r('Victory', 'Max', 'Roe'), r('Grace', 'Max', 'Roe', 3)]);
    expect(c.map((x) => x.kind)).toEqual(['lost-across-churches']);
    expect(formatNameReport(c)).toContain('Max Roe: grace / victory');
  });
  it('a clean file reports nothing', () => {
    expect(formatNameReport(nameRuleChanges([r('Victory', 'Ada', 'Wren')]))).toContain('START matching (same church, differ only by punctuation): 0');
  });
});
