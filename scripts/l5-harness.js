/*
 * L5 before-camp screens: blue card state (L5.1), "Still needed" (L5.2), leader contacts line (L5.6),
 * accommodation words (L5.7). Display only; no amounts. node scripts/l5-harness.js
 */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const SRC = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
function extract(decl) {
  const i = SRC.indexOf(decl); if (i < 0) throw new Error('not found: ' + decl);
  let d = 0, st = false;
  for (let j = i; j < SRC.length; j++) { if (SRC[j] === '{') { d++; st = true; } else if (SRC[j] === '}') { d--; if (st && d === 0) return SRC.slice(i, j + 1); } }
  throw new Error('unbalanced ' + decl);
}
const line = (decl) => { const i = SRC.indexOf(decl); if (i < 0) throw new Error(decl); return SRC.slice(i, SRC.indexOf('\n', i)); };
const ctx = { String, Number, Math, Set, Date, localDateISO: () => '2027-01-15', /* fixed day, never the real clock */ SETTINGS: { endDate: '2027-07-04' }, ACTOR: { role: 'church' }, CAMP_MODE: 'pre-camp', go() {}, icSm: () => '' };
vm.createContext(ctx);
vm.runInContext([line('const esc='), line('const jsq='), line('const _dmy='), line('const _NEED='), line('const _NEED_RANK='), 'let _pendingNeed=null;',
  ...['_personSlotBlueCard', '_paymentMissing', '_blueCardState', '_missingItems', '_needItems', '_needsCounts', '_stillNeededHtml', '_contactsLine', 'stillNeededGo', 'buildPeopleSnap']
    .map((f) => extract('function ' + f + '(')), extract('async function blueCardUndo(')].join('\n'), ctx);

// Blue card state: expiry before camp end counts as needing one.
const L = (o) => ({ kind: 'leader', blueCardCollected: true, ...o });
assert.strictEqual(ctx._blueCardState(L({ blueCardExpiry: '2029-04-30' })), 'ok');
assert.strictEqual(ctx._blueCardState(L({ blueCardExpiry: '2027-03-03' })), 'expiring');
assert.strictEqual(ctx._blueCardState(L({})), 'ok', 'no expiry on file: collected stands');
assert.strictEqual(ctx._blueCardState(L({ blueCardCollected: false })), 'none');
// S12: an expiry before today (stubbed 2027-01-15) is 'expired', not 'expiring'; both still count as missing (!=='ok').
assert.strictEqual(ctx._blueCardState(L({ blueCardExpiry: '2027-01-14' })), 'expired', 'day before today: expired');
assert.strictEqual(ctx._blueCardState(L({ blueCardExpiry: '2027-01-15' })), 'expiring', 'today itself is not yet expired');
assert.strictEqual(ctx._blueCardState(L({ blueCardExpiry: '2027-03-03' })), 'expiring', 'mid-camp-window: expiring');
assert.strictEqual(ctx._blueCardState(L({ blueCardExpiry: '2029-04-30', blueCardCollected: false })), 'none');
assert.deepStrictEqual(Array.from(ctx._missingItems(L({ blueCardExpiry: '2026-12-01' }))), ['Blue card'], 'expired still counts as missing');
// S12: the person-screen date next to the pill reads "expired", never "expires", for a past date.
assert.strictEqual(ctx._personSlotBlueCard(L({ blueCardExpiry: '2027-01-14' })), 'expired 14 Jan 2027', 'past date reads expired');
assert.strictEqual(ctx._personSlotBlueCard(L({ blueCardExpiry: '2027-03-03' })), 'expires 3 Mar 2027', 'future date still reads expires');
// Both pill sites render the text Expired for 'expired' (render functions are DOM-bound: source-text check).
assert.ok(SRC.includes(`st==='expired'?'<span class="pill warn">Expired</span>'`), 'person screen pill');
assert.ok(SRC.includes(`bc==='expired')tags.push('<span class="pill warn">Expired</span>')`), 'person row pill');
assert.deepStrictEqual(Array.from(ctx._missingItems(L({ blueCardExpiry: '2027-03-03' }))), ['Blue card']);
assert.ok(vm.runInContext("_dmy('2027-03-03')", ctx).includes('3 Mar 2027'));

// Row words: short, payment first, cancelled not chased.
const S = (o) => ({ kind: 'camper', consentMedical: true, medicationConsent: 'yes', parentPhone: '0411', paymentStanding: { state: 'settled' }, ...o });
const words = (s) => ctx._needItems(s).map((i) => i[1]).join(', ');
assert.strictEqual(words(S({ consentMedical: false, paymentStanding: { state: 'owing', owing: 50 } })), 'payment, consent');
assert.strictEqual(words(S({})), '');
assert.strictEqual(words(S({ consentMedical: false, status: 'cancelled' })), '');
assert.strictEqual(words(L({ blueCardCollected: false })), 'blue card');

