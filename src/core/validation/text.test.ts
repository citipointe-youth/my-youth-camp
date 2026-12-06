import { describe, it, expect } from 'vitest';
import { cleanText, requiredText } from './text';
import { CreateNotificationSchema } from './notification.schema';
import { CreateIncidentSchema } from './incident.schema';
import { RegistrantPatchSchema } from './person.schema';
import { UpdateUserSchema, CreateChurchWithAccountSchema, UpdateChurchSchema } from './account.schema';
import { CreateClassroomSchema } from './accommodation.schema';
import { CreateFaqSchema, CreateScheduleItemSchema, UpdateSettingsSchema } from './content.schema';
import { titleCaseName } from '../../services/elvanto-mapping';
import { overrideNameKey } from '../../services/church-allocation';

describe('L7.2 one text schema', () => {
  it('cleanText strips direction controls and trims', () => {
    expect(cleanText('  ‮Ada‏ ⁦Lee⁩﻿ ')).toBe('Ada Lee');
  });
  it('R19 S1: strips every listed code point, range ends included', () => {
    for (const ch of '\u00AD\u200B\u200E\u200F\u202A\u202E\u2060\u2069\uFEFF') expect(cleanText('a' + ch + 'b')).toBe('ab');
  });
  it('keeps ZWJ/ZWNJ so joined emoji survive', () => {
    const fam = 'Family \u{1F468}\u200D\u{1F469}\u200D\u{1F467} \u2764\uFE0F\u200D\u{1F525}';
    expect(cleanText(fam)).toBe(fam);
  });
  it('stored-name keys ignore invisibles, so a re-import still matches', () => {
    expect(overrideNameKey('\u200BAda\u202E', 'Lee\u00AD')).toBe(overrideNameKey('Ada', 'Lee'));
  });
  it('requiredText refuses whitespace-only and control-only', () => {
    expect(requiredText(10).safeParse('   ').success).toBe(false);
    expect(requiredText(10).safeParse('​‮').success).toBe(false);
    expect(requiredText(10).parse(' hi‏ ')).toBe('hi');
  });
  it('notice, incident and registrant name use it', () => {
    expect(CreateNotificationSchema.safeParse({ scope: 'camp', title: '  ', body: 'b' }).success).toBe(false);
    expect(CreateNotificationSchema.parse({ scope: 'camp', title: ' ‮News', body: 'b' }).title).toBe('News');
    expect(CreateIncidentSchema.safeParse({ summary: '​ ', severity: 'low' }).success).toBe(false);
    expect(RegistrantPatchSchema.safeParse({ firstName: '‮ ' }).success).toBe(false);
    expect(RegistrantPatchSchema.parse({ firstName: '‮Ada' }).firstName).toBe('Ada');
  });
  it('R19 S2: rename, church, classroom, FAQ, schedule and camp name refuse blank-looking text', () => {
    const blank = ' ​ ';
    expect(UpdateUserSchema.safeParse({ firstName: blank }).success).toBe(false);
    expect(CreateChurchWithAccountSchema.shape.churchName.safeParse(blank).success).toBe(false);
    expect(UpdateChurchSchema.safeParse({ name: blank }).success).toBe(false);
    expect(CreateClassroomSchema.safeParse({ name: blank, capacity: 4 }).success).toBe(false);
    expect(CreateFaqSchema.safeParse({ question: blank, answer: 'a' }).success).toBe(false);
    expect(CreateScheduleItemSchema.safeParse({ day: 'd', startTime: '09:00', title: blank, type: 'activity' }).success).toBe(false);
    expect(UpdateSettingsSchema.safeParse({ campName: blank }).success).toBe(false);
    expect(UpdateChurchSchema.parse({ name: ' Grace​ ' }).name).toBe('Grace');
  });
  it('imported names are cleaned, never refused', () => {
    expect(titleCaseName('‮Ada​')).toBe('Ada');
    expect(titleCaseName('​')).toBe('');
  });
});
