/*
 * L4.4-L4.6: the Students list, the note sheet and the kept first-aid log.
 *   node scripts/person-forms-harness.js
 */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const SRC = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8').replace(/\r\n/g, '\n');
function extract(decl) {
  const i = SRC.indexOf(decl);
  if (i < 0) throw new Error('not found: ' + decl);
  let d = 0, st = false;
  for (let j = i; j < SRC.length; j++) {
    if (SRC[j] === '{') { d++; st = true; } else if (SRC[j] === '}') { d--; if (st && d === 0) return SRC.slice(i, j + 1); }
  }
  throw new Error('unbalanced ' + decl);
}
const line = (decl) => { const i = SRC.indexOf(decl); if (i < 0) throw new Error(decl); return SRC.slice(i, SRC.indexOf('\n', i)); };
const fn = (names) => names.map((n) => (SRC.includes('async function ' + n + '(') ? 'async ' : '') + extract('function ' + n + '(')).join('\n');
const code = [line('const esc='), line('const jsq='), line('const val='), line('const sel='), line('const _faKeepGet='),
  line('const _faPresenceMatters='), line('const _stuListed='), line('const _faKeptHtml='), line('const _faFormStrip='),
  line('const _pName='), line('const _ALLERGY_RE='),
  fn(['_faKeepKey', '_faKeepAll', '_faKeepPut', '_faKeepRowsHtml', '_faKeepForm', '_faTyped', 'saveFirstAidLog', 'busy', 'errLine',
    'drawAllStudents', 'faResultRow', '_faSetSignedIn', '_ctrlEnter', 'reviewNote', '_nmKey', '_medAlertRows', 'gbadge', '_noteBtn']),
  'let _faSignedInOnly=true,_asGender="all",_asQ="",_stuShowOff=false;'].join('\n');

function world(over) {
  const els = {}, mem = {}, calls = [], toasts = [], errs = [];
  const el = (id, value) => (els[id] = { id, value: value || '', disabled: false, innerHTML: '', nextElementSibling: null, classList: { contains: () => false },
    after(e) { errs.push(e); }, setAttribute() {}, removeAttribute() {}, set textContent(v) { this.innerHTML = v; }, focus() {}, isConnected: true, checked: false, click() { this.clicked = true; } });
  const c = {
    document: { createElement: () => ({ setAttribute() {}, classList: { add() {} } }), getElementById: (i) => els[i] || null, querySelectorAll: () => [] },
    localStorage: { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } },
    ACTOR: { role: 'firstAid', username: 'fa1' }, PREVIEW_MODE: false, ACCOUNT_PREVIEW: false, CAMP_MODE: 'at-camp', LAST_LEADER: '', _personCur: null, STACK: ['search', 'person', 'personform'],
    icSm: () => '', ic: () => '', toast: (m) => toasts.push(m), _personNoteAdded() {}, _formDone: async () => {}, _scrollToNewNote() {},
    helpTip: () => '', dtFmt: (s) => s, confirmNote: (id) => { c.confirmed = id; }, _actingName: () => '', _ndPut() {},
    api: async (u, o) => { calls.push([u, o && o.method]); if (c.fail) throw new Error('No signal'); return { id: 'n9' }; },
    String, Array, Object, JSON, Date, RegExp, Number, Promise, console, window: {}, setTimeout, clearTimeout, ...over,
  };
  vm.createContext(c);
  vm.runInContext(code, c);
  return { c, els, mem, calls, toasts, errs, el };
}

