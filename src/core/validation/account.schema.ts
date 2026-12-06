import { z } from 'zod';
import { cleanText, requiredText } from './text';
import { ACCOMMODATION_KINDS, USER_ROLES, ZONE_NAMES } from '../types/enums';

// Login identifier is a USERNAME (plain string), not an email — e.g. "grade7g",
// "victory", "director". Letters/digits/. _ - allowed. Password min 6 (matching
// connection-made-simple's flexibility; was min 8).
const usernameField = z.string().min(2).max(40).regex(/^[A-Za-z0-9._-]+$/, 'Username may use letters, numbers, . _ -');

export const CreateUserSchema = z.object({
  firstName: requiredText(100),
  // A first-aid (or other) account may be a single word with no surname — allow an empty
  // last name rather than forcing a duplicated/placeholder one.
  lastName: z.string().default('').transform(cleanText),
  username: usernameField,
  mobile: z.string().optional(),
  role: z.enum(USER_ROLES),
  churchId: z.string().nullable().optional(),
  churchName: z.string().nullable().optional(),
  zone: z.enum(ZONE_NAMES).nullable().optional(),
  // Feature 2: gender scope for church logins ('male' → b-<slug>, 'female' → g-<slug>).
  genderScope: z.enum(['male', 'female']).nullable().optional(),
  password: z.string().min(6),
  status: z.enum(['active', 'inactive']).optional().default('active'),
});

export type CreateUserInput = z.infer<typeof CreateUserSchema>;

export const UpdateUserSchema = z.object({
  firstName: z.string().min(1).optional(),
  lastName: z.string().optional(),
  username: usernameField.optional(),
  mobile: z.string().optional(),
  role: z.enum(USER_ROLES).optional(),
  churchId: z.string().nullable().optional(),
  churchName: z.string().nullable().optional(),
  zone: z.enum(ZONE_NAMES).nullable().optional(),
  genderScope: z.enum(['male', 'female']).nullable().optional(),
  status: z.enum(['active', 'inactive']).optional(),
});

export type UpdateUserInput = z.infer<typeof UpdateUserSchema>;

export const SetPasswordSchema = z.object({
  userId: z.string().min(1),
  password: z.string().min(6),
});

export type SetPasswordInput = z.infer<typeof SetPasswordSchema>;

export const ChangeOwnPasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(6),
});

export type ChangeOwnPasswordInput = z.infer<typeof ChangeOwnPasswordSchema>;

export const ImportPasswordsSchema = z.object({
  csvData: z.string().min(1),
  /** True = report what WOULD happen and write nothing. */
  dryRun: z.boolean().optional().default(false),
});

export type ImportPasswordsInput = z.infer<typeof ImportPasswordsSchema>;

export const CreateChurchWithAccountSchema = z.object({
  churchName: z.string().min(1),
  zone: z.enum(ZONE_NAMES),
  contactPhone: z.string().optional(),
  // Feature 2: a church now always gets TWO gender-scoped logins — b-<slug> (boys) and
  // g-<slug> (girls). `accountUsername`, when supplied, is the SLUG BASE for those two
  // usernames (else the church name is slugified). Passwords are auto-generated (Feature 6),
  // so the legacy `accountPassword`/name fields are optional and no longer drive a single
  // combined login. They're kept optional for backward-compatibility with older callers.
  accountFirstName: z.string().optional(),
  accountLastName: z.string().optional(),
  accountUsername: usernameField.optional(),
  accountPassword: z.string().min(6).optional(),
  accountRole: z.enum(['church'] as const).optional().default('church'),
});

export type CreateChurchWithAccountInput = z.infer<typeof CreateChurchWithAccountSchema>;

// QA item 6: first aid treats this number as "contact first", so junk is only found in an
// emergency. Blank is fine (clears the row); otherwise phone characters and 8-15 digits.
const isPhoneLike = (v: string) => {
  const t = v.trim();
  if (!t) return true;
  const digits = t.replace(/\D/g, '').length;
  return /^[\d\s()+.-]+$/.test(t) && digits >= 8 && digits <= 15;
};
const ChurchContactSchema = z.object({
  name: z.string().default(''),
  // iOS wraps a pasted number in invisible direction marks; they must not be stored or refused.
  phone: z.string().default('').transform((v) => v.replace(/[\u00AD\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g, '')).refine(isPhoneLike, 'Check the phone number: use digits only, like 0411 222 333'),
});
const ChurchContactsSchema = z.object({
  male: z.object({ primary: ChurchContactSchema, backup: ChurchContactSchema }),
  female: z.object({ primary: ChurchContactSchema, backup: ChurchContactSchema }),
});

export const UpdateChurchSchema = z.object({
  name: z.string().min(1).optional(),
  zone: z.enum(ZONE_NAMES).optional(),
  contactPhone: z.string().optional(),
  contacts: ChurchContactsSchema.optional(),
  // Applied to STUDENTS at import time only (see Church.accommodationOverride).
  accommodationOverride: z.enum(ACCOMMODATION_KINDS).nullable().optional(),
});

export type UpdateChurchInput = z.infer<typeof UpdateChurchSchema>;

/**
 * Body for `PATCH /accounts/churches/:id/contacts` (2026-07-31). Deliberately a schema of its
 * OWN rather than reusing UpdateChurchSchema: this endpoint is reachable by a church login, and
 * a shared schema would be one `.optional()` away from letting a church rename itself or move
 * its own zone. `contacts` is the only field it will ever accept.
 */
export const UpdateChurchContactsSchema = z.object({
  contacts: ChurchContactsSchema,
});

export type UpdateChurchContactsInput = z.infer<typeof UpdateChurchContactsSchema>;
