import { z } from 'zod';

/**
 * L7.2 (XW-39): the one text rule. Direction-control characters (the soft hyphen, zero-width space,
 * bidi marks iOS adds on paste, plus U+2066-2069 isolates and the BOM) are removed, then the ends
 * are trimmed. Typed text that is empty after that is refused; imported text is only cleaned.
 * U+200C/U+200D (ZWNJ/ZWJ) stay: they join emoji and are not direction controls.
 */
const INVISIBLE = /[­​‎‏‪-‮⁠-⁩﻿]/g;

export const stripControls = (v: string): string => v.replace(INVISIBLE, '');
export const cleanText = (v: string): string => stripControls(v).trim();

/** Typed text: cleaned, then must have something in it. */
export const requiredText = (max: number, blank = 'Cannot be blank') =>
  z.string().transform(cleanText).pipe(z.string().min(1, blank).max(max));
