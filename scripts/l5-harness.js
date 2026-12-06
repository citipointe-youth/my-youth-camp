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
const ctx = { String, Number, Math, Set, Date, SETTINGS: { endDate: '2027-07-04' }, ACTOR: { role: 'church' }, go() {} };
vm.createContext(ctx);
vm.runInContext([line('const esc='), line('const jsq='), line('const _dmy='), line('const _NEED='), line('const _NEED_RANK='), 'let _pendingNeed=null;',
  ...['_paymentMissing', '_blueCardState', '_missingItems', '_needItems', '_needsCounts', '_stillNeededHtml', '_contactsLine', 'stillNeededGo']
    .map((f) => extract('function ' + f + '('))].join('\n'), ctx);

// Blue card state: expiry before camp end counts as needing one.
const L = (o) => ({ kind: 'leader', blueCardCollected: true, ...o });
assert.strictEqual(ctx._blueCardState(L({ blueCardExpiry: '2029-04-30' })), 'ok');
assert.strictEqual(ctx._blueCardState(L({ blueCardExpiry: '2027-03-03' })), 'expiring');
assert.strictEqual(ctx._blueCardState(L({})), 'ok', 'no expiry on file: collected stands');
assert.strictEqual(ctx._blueCardState(L({ blueCardCollected: false })), 'none');
assert.deepStrictEqual(Array.from(ctx._missingItems(L({ blueCardExpiry: '2027-03-03' }))), ['Blue card']);
assert.ok(vm.runInContext("_dmy('2027-03-03')", ctx).includes('3 Mar 2027'));

// Row words: short, payment first, cancelled not chased.
const S = (o) => ({ kind: 'camper', consentMedical: true, medicationConsent: 'yes', parentPhone: '0411', paymentStanding: { state: 'settled' }, ...o });
const words = (s) => ctx._needItems(s).map((i) => i[1]).join(', ');
assert.strictEqual(words(S({ consentMedical: false, paymentStanding: { state: 'owing', owing: 50 } })), 'payment, consent');
assert.strictEqual(words(S({})), '');
assert.strictEqual(words(S({ consentMedical: false, status: 'cancelled' })), '');
assert.strictEqual(words(L({ blueCardCollected: false })), 'blue card');

// Home line: leaders without a valid blue card lead; consent counts last; nothing when clear; no amounts.
const regs = [L({ blueCardCollected: false }), L({ blueCardExpiry: '2027-01-01' }), S({ paymentStanding: { state: 'owing', owing: 75 } }), S({ consentMedical: false }), S({})];
const h = ctx._stillNeededHtml(regs, {});
const txt = h.replace(/<[^>]+>/g, '');
assert.strictEqual(txt, 'Still needed: 2 leaders need a blue card · 1 payment · 1 medical consent');
assert.ok(!h.includes('75'), 'no amount on Home');
assert.strictEqual(ctx._stillNeededHtml([L({}), S({})], {}).replace(/<[^>]+>/g, ''), 'Still needed: nothing outstanding.');
assert.ok(ctx._stillNeededHtml([S({})], {}).includes('no leaders registered yet'), 'church with no leaders');
const noBlue = ctx._stillNeededHtml([L({}), S({ consentMedical: false })], {}).replace(/<[^>]+>/g, '');
assert.ok(noBlue.startsWith('Still needed: 1 medical consent'), 'no blue card gap: does not lead with blue card');
ctx.ACTOR = { role: 'prayer' }; assert.strictEqual(ctx._stillNeededHtml(regs, {}), '');

// Leader contacts card says what is set (HB-B7, HB-Q13).
assert.strictEqual(ctx._contactsLine({ male: { primary: { name: 'Sam Lee' }, backup: { name: 'Jo Park' } }, female: {} }), 'Guys: Sam Lee, Jo Park · Girls: not set');
assert.strictEqual(ctx._contactsLine(null), 'Guys: not set · Girls: not set');
// L5.7: words. Slang and system words are gone from the accommodation and ministry screens.
for (const bad of ['Regos in', 'Counted in Tent City below', 'Left to per-registration</option>', 'Moved to Tents ']) assert.ok(!SRC.includes(bad), 'gone: ' + bad);
for (const good of ['Tents (under 75%)', 'As each person booked', 'Ministries under 75%', 'No church', 'No ministry has reached 75% yet']) assert.ok(SRC.includes(good), 'present: ' + good);
console.log('l5-harness: OK');
