/*
 * L5.4 / L5.5 money display (spec L5, "the money rule": display and guards only).
 *   "Still owed" equals the sum of the listed people; unknown amounts are listed apart, never summed.
 *   Every amount is paymentStanding.owing as the server sent it. Cancelled people are not listed.
 *   The refund confirm flags a refund over the paid figure and still lets it through.
 *
 *   node scripts/money-harness.js
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const SRC = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
function extract(decl) {
  const i = SRC.indexOf(decl);
  if (i < 0) throw new Error('not found in index.html: ' + decl);
  let depth = 0, started = false;
  for (let j = i; j < SRC.length; j++) {
    if (SRC[j] === '{') { depth++; started = true; }
    else if (SRC[j] === '}') { depth--; if (started && depth === 0) return SRC.slice(i, j + 1); }
  }
  throw new Error('unbalanced extraction for ' + decl);
}
const line = (decl) => { const i = SRC.indexOf(decl); if (i < 0) throw new Error(decl); return SRC.slice(i, SRC.indexOf('\n', i)); };
const ctx = { String, Number, Math, isFinite, Map, window: {}, SETTINGS: { discountCodeTags: { CASH: 'inperson', SPON: 'sponsor' } } };
vm.createContext(ctx);
vm.runInContext([line('const esc='), line('const _owes='), ...['_money', '_owedSummary', '_owedLine', '_owedRows', '_refundWords', '_budPrices', '_budTags', '_discountTagFor', '_classifyTicket',
  '_normTicketType', '_budTicketPrices', '_priceForTicket', '_resolveTicketPrice', '_personValueBase', '_paidOnRecord'].map((f) => extract('function ' + f + '('))].join('\n'), ctx);

// Fictional demo: two churches. Amounts chosen so a wrong sum cannot land on the right total by luck.
const ps = (state, owing) => ({ state, owing });
const R = (id, churchId, standing, over) => ({ id, firstName: id, lastName: 'Demo', churchId, paymentStanding: standing, status: 'registered', ...over });
const regs = [
  R('Caleb', 'c1', ps('owing', 120)),
  R('Ivy', 'c1', ps('owing', 240.5)),
  R('Leo', 'c1', ps('owing', null)),                          // no price on record
  R('Ben', 'c1', ps('owing', 999), { status: 'cancelled' }),  // cancelled: not chased
  R('Mia', 'c1', ps('settled', null)),
  R('Noah', 'c2', ps('owing', 879.5)),
  R('Zoe', 'c2', ps('override', null)),
  R('Arrived', 'c2', undefined),                              // CamperDto: no paymentStanding
];
const all = ctx._owedSummary(regs, 'all');
assert.strictEqual(all.owing.map((r) => r.id).join(), 'Caleb,Ivy,Noah');
assert.strictEqual(all.unknown.map((r) => r.id).join(), 'Leo');
assert.strictEqual(all.total, all.owing.reduce((s, r) => s + r.paymentStanding.owing, 0), 'Still owed = sum of the listed amounts');
assert.strictEqual(all.total, 1240);
assert.strictEqual(all.count, 4);
assert.strictEqual(ctx._owedLine(all), 'Still owed $1,240 + 1 amount unknown · 4 people');
const c1 = ctx._owedSummary(regs, 'c1');
assert.strictEqual(c1.total, 360.5);
assert.strictEqual(c1.count, 3);
const rows = ctx._owedRows(c1);
assert.ok(rows.includes('$120 owing') && rows.includes('$240.5 owing') && rows.includes('amount unknown (no price on record)'), 'names with their amounts');
assert.ok(!rows.includes('Ben') && !rows.includes('Mia'), 'cancelled and paid not listed');
assert.strictEqual(ctx._owedLine(ctx._owedSummary([], 'all')), 'Nothing owed.');
assert.strictEqual(ctx._owedLine(ctx._owedSummary([R('A', 'c1', ps('owing', 50))], 'all')), 'Still owed $50 · 1 person');
// At camp the list holds only people not yet arrived (CamperDto has no standing): the words say so (R13-3).
assert.strictEqual(ctx._owedLine(c1, true), 'Still owed $360.5 + 1 amount unknown · 3 people not yet arrived');
assert.strictEqual(ctx._owedLine(ctx._owedSummary([], 'all'), true), 'Nothing owed by anyone not yet arrived.');

// Paid figure on the Registration card and refund flag = the Budget's own figure (_personValueBase), not amountPaid (R13-1).
const others = [{ registrationType: 'Tent', registrationCost: 250 }];
const cash = { accommodationKind: 'tent', discountCode: 'CASH', registrationType: 'Tent', amountPaid: null };
// R19b S1: one source for the learned ticket price, the Budget's own list; before the Budget has loaded it, no figure.
assert.strictEqual(ctx._paidOnRecord(cash), undefined, 'Budget list not loaded: no figure (not one learned from another list)');
ctx.window._budgetRegs = others.concat(cash);
assert.strictEqual(ctx._paidOnRecord(cash), 250, 'in-person ticket: the ticket price, as the Budget counts it');
ctx.window._budgetRegs = [];
assert.strictEqual(ctx._paidOnRecord({ accommodationKind: 'tent', discountCode: 'SPON', amountPaid: 120 }), 0, 'sponsor code: $0, as the Budget counts it');
assert.strictEqual(ctx._paidOnRecord({ amountPaid: 120, amountPaidOverride: 90 }), 90, 'override wins');
assert.strictEqual(ctx._paidOnRecord({}), null, 'nothing on record');

// Refund confirm (HB-Q10): over the paid figure is flagged; it is never refused.
const w = (raw, paid) => ctx._refundWords(raw, paid);
assert.deepStrictEqual(JSON.parse(JSON.stringify(w('90', 200))), { ok: true, n: 90, label: 'Record $90 refund', over: '' });
assert.strictEqual(w('250', 200).over, 'That is more than the $200 on record.');
assert.strictEqual(w('250', 200).ok, true, 'a flag, not a block');
assert.strictEqual(w('200', 200).over, '', 'equal to paid is not over');
assert.strictEqual(w('10', 0).over, 'That is more than the $0 on record.', 'none on record: any refund is flagged');
assert.strictEqual(w('10', null).over, '', 'no paid figure at all: no flag');
// The server stores the refund as a total: a second refund replaces the first, and the sheet says so (R13-2).
assert.strictEqual(ctx._refundWords('80', 200, 50).label, 'Change refund to $80 (was $50)');
assert.strictEqual(ctx._refundWords('80', 200, null).label, 'Record $80 refund');
for (const bad of ['', ' ', '-5', 'abc']) assert.strictEqual(w(bad, 200).ok, false, 'invalid: ' + JSON.stringify(bad));

// IA-28 Q1: the refund sheet loads the Budget's own list first, so the over-refund flag has a figure.
assert.ok(extract('async function _refundSheet(').includes('await _budLoadRegs()'), '_refundSheet loads the Budget list');

// R25 S1: the first refund waits for the Budget list. A second tap, a closed sheet or a sheet for
// someone else while it loads must not open a late refund sheet on top.
(async () => {
  const shown = [];let open = false, html = '', release;
  const c2 = { window: {}, Number, String, document: { getElementById: (id) => id === 'modal' ? { classList: { contains: () => open } } : id === 'refLoad' ? (html.includes('id="refLoad"') ? {} : null) : { value: '', textContent: '', className: '' } },
    modal: (h) => { open = true; html = h; shown.push(h); }, closeModal: () => { open = false; },
    _budLoadRegs: () => new Promise((r) => { release = r; }), _paidOnRecord: () => null, _regName: (p) => p.n, esc: (x) => x, _money: (n) => '$' + n, _refundWords: ctx._refundWords };
  vm.createContext(c2);
  vm.runInContext(line('let _refundPrev=') + '\n' + extract('async function _refundSheet(') + '\nfunction _refundCheck(){}', c2);
  const sheets = () => shown.filter((h) => h.includes('refAmt')).map((h) => h.match(/class="sub">(\w+)/)[1]);
  // Closed while loading: nothing opens.
  let a = c2._refundSheet({ n: 'Ava' }, '', () => {});c2.closeModal();release();await a;
  assert.deepStrictEqual(sheets(), [], 'closed while loading: no late sheet');
  // Second person picked while the first loads: only the second opens.
  a = c2._refundSheet({ n: 'Ava' }, '', () => {});const r1 = release;
  const b = c2._refundSheet({ n: 'Ben' }, '', () => {});const r2 = release;r1();await a;r2();await b;
  assert.deepStrictEqual(sheets(), ['Ben'], 'superseded: only the latest person opens');
  // Another sheet replaced the loading one: nothing opens over it.
  shown.length = 0;a = c2._refundSheet({ n: 'Ava' }, '', () => {});c2.modal('<h3>Cancel?</h3>');release();await a;
  assert.deepStrictEqual(sheets(), [], 'replaced while loading: no late sheet');
  // Already loaded: opens straight away, no loading step.
  shown.length = 0;c2.window._budgetRegs = [];await c2._refundSheet({ n: 'Cy' }, '', () => {});
  assert.deepStrictEqual(sheets(), ['Cy']);assert.strictEqual(shown.length, 1);
  console.log('money-harness: OK');
})().catch((e) => { console.error(e);process.exit(1); });
