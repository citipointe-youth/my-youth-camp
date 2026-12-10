/*
 * The one person screen (L4, design-L4.md section 2.3). The role-by-block table is a fixture:
 * one fictional demo person is rendered for every role and checked block by block.
 *   Pass A: the person as the server shapes it for the role; shown / hidden / masked as the table says.
 *   Pass B: the full, unshaped person (as if the server leaked); no hidden field's value appears.
 *   Money: no "$" for church, zone leader, first aid, prayer (only the IA-14 "Paid" line before camp).
 *   Calls: opening the screen fires exactly PERSON_CALLS for the role.
 *   L5: the real payment and Registration slots; their money cells reach director and admin only.
 *
 *   node scripts/person-screen-harness.js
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
// The whole screen: from its banner to the end of _personPatch.
const start = SRC.indexOf('/* ===== ONE PERSON SCREEN');
const patch = extract('function _personPatch(');
const REGION = SRC.slice(start, SRC.indexOf(patch) + patch.length);
assert.ok(start > 0 && REGION.length > 1000, 'person screen region found');

const HELPERS = [line('const esc='), line('const jsq='), line('const _ALLERGY_RE='), line('const _FA_KEYS='),
  line('const _MED_CONSENT_CLAUSE='), line('const _BLUE_CARD_HELP='), line('const _faKeepGet='), line('const _dmy='),
  ...['_money', 'fmtPhone', 'contactPair', 'helpTip', '_medAlertRows', '_medAlertHtml', '_missingItems', '_paymentMissing',
    '_missingCardHtml', '_blueCardState', '_paidOrCostRow', '_noteBodyHtml', '_faParse', '_faIsAmend', '_faGroup', '_faAmendsHtml',
    '_faOrphanHtml', '_faAmendBtn', '_prParse', '_prCardHtml', '_prOrphanCardHtml', '_prAmendsHtml', '_prAmendBtn',
    '_prCanAmend', '_faKeepKey', '_faKeepAll', '_faKeepPut', '_faKeepRowsHtml',
    '_paidOnRecord', '_budTags', '_budPrices', '_classifyTicket', '_discountTagFor', '_resolveTicketPrice', '_budTicketPrices', '_priceForTicket', '_normTicketType', '_personValueBase'].map((f) => extract('function ' + f + '('))].join('\n');
function store() { const m = {}; return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: (k) => { delete m[k]; } }; }
function context(extra) {
  const c = {
    String, Array, Object, Number, JSON, Promise, Date, Map, Math, isFinite, localDateISO: () => '2027-01-15', SETTINGS: {}, _allocState: { regsAll: [] },
    window: {}, localStorage: store(), ACTOR: null, RENDER: {}, TAB_OF: {}, STACK: ['home'], CAMP_MODE: 'at-camp', PREVIEW_MODE: false, ALLREG: [],
    ic: (n) => '<svg data-ic="' + n + '"></svg>', icSm: (n) => '<svg data-ic="' + n + '"></svg>', dtFmt: (s) => 'when:' + s,
    ...extra,
  };
  vm.createContext(c);
  vm.runInContext('var _navId=null;' + HELPERS + '\n' + REGION, c);
  return c;
}
const ctx = context();

// 1. The table, pasted. A change to the SPA's table shows here as a second diff.
const S = 'shown', H = 'hidden', M = 'masked';
const PERSON_ROLES = ['church', 'zoneLeader', 'director', 'admin', 'firstAid', 'prayer'];
const PERSON_VIEW = {
  'strip.grade': [S, S, S, S, S, S],
  'strip.zone': [S, S, S, S, S, S],
  'strip.church': [S, S, S, S, S, S],
  'strip.status': [S, S, S, S, S, S],
  'medical.alert': [S, S, S, S, S, S],
  'medical.medicare': [H, H, H, H, M, H],
  'contact.leaders': [H, H, H, H, S, S],
  'contact.parentName': [S, S, S, S, S, H],
  'contact.parentPhone': [M, S, S, S, M, H],
  'contact.mobile': [S, S, S, S, H, H],
  'contact.email': [S, S, S, S, H, H],
  'consents.medical': [S, S, S, S, S, H],
  'consents.painMeds': [S, S, S, S, S, H],
  'facts.dietary': [S, S, S, S, S, S],
  'facts.sleeping': [S, S, S, S, H, H],
  'facts.blueCard': [S, S, S, S, H, H],
  'slot.blueCardExpiry': [S, S, S, S, H, H],
  'facts.paid': [S, S, S, S, H, H],
  'slot.payment': [H, H, S, S, H, H],
  'facts.stillNeeded': [S, S, S, S, H, H],
  'action.note': [S, S, S, S, H, H],
  'action.firstAid': [H, H, H, H, S, H],
  'action.prayer': [H, H, H, H, H, S],
  'notes.unsent': [H, H, H, H, S, H],
  'notes.list': [S, S, S, S, S, S],
  'attendance.detail': [S, S, S, S, H, H],
  'attendance.button': [S, S, S, S, H, H],
  'slot.registration': [H, H, S, S, H, H],
};
const PERSON_WHEN = {
  'strip.status': 'camper', 'contact.email': 'registrant', 'facts.blueCard': 'registrant',
  'slot.blueCardExpiry': 'registrant', 'facts.stillNeeded': 'registrant', 'facts.paid': 'registrant',
  'action.note': 'camper', 'notes.list': 'camper', 'attendance.detail': 'camper', 'attendance.button': 'camper',
};
const PERSON_LEADER_HIDDEN = ['medical.alert', 'contact.parentName', 'contact.parentPhone',
  'consents.medical', 'consents.painMeds', 'facts.dietary', 'facts.stillNeeded', 'facts.paid'];
const PERSON_STUDENT_HIDDEN = ['facts.blueCard', 'slot.blueCardExpiry'];
const CARE = ['firstAid', 'prayer'];
const PERSON_NOTES = {
  church: [S, H, H, H],
  zoneLeader: [S, S, S, S],
  director: [S, S, S, S],
  admin: [S, S, S, S],
  firstAid: [H, H, S, H],
  prayer: [S, S, S, S],
};
const PERSON_CALLS = {
  church: { registrant: [], camper: ['/campers/:id', '/notes/camper/:id', '/accommodation/church-rooms/:churchId'] },
  zoneLeader: { registrant: [], camper: ['/campers/:id', '/notes/camper/:id'] },
  director: { registrant: [], camper: ['/campers/:id', '/notes/camper/:id', '/accommodation/church-rooms/:churchId'] },
  admin: { registrant: [], camper: ['/campers/:id', '/notes/camper/:id', '/accommodation/church-rooms/:churchId'] },
  firstAid: { camper: ['/campers/:id', '/search/contacts/:id', '/notes/firstaid?limit=250'] },
  prayer: { camper: ['/campers/:id', '/search/contacts/:id', '/notes/camper/:id'] },
};
const spa = JSON.parse(vm.runInContext('JSON.stringify({PERSON_ROLES,PERSON_VIEW,PERSON_WHEN,PERSON_LEADER_HIDDEN,PERSON_STUDENT_HIDDEN,PERSON_NOTES,PERSON_CALLS})', ctx));
assert.deepStrictEqual(spa, { PERSON_ROLES, PERSON_VIEW, PERSON_WHEN, PERSON_LEADER_HIDDEN, PERSON_STUDENT_HIDDEN, PERSON_NOTES, PERSON_CALLS }, 'the SPA table is the pasted table');

// The harness's own reading of the table (not the SPA's pv()), so a bug in pv() cannot agree with itself.
function pvExpected(f, role, p, src) {
  const v = (PERSON_VIEW[f] || [])[PERSON_ROLES.indexOf(role)] || H;
  if (v === H || (PERSON_WHEN[f] && PERSON_WHEN[f] !== src)) return H;
  if (p.kind === 'leader') return !CARE.includes(role) && PERSON_LEADER_HIDDEN.includes(f) ? H : v;
  return PERSON_STUDENT_HIDDEN.includes(f) ? H : v;
}
// Design 2.2 "never drawn for any role" (and Reg type, ruled out in IA-14): each a value found nowhere else.
const NEVER = { dateOfBirth: 'dobNEVER', blueCardNumber: 'bcnNEVER', consentMedia: 'cmediaNEVER', consentSupervision: 'csupNEVER',
  suburb: 'suburbNEVER', postcode: 'pcNEVER', state: 'stateNEVER', discountCode: 'discNEVER', invoiceNumber: 'invNEVER', registrationType: 'regtypeNEVER' };
const never = (html, label) => { for (const [k, m] of Object.entries(NEVER)) assert.ok(!html.includes(m), `${label}: never-drawn ${k} drawn`); };

// 2. One demo person, every field filled with a value found nowhere else. Fictional.
const FULL = {
  id: 'p_ava', firstName: 'Ava', lastName: 'Hartley', fullName: 'Ava Hartley', kind: 'student', grade: 7, gender: 'female',
  zone: 'Yellow', churchId: 'c_vic', churchName: 'Victory Church',
  mobile: '0400111201', email: 'ava@example.test', parentGuardianName: 'Dana Hartley', parentRelation: 'mother', parentPhone: '0411222301',
  consentMedical: false, medicationConsent: null,
  dietaryRequirements: ['Peanut allergy', 'Vegetarian'], medicalConditions: ['Asthma'], otherMedications: 'Ventolin',
  hasMedicare: true, accommodationKind: 'classroom', accommodationLabel: 'Classroom Block Q',
  ...NEVER, blueCardCollected: false, blueCardExpiry: '2027-01-01',
  amountPaid: 77, registrationCost: 180, paymentStatus: 'unpaid', ticketNumber: 'T1', paymentStanding: { state: 'owing', owing: 123.45 },
  lifecycle: 'checked_out', atCamp: false, checkInHistory: [{ sessionId: 's1' }],
  signOutHistory: [{ type: 'out', reason: 'Picked up by parent (dentist)', leaderName: 'Rhea Okafor' }],
};
const LEADERS = [
  { role: 'leader', type: 'primary', name: 'Victory M1', gender: 'male', phone: '0433555401' },
  { role: 'leader', type: 'backup', name: 'Victory M2', gender: 'male', phone: '0433555402' },
];
const NOTES = [ // [category flag index in PERSON_NOTES, note]
  [0, { id: 'n1', camperId: 'p_ava', category: 'note', sensitive: false, body: 'plainMARK', authorName: 'VC', createdAt: '2026-12-01T01:00:00Z' }],
  [1, { id: 'n2', camperId: 'p_ava', category: 'note', sensitive: true, body: 'sensMARK', authorName: 'VC', createdAt: '2026-12-01T02:00:00Z' }],
  [2, { id: 'n3', camperId: 'p_ava', category: 'firstaid', sensitive: false, body: 'Problem: faMARK\nTreatment: Ice\nFirst-aider: Sam', authorName: 'FA', createdAt: '2026-12-01T03:00:00Z' }],
  [3, { id: 'n4', camperId: 'p_ava', category: 'prayer', sensitive: true, body: 'Recorded by: Jo\nprayMARK', authorName: 'PT', createdAt: '2026-12-01T04:00:00Z' }],
];
const STUB = { slot: 'function _personSlotBlueCard(p){return "STUBEXP 2027-01-01";}function _personSlotPayment(r){return "STUBPAY $123.45";}function _personSlotRegistration(r){return "STUBREG $123.45";}' };
vm.runInContext(STUB.slot, ctx); // the L5 slots, filled, so the table's gate on them is what is tested
const person = (kind, over) => ({ ...FULL, kind, grade: kind === 'leader' ? null : FULL.grade, ...over });
function shape(p, role) { // as person.dto.ts does for the role
  let o = { ...p };
  if (['church', 'firstAid', 'prayer'].includes(role)) o.parentPhone = '0411****01';
  if (['firstAid', 'prayer'].includes(role)) Object.assign(o, { amountPaid: null, registrationCost: null, paymentStanding: null, blueCardNumber: null, blueCardExpiry: null, blueCardCollected: null });
  if (role === 'prayer') Object.assign(o, { parentPhone: null, parentGuardianName: null, mobile: null });
  return o;
}
const render = (p, x, role, src) => { ctx.ACTOR = { role }; ctx.window = {}; return ctx._personHtml(p, x, role, src); };
function field(html, f) { // the element carrying data-pf="f", whole
  const i = html.indexOf('data-pf="' + f + '"');
  if (i < 0) return null;
  const open = html.lastIndexOf('<', i), tag = /^<(\w+)/.exec(html.slice(open))[1];
  let depth = 0;
  const re = new RegExp('<(/?)' + tag + '\\b', 'g');
  re.lastIndex = open;
  for (let m; (m = re.exec(html));) {
    depth += m[1] ? -1 : 1;
    if (!depth) return html.slice(open, html.indexOf('>', m.index) + 1);
  }
  throw new Error('unclosed ' + f);
}
const KEPT = { name: 'Ava Hartley', problem: 'keptMARK', treatment: 'Ice', who: 'Sam', brought: '', at: 1 };
const MARK = {
  'medical.alert': ['Asthma', 'Ventolin'], 'medical.medicare': ['revealMedicare'],
  'contact.leaders': ['Victory M1', '0433 555 401', '0433555401'], 'contact.parentName': ['Dana Hartley'],
  'contact.parentPhone': ['0411 222 301', '0411222301', '0411****01'], 'contact.mobile': ['0400 111 201', '0400111201'],
  'contact.email': ['ava@example.test'], 'consents.medical': ['Medical consent'], 'consents.painMeds': ['Pain meds'],
  'facts.dietary': ['Vegetarian'], 'facts.sleeping': ['Sleeping', 'C4'], 'facts.blueCard': ['Outstanding', 'Mark collected'],
  'slot.blueCardExpiry': ['STUBEXP'], 'facts.paid': ['$77'], 'slot.payment': ['STUBPAY'], 'facts.stillNeeded': ['Still needed'],
  'action.note': ['notePrompt('], 'action.firstAid': ['openFirstAidLog('], 'action.prayer': ['openPrayerLog('],
  'attendance.detail': ['dentist', 'Rhea Okafor'], 'attendance.button': ['signInPrompt(', 'signOutPrompt('],
  'slot.registration': ['STUBREG'], 'notes.unsent': ['not sent'],
};
const runs = (role) => (CARE.includes(role) ? ['camper'] : ['camper', 'registrant']);
let cells = 0;
function money(html, role, src, label) {
  if (!['church', 'zoneLeader', 'firstAid', 'prayer'].includes(role)) return;
  assert.ok(!html.includes('123.45'), label + ': no amount owing');
  const paid = field(html, 'facts.paid');
  const rest = paid ? html.replace(paid, '') : html;
  assert.ok(!rest.includes('$'), label + ': no "$" outside the Paid line');
  if (src === 'camper' || CARE.includes(role)) assert.ok(!paid, label + ': no Paid line');
}

// 3. Pass A: as the server sends it.
for (const role of PERSON_ROLES) {
  for (const src of runs(role)) {
    for (const kind of ['student', 'leader']) {
      const p = shape(person(kind), role);
      const notes = NOTES.filter(([k]) => PERSON_NOTES[role][k] === S).map(([, n]) => n);
      const x = { mode: 'at-camp', fresh: true, leaders: LEADERS, notes, rooms: ['C4', 'C5'], reg: p, kept: KEPT };
      const html = render(p, x, role, src), label = `A ${role}/${src}/${kind}`;
      for (const f of Object.keys(PERSON_VIEW)) {
        const want = pvExpected(f, role, p, src), got = field(html, f);
        cells++;
        if (want === H) { assert.ok(!got, `${label}: ${f} hidden`); continue; }
        assert.ok(got, `${label}: ${f} shown`);
        if (want === M) {
          assert.ok(/reveal/i.test(got), `${label}: ${f} masked with a Reveal`);
          assert.ok(!/tel:|sms:/.test(got), `${label}: ${f} no Call or Msg before Reveal`);
          assert.ok(!html.includes('0411 222 301') && !html.includes('0411222301'), `${label}: no cleartext parent number`);
        }
      }
      money(html, role, src, label); never(html, label);
    }
  }
}
// The spec's three sentences, said out loud.
{
  const p = (role) => render(shape(person('student'), role), { mode: 'at-camp', fresh: true, leaders: LEADERS, notes: [], rooms: ['C4', 'C5'] }, role, 'camper');
  const pr = p('prayer');
  assert.ok(!pr.includes('Medical consent') && !pr.includes('Pain meds') && !pr.includes('data-pf="contact.parent'), 'prayer: no consents, no parent number');
  for (const role of ['church', 'firstAid']) assert.ok(/data-pf="contact\.parentPhone"[^]*Reveal/.test(p(role)) && !p(role).includes('tel:0411'), role + ': parent number masked until Reveal');
  assert.ok(p('zoneLeader').includes('tel:0411222301'), 'zone leader: the number in clear, as today');
  assert.ok(!field(p('zoneLeader'), 'facts.sleeping').includes('C4'), 'zone leader: Sleeping kind only, no rooms');
  assert.ok(field(p('church'), 'facts.sleeping').includes('Victory Church rooms C4, C5'), 'church: the room list');
  assert.ok(!p('prayer').includes('Sign out of camp') && !p('firstAid').includes('Sign out of camp'), 'no Sign out of camp on the care views');
}

// 4. Pass B: as if the server leaked. No hidden field's value appears anywhere.
for (const role of PERSON_ROLES) {
  for (const src of runs(role)) {
    for (const kind of ['student', 'leader']) {
      const p = person(kind);
      const x = { mode: 'at-camp', fresh: true, leaders: LEADERS, notes: NOTES.map(([, n]) => n), rooms: ['C4', 'C5'], reg: p, kept: KEPT };
      const html = render(p, x, role, src), label = `B ${role}/${src}/${kind}`;
      for (const f of Object.keys(PERSON_VIEW)) {
        if (pvExpected(f, role, p, src) !== H) continue;
        for (const m of MARK[f] || []) assert.ok(!html.includes(m), `${label}: hidden ${f} leaks "${m}"`);
      }
      money(html, role, src, label); never(html, label);
    }
  }
}

// 5. Words: consents and the empty number (SAFETY-WORDS B1-B8, WORDS 19).
{
  const fa = (o) => render({ ...shape(person('student'), 'firstAid'), ...o }, { mode: 'at-camp', fresh: true, leaders: [] }, 'firstAid', 'camper');
  assert.ok(fa({ consentMedical: true, medicationConsent: 'yes' }).includes('Pain meds ✓ (Panadol, Ibuprofen, Antihistamine)'), 'B5');
  assert.ok(fa({ consentMedical: true, medicationConsent: 'no' }).includes('Pain meds: No. Do not give Panadol, Ibuprofen or Antihistamine until a parent or guardian says yes.'), 'B7');
  const b8 = fa({ consentMedical: false, medicationConsent: null });
  assert.ok(b8.includes('Before treating') && b8.includes('Medical consent: Not granted') && b8.includes('Pain meds: Not answered. Ask a parent or guardian before giving Panadol, Ibuprofen or Antihistamine.') && b8.includes('Ring the leader or parent first.'), 'B6/B8');
  assert.ok(fa({}).includes('No leader contact on file'), 'no leader on file');
  const ch = (o) => render({ ...shape(person('student'), 'church'), ...o }, { mode: 'at-camp', fresh: true }, 'church', 'camper');
  assert.ok(ch({ consentMedical: true, medicationConsent: 'yes' }).indexOf('Ring a parent before treating.') < 0, 'B4: no hint when both answered');
  assert.ok(ch({ consentMedical: true, medicationConsent: 'no' }).includes('>No<') && !ch({ consentMedical: true, medicationConsent: 'no' }).includes('Ring a parent'), 'B3: No, no hint of its own');
  assert.ok(ch({ medicationConsent: null }).includes('Ring a parent before treating.') && ch({}).includes('Not answered'), 'B4');
  assert.ok(ch({ mobile: null }).includes('No number on file'), 'no number on file');
  assert.ok(!ch({}).includes('detail-hd'), 'no hero');
  const notes = render(shape(person('student'), 'director'), { mode: 'at-camp', fresh: true, notes: [{ ...NOTES[2][1] }, { id: 't', category: 'testimony', body: 'x', authorName: 'VC', createdAt: '' }] }, 'director', 'camper');
  assert.ok(notes.includes('First aid · ') && notes.includes('Testimony · ') && !notes.includes('firstaid ·') && !notes.includes('testimony ·'), 'PE-B6 category words');
}

// 5b. L4.5 / L4.6: the notes feed and the kept first-aid log line.
{
  const fa = render(shape(person('student'), 'firstAid'), { mode: 'at-camp', fresh: true, leaders: [], notes: [NOTES[2][1]], kept: KEPT }, 'firstAid', 'camper');
  assert.ok(fa.includes('1 log not sent · <button') && fa.includes('openFirstAidLog('), 'first aid: "1 log not sent · Open"');
  assert.ok(!fa.includes('keptMARK'), 'the kept text itself is not on the person screen');
  assert.ok(render(shape(person('student'), 'firstAid'), { mode: 'at-camp', fresh: true, leaders: [], notes: [] }, 'firstAid', 'camper').indexOf('not sent') < 0, 'no kept log, no line');
  // Count counts cards: a prayer record with two amendments is one card (PE-B5); the tag is lavender, no triangle.
  const pr = { id: 'r1', camperId: 'p_ava', category: 'prayer', sensitive: true, body: 'Recorded by: Jo\nrecMARK', authorName: 'PT', createdAt: '2026-12-01T04:00:00Z' };
  const am = (i) => ({ id: 'a' + i, camperId: 'p_ava', category: 'prayer', sensitive: true, body: 'Amends: r1\nRecorded by: Jo\nam' + i, authorName: 'PT', createdAt: '2026-12-01T05:0' + i + ':00Z' });
  const prayer = render(shape(person('student'), 'prayer'), { mode: 'at-camp', fresh: true, leaders: [], notes: [pr, am(1), am(2), NOTES[0][1]] }, 'prayer', 'camper');
  assert.ok(prayer.includes('Notes (2)'), 'two cards, not four notes: ' + (/Notes \(\d+\)/.exec(prayer) || [])[0]);
  assert.ok(prayer.includes('class="pill pray">Prayer<') && !prayer.includes('Leader note') && !prayer.includes('Student note'), 'lavender Prayer tag, no "Leader note"');
  assert.ok(!/class="pill warn"[^>]*>[^<]*<svg[^>]*><\/svg> Prayer/.test(prayer), 'no red warning triangle on a prayer record');
}

// 5c. L5.3 / L5.5: the real slots (not stubs). Money cells: director and admin only; for every other
// role "123.45" (the owing figure) never occurs and the only "$" is the IA-14 Paid line before camp.
{
  const real = context();
  const draw = (p, role, src, x) => { real.ACTOR = { role }; real.window = { _budgetRegs: [] }; return real._personHtml(p, { mode: 'pre-camp', fresh: true, leaders: [], notes: [], reg: src === 'registrant' ? p : null, ...x }, role, src); };
  for (const role of PERSON_ROLES) {
    for (const src of runs(role)) {
      for (const pass of ['A', 'B']) {
        const p = pass === 'A' ? shape(person('student'), role) : person('student');
        const html = draw(p, role, src), label = `L5 ${pass} ${role}/${src}`;
        const pay = field(html, 'slot.payment'), reg = field(html, 'slot.registration');
        if (['director', 'admin'].includes(role) && src === 'registrant') {
          assert.ok(pay && pay.includes('Payment: $123.45 owing'), label + ': Payment line with the server amount');
          assert.ok(reg && reg.includes('>Registration<') && reg.includes('Cancel registration') && reg.includes('Record refund') && reg.includes('Change where they sleep'), label + ': Registration card');
          assert.ok(reg.includes('Paid $77 · Refunded $0') && !reg.includes('Clear<'), label + ': no Clear when nothing is set');
        } else {
          assert.ok(!pay && !reg, label + ': no money slots');
          money(html, role, src, label);
        }
      }
    }
  }
  const words = (ps) => real._personSlotPayment({ paymentStanding: ps });
  assert.strictEqual(words({ state: 'settled', owing: null }), 'Payment: Paid');
  assert.strictEqual(words({ state: 'free', owing: null }), 'Payment: Free place');
  assert.strictEqual(words({ state: 'refunded', owing: null }), 'Payment: Refunded');
  assert.strictEqual(words({ state: 'override', owing: null }), 'Payment: Paid (amount set by the office)');
  assert.strictEqual(words({ state: 'not-matched', owing: null }), 'Payment: No ticket or invoice matched yet');
  assert.strictEqual(words({ state: 'owing', owing: 120 }), 'Payment: $120 owing');
  assert.strictEqual(words({ state: 'owing', owing: null }), 'Payment: owing, amount unknown (no price on record)');
  assert.strictEqual(real._personSlotPayment({}), '', 'no paymentStanding, no line (nothing worked out on the phone)');
  const cx = real._personSlotRegistration({ id: 'p1', status: 'cancelled', cancelledAt: '2026-12-06T02:00:00Z', amountPaid: 50, amountPaidOverride: 200, refundAmount: 90 });
  assert.ok(cx.includes('Cancelled 6 Dec') && cx.includes('Undo cancel') && !cx.includes('Cancel registration'), 'cancelled: Undo cancel');
  real.window = {}; // R19b S1: Budget list not loaded: the card says where the figure is, it learns no price elsewhere
  assert.ok(real._personSlotRegistration({ id: 'p2', status: 'registered', amountPaid: 50 }).includes('Paid: open the Budget for the figure'), 'no Budget list: no guessed figure');
  assert.ok(cx.includes('Paid $200 (set by the office)') && cx.includes('regClearPaid(') && cx.includes('regClearRefund(') && cx.includes('Refunded $90'), 'override and refund each have a Clear');
}

// 6. Calls: opening the screen fires exactly PERSON_CALLS, nothing else.
async function opened(role, src, allreg) {
  const calls = [];
  const p = { ...FULL };
  const reply = (u) => (u.startsWith('/campers/') ? p : u.startsWith('/search/contacts/') ? LEADERS : u.startsWith('/accommodation/') ? { rooms: [] } : u.startsWith('/registrants/') ? p : []);
  const c = context({
    ACTOR: { role }, STACK: ['home', 'students'], TAB_OF: { home: 'home', students: 'students' }, ALLREG: allreg ? [p] : [],
    paint() {}, _spinner() {}, gotoTab() {}, _previewSimActive: () => false, document: { getElementById: () => null },
    api: async (u) => { calls.push(u.replace('p_ava', ':id').replace('c_vic', ':churchId')); return reply(u); },
  });
  await c.openPerson('p_ava', { src });
  assert.deepStrictEqual(c.STACK.slice(-1)[0], 'person', 'pushed once');
  assert.strictEqual(c.TAB_OF.person, 'students', 'the tab it was opened from stays lit');
  return calls.sort();
}
(async () => {
  for (const role of PERSON_ROLES) {
    for (const src of Object.keys(PERSON_CALLS[role])) {
      assert.deepStrictEqual(await opened(role, src, true), [...PERSON_CALLS[role][src]].sort(), `calls ${role}/${src}`);
    }
  }
  assert.deepStrictEqual(await opened('church', 'registrant', false), ['/registrants/:id'], 'cold My Youth open: the one fallback call, as today');
  console.log(`person-screen-harness: OK (${cells} role-by-field cells, ${PERSON_ROLES.length} roles, calls checked)`);
})().catch((e) => { console.error(e); process.exit(1); });
