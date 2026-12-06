import { describe, it, expect } from 'vitest';
import { cleanText, requiredText } from './text';
import { CreateNotificationSchema } from './notification.schema';
import { CreateIncidentSchema } from './incident.schema';
import { RegistrantPatchSchema } from './person.schema';
import { titleCaseName } from '../../services/elvanto-mapping';

describe('L7.2 one text schema', () => {
  it('cleanText strips direction controls and trims', () => {
    expect(cleanText('  ‮Ada‏ ⁦Lee⁩﻿ ')).toBe('Ada Lee');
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
  it('imported names are cleaned, never refused', () => {
    expect(titleCaseName('‮Ada​')).toBe('Ada');
    expect(titleCaseName('​')).toBe('');
  });
});