(async () => {
  // Kept log: failed send keeps it; a good send clears it; nothing posts until the tap.
  {
    const w = world(), { c } = w;
    ['faProblem', 'faTreatment', 'faWho', 'faBrought', 'faSave', 'faKept'].forEach((i) => w.el(i));
    w.els.faProblem.value = 'knee'; w.els.faTreatment.value = 'ice'; w.els.faWho.value = 'Sam';
    assert.strictEqual(w.calls.length, 0, 'no post before the tap');
    c.fail = true;
    await c.saveFirstAidLog('p1');
    assert.strictEqual(w.calls.length, 1, 'one post on one tap, no retry');
    const kept = c._faKeepAll().p1;
    assert.ok(kept && kept.problem === 'knee' && kept.who === 'Sam', 'failed save keeps the four fields');
    assert.ok(w.els.faKept.innerHTML.includes('Not sent. Kept on this phone.') && w.els.faSave.innerHTML.includes('Send'), 'status words and Send');
    assert.ok(c._faKeepRowsHtml().includes('not sent · <button'), 'Students list line');
    c.fail = false;
    await c.saveFirstAidLog('p1');
    assert.strictEqual(w.calls.length, 2);
    assert.deepStrictEqual(c._faKeepAll(), {}, 'a good send clears it');
    assert.ok(w.toasts.includes('Saved'));
    // empty fields: error under the field, nothing sent, nothing kept
    w.els.faProblem.value = ''; w.els.faTreatment.value = '';
    await c.saveFirstAidLog('p1');
    assert.strictEqual(w.calls.length, 2); assert.deepStrictEqual(c._faKeepAll(), {});
    assert.ok(w.errs.some((e) => e.textContent === 'Describe what happened or the treatment given.'), 'error under the field');
    // another role never sees or stores
    c.ACTOR = { role: 'church', username: 'x' };
    assert.strictEqual(vm.runInContext("_faKeepGet('p1')", c), null);
    assert.strictEqual(c._faKeepRowsHtml(), '');
  }
  // IA-15: a 401 runs leave('expired') before the send rejects (ACTOR null, form emptied). The log is still
  // kept, under the login that typed it, and no orphan 'ycp_fa_unsent_' key is written.
  {
    const w = world(), { c } = w;
    ['faProblem', 'faTreatment', 'faWho', 'faBrought', 'faSave', 'faKept'].forEach((i) => w.el(i));
    w.els.faProblem.value = 'knee'; w.els.faWho.value = 'Sam';
    let label = '';
    c.api = async () => {
      label = w.els.faSave.innerHTML;
      c.ACTOR = null; c._personCur = null;
      ['faProblem', 'faTreatment', 'faWho', 'faBrought', 'faKept'].forEach((i) => delete w.els[i]);
      w.els.faSave.isConnected = false; delete w.els.faSave;
      throw new Error('Session expired');
    };
    await c.saveFirstAidLog('p1');
    assert.strictEqual(label, 'Sending…', 'S3 status word while a try runs');
    assert.ok(!('ycp_fa_unsent_' in w.mem), 'no orphan key');
    const kept = JSON.parse(w.mem.ycp_fa_unsent_fa1 || '{}').p1;
    assert.ok(kept && kept.problem === 'knee' && kept.who === 'Sam', 'kept log survives expiry under the right login');
    c.ACTOR = null; c._faKeepPut('p2', { problem: 'x' });
    assert.ok(!('ycp_fa_unsent_' in w.mem), 'no login: nothing written');
  }
  // R18 S2: in an account preview the refused send is not kept (it would sit under the previewed login's key).
  {
    const w = world({ ACCOUNT_PREVIEW: true, PREVIEW_MODE: false }), { c } = w;
    ['faProblem', 'faTreatment', 'faWho', 'faBrought', 'faSave', 'faKept'].forEach((i) => w.el(i));
    w.els.faProblem.value = 'knee'; w.els.faWho.value = 'Sam'; c.fail = true;
    await c.saveFirstAidLog('p1');
    assert.deepStrictEqual(c._faKeepAll(), {}, 'preview: nothing kept');
    assert.strictEqual(w.els.faKept.innerHTML, '', 'preview: no Not sent strip');
  }
  // A second tap (or Ctrl/Cmd+Enter) while sending does nothing: no second post, no "Not sent".
  {
    const w = world(), { c } = w;
    ['faProblem', 'faTreatment', 'faWho', 'faBrought', 'faSave', 'faKept'].forEach((i) => w.el(i));
    w.els.faProblem.value = 'knee'; w.els.faWho.value = 'Sam'; w.els.faSave.disabled = true;
    await c.saveFirstAidLog('p1');
    assert.strictEqual(w.calls.length, 0); assert.strictEqual(w.els.faKept.innerHTML, '');
  }
  // No sender but the tap: the kept store is read only by the places that draw or send it.
  for (const m of SRC.matchAll(/_faKeepAll\(\)/g)) {
    const before = SRC.slice(0, m.index), f = before.lastIndexOf('\nfunction '), g = before.lastIndexOf('\nconst ');
    const name = SRC.slice(Math.max(f, g) + 1, Math.max(f, g) + 40);
    assert.ok(/_faKeepAll|_faKeepGet|_faKeepPut|_faKeepRowsHtml|_faKeepForm/.test(name), 'unexpected reader of the kept store: ' + name);
  }
  const leave = extract('function leave('), logout = leave.slice(0, leave.indexOf("if(reason==='refused')"));
  assert.ok(logout.includes('_faKeepKey()') && leave.split('_faKeepKey()').length === 2, 'kept log removed on logout only');
  // Students list
  {
    const w = world(), { c } = w;
    const P = (id, n, at, o) => ({ id, firstName: n, lastName: 'T', churchName: 'V', zone: 'Yellow', atCamp: at, ...o });
    c._allStu = undefined; c.window._allStu = [P('a', 'Ann', true), P('b', 'Bo', false), P('c', 'Cy', false)];
    c._allStu = c.window._allStu;
    vm.runInContext('var _allStu_=0', c);
    w.el('asList'); w.el('asKept'); w.el('asQ'); w.el('asChurch'); w.el('asZone');
    w.els.asChurch.value = ''; w.els.asZone.value = 'all';
    vm.runInContext('window._allStu=this._allStu', c);
    c.drawAllStudents();
    const h = w.els.asList.innerHTML;
    assert.ok(h.includes('Ann') && !h.includes('Bo T') && h.includes('2 more not on site · <button') && h.includes('Show'), '2 more not on site · Show');
    assert.ok(!h.includes('&amp;amp;'), 'no literal amp');
    vm.runInContext('_stuShowOff=true', c); c.drawAllStudents();
    assert.ok(w.els.asList.innerHTML.includes('Bo') && w.els.asList.innerHTML.includes('Not on site'), 'Show lists them with the mark');
    vm.runInContext('_stuShowOff=false;_faSignedInOnly=false', c); c.drawAllStudents();
    assert.ok(w.els.asList.innerHTML.indexOf('Ann') < w.els.asList.innerHTML.indexOf('Bo'), 'tick off: everyone, on site first');
    assert.ok(vm.runInContext("_stuListed({lifecycle:'registered'})&&!_stuListed({lifecycle:'cancelled'})&&_stuListed({lifecycle:'cancelled',checkInHistory:[{}]})", c), 'T-2 list rule');
  }
  // Note sheet: a plain note saves on the first tap; Ctrl/Cmd+Enter taps the button.
  {
    const w = world({ ACTOR: { role: 'church', displayName: 'VC' } }), { c } = w;
    w.el('noteBody', 'hi'); w.el('noteSensitive'); w.el('noteSave');
    c.reviewNote('p1', 'Ava');
    assert.strictEqual(c.confirmed, 'p1', 'plain note: no review sheet');
    c.confirmed = null; w.els.noteSensitive.checked = true;
    let sheet = ''; c.modal = (h) => { sheet = h; };
    c.reviewNote('p1', 'Ava');
    assert.ok(!c.confirmed && sheet.includes('Review note') && sheet.includes('Save note'), 'sensitive note goes to review');
    const e = { ctrlKey: false, metaKey: true, key: 'Enter', preventDefault() { this.p = 1; } };
    c._ctrlEnter(e, 'noteSave'); assert.ok(w.els.noteSave.clicked && e.p, 'Cmd+Enter');
  }
  const notePrompt = extract('function notePrompt(');
  assert.ok(/Their church can read this note unless you mark it sensitive\.<\/p>\s*<div class="tglrow"/.test(notePrompt), 'IA-24 line directly above the sensitive row');
  console.log('person-forms-harness: OK');
})().catch((e) => { console.error(e); process.exit(1); });