// Home line (HB-?1, minimised): leaders without a valid blue card lead, then payment. Consent and other details are not
// on Home (the form forces them; they stay My Youth filters). Nothing shows when nothing is outstanding. No amounts.
const regs = [L({ blueCardCollected: false }), L({ blueCardExpiry: '2027-01-01' }), S({ paymentStanding: { state: 'owing', owing: 75 } }), S({ consentMedical: false }), S({ parentPhone: '' })];
const h = ctx._stillNeededHtml(regs, {});
const txt = h.replace(/<[^>]+>/g, '');
assert.strictEqual(txt, 'Still needed: 2 leaders need a blue card · 1 payment');
assert.ok(!h.includes('75'), 'no amount on Home');
assert.strictEqual(ctx._stillNeededHtml([L({}), S({})], {}), '', 'all clear: no line');
assert.strictEqual(ctx._stillNeededHtml([], {}), '', 'no one registered yet: no line');
assert.ok(ctx._stillNeededHtml([S({})], {}).includes('no leaders registered yet'), 'church with no leaders');
assert.ok(ctx._stillNeededHtml([L({ status: 'cancelled' }), S({})], {}).includes('no leaders registered yet'), 'a cancelled leader is not a leader');
const noBlue = ctx._stillNeededHtml([L({}), S({ consentMedical: false }), S({ paymentStanding: { state: 'owing', owing: 20 } })], {}).replace(/<[^>]+>/g, '');
assert.strictEqual(noBlue, 'Still needed: 1 payment', 'no blue card gap: payment leads, consent never leads');
assert.strictEqual(ctx._stillNeededHtml([L({}), S({ consentMedical: false })], {}), '', 'consent alone does not make a Home line');
// Cancelled leaders count nowhere (R14-3): not in the snap line, not as needing a blue card.
const snap = ctx.buildPeopleSnap([L({ blueCardCollected: false, status: 'cancelled' }), S({})]).replace(/<[^>]+>/g, '');
assert.ok(snap.includes('0 leaders') && snap.includes('No leaders registered yet') && !snap.includes('need a blue card'), 'snap: ' + snap);
// Blue card boundary: expiring means the card lapses before camp ends.
assert.strictEqual(ctx._blueCardState(L({ blueCardExpiry: '2027-07-04' })), 'ok', 'expires on the last day: ok');
assert.strictEqual(ctx._blueCardState(L({ blueCardExpiry: '2027-07-03' })), 'expiring', 'a day before the end: expiring');
ctx.CAMP_MODE = 'at-camp'; assert.strictEqual(ctx._stillNeededHtml(regs, {}), '', 'no Home line at camp'); ctx.CAMP_MODE = 'pre-camp';
ctx.ACTOR = { role: 'prayer' }; assert.strictEqual(ctx._stillNeededHtml(regs, {}), '');

// Blue card Undo (R14-5): a real number on file is confirmed first; the 'collected' placeholder is not.
(async () => {
  const calls = []; let asked = 0;
  ctx.confirmSheet = async () => { asked++; return true; };
  ctx.markReg = async (id, patch) => calls.push(patch);
  ctx._regName = () => 'Demo'; ctx._regOf = (id) => ({ id, blueCardNumber: id === 'real' ? '1234567/1' : 'collected' });
  await ctx.blueCardUndo('real'); await ctx.blueCardUndo('placeholder');
  assert.strictEqual(asked, 1, 'confirm only for a real number');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(calls)), [{ blueCardCollected: false, blueCardExpiry: null }, { blueCardCollected: false }]);
})().catch((e) => { console.error(e); process.exit(1); });

// Leader contacts card says what is set (HB-B7, HB-Q13).
assert.strictEqual(ctx._contactsLine({ male: { primary: { name: 'Sam Lee' }, backup: { name: 'Jo Park' } }, female: {} }), 'Guys: Sam Lee, Jo Park · Girls: not set');
assert.strictEqual(ctx._contactsLine(null), 'Guys: not set · Girls: not set');
// L5.7: words. Slang and system words are gone from the accommodation and ministry screens.
for (const bad of ['Regos in', 'Counted in Tent City below', 'Left to per-registration</option>', 'Moved to Tents ']) assert.ok(!SRC.includes(bad), 'gone: ' + bad);
for (const good of ['Tents (under 75%)', 'As each person booked', 'Ministries under 75%', 'No church', 'No ministry has reached 75% yet']) assert.ok(SRC.includes(good), 'present: ' + good);
console.log('l5-harness: OK');
