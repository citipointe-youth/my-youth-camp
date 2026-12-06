/*
 * L1 shell harness (camp round, lane L1). Runs the REAL toast / busy / savedTick / errLine /
 * contactPair / _isTabRoot from public/index.html against a tiny DOM stub.   node scripts/l1-shell-harness.js
 */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const SRC = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
function extract(decl) {
  const i = SRC.indexOf(decl);
  if (i < 0) throw new Error('not found in index.html: ' + decl);
  let depth = 0, started = false;
  for (let j = i; j < SRC.length; j++) {
    if (SRC[j] === '{') { depth++; started = true; } else if (SRC[j] === '}') { depth--; if (started && depth === 0) return SRC.slice(i, j + 1); }
  }
  throw new Error('unbalanced: ' + decl);
}
function mkEl(tag) {
  const cls = new Set(), kids = [];
  const e = { tag, children: kids, style: {}, attrs: {}, textContent: '', disabled: false, isConnected: true, className: '',
    classList: { add: (...c) => c.forEach(x => cls.add(x)), remove: (...c) => c.forEach(x => cls.delete(x)), contains: c => cls.has(c),
      toggle: (c, on) => { (on === undefined ? !cls.has(c) : on) ? cls.add(c) : cls.delete(c); } },
    setAttribute(k, v) { this.attrs[k] = String(v); }, removeAttribute(k) { delete this.attrs[k]; },
    appendChild(c) { kids.push(c); return c; }, insertAdjacentHTML() {}, };
  Object.defineProperty(e, 'textContent', { get() { return this._t || kids.map(k => k.textContent).join(''); }, set(v) { this._t = v; if (v === '') kids.length = 0; } });
  return e;
}
function world(extra) {
  const els = { toast: mkEl('div'), modal: mkEl('div') };
  const timers = [];
  const ctx = Object.assign({
    document: { getElementById: id => els[id] || null, querySelector: () => els.saveBar || null, createElement: mkEl, documentElement: { style: { setProperty() {} } } },
    setTimeout: (f, ms) => { timers.push({ f, ms }); return timers.length; }, clearTimeout: () => { timers.length = 0; },
    String, Math, Promise, console, esc: s => String(s), jsq: s => String(s), els,
  }, extra || {});
  vm.createContext(ctx);
  return { ctx, els, timers, load: names => names.forEach(n => vm.runInContext(n.startsWith('let ') ? n : extract(n), ctx)) };
}
let pass = 0; const ok = (c, m) => { assert.ok(c, m); pass++; };

// ---- toast
{
  const w = world(); w.load(['let tT;', 'function _toastHide', 'function toast']);
  const t = w.els.toast;
  w.ctx.toast('Hello'); ok(t.classList.contains('show') && t.textContent === 'Hello', 'plain toast shows');
  ok(!t.classList.contains('has-act') && t.attrs['aria-live'] === 'polite', 'plain toast is not clickable, polite');
  ok(w.timers[0].ms === 2400, 'plain time floor');
  let fired = 0; w.ctx.toast('Gone', { action: { label: 'Undo', fn: () => fired++ }, ms: 5000 });
  ok(t.children.length === 2 && t.children[1].textContent === 'Undo', 'one action button');
  ok(t.classList.contains('has-act') && w.timers[0].ms === 5000, 'action toast takes ms');
  t.children[1].onclick({ stopPropagation() {} }); ok(fired === 1 && !t.classList.contains('show'), 'action runs and hides');
  w.ctx.toast('Plain after'); ok(t.children.length === 1 && !t.classList.contains('has-act'), 'latest wins, action dropped');
  w.ctx.toast('Bad', { error: 1 }); ok(t.classList.contains('error') && t.attrs['aria-live'] === 'assertive' && w.timers.length === 0, 'error stays, assertive');
  w.els.modal.classList.add('show'); w.ctx.toast('x'); ok(t.classList.contains('over-sheet'), 'over a sheet');
  w.els.modal.classList.remove('show'); w.els.undoToast = { style: { display: 'flex' } }; w.ctx.toast('x'); ok(t.classList.contains('above-undo'), 'above the undo bar');
  w.els.undoToast = null; w.els.saveBar = {}; w.ctx.toast('x'); ok(t.classList.contains('above-undo'), 'above a sticky save bar');
  w.els.saveBar = null; w.ctx.toast('x'); ok(!t.classList.contains('above-undo'), 'no offset without a bar');
}
// ---- sheets
{
  let reduced = false;
  const w = world({ window: { matchMedia: () => ({ matches: reduced }) }, matchMedia: () => ({ matches: reduced }), _confirmResolver: null, _modalReturnFocus: null, _focusFirstInModal() {} });
  const sheet = mkEl('div'); sheet.innerHTML = ''; sheet.insertAdjacentHTML = (_, h) => { sheet.innerHTML += h; };
  w.els.sheet = sheet;
  w.load(['let _modalCloseT;', 'function _reducedMotion', 'function modal', 'function closeModal']);
  const m = w.els.modal;
  w.ctx.modal('<h3>Hi</h3>'); ok(m.classList.contains('show') && sheet.innerHTML.startsWith('<h3>Hi</h3><button type="button" class="sheet-x"'), 'close button follows the content');
  w.ctx.closeModal(); ok(!m.classList.contains('show') && m.classList.contains('closing'), 'show gone in the same tick, closing added');
  w.ctx.modal('<p>next</p>'); ok(m.classList.contains('show') && !m.classList.contains('closing'), 'close-then-open shows the new sheet');
  reduced = true; w.ctx.closeModal(); ok(!m.classList.contains('closing'), 'no closing motion under reduced motion');
}
// ---- contact pair, busy
{
  const w = world({ esc: s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'), jsq: s => String(s), icSm: n => '[' + n + ']' });
  w.load(['function fmtPhone', 'function contactPair']);
  const c = w.ctx.contactPair;
  ok(c('').includes('No number on file') && !c('').includes('<a'), 'no number: plain text');
  const h = c('0412345678', { name: 'Sam Test' });
  ok(h.includes('href="tel:0412345678"') && h.includes('href="sms:0412345678"') && h.includes('0412 345 678') && !/copy/i.test(h), 'pair: tel, sms, no Copy');
  const m = c('04** *** 678', { reveal: { id: 'c1', role: 'mother' } });
  ok(m.includes('revealContact(this,') && m.includes('Reveal') && !m.includes('tel:'), 'masked with reveal: Reveal button only');
  ok(!c('04** *** 678').includes('<button'), 'masked without reveal: text only');
  const b = mkEl('button'); b.innerHTML = 'Save'; b.setAttribute = (k, v) => { b.attrs[k] = v; };
  const w2 = world(); w2.load(['async function busy']);
  let n = 0, during;
  const p = w2.ctx.busy(b, '', async () => { n++; during = b.disabled; await w2.ctx.busy(b, '', async () => { n++; }); return 7; });
  p.then(v => { ok(v === 7 && n === 1 && during === true && b.disabled === false && b.innerHTML === 'Save', 'busy: one run, second tap ignored, restored'); console.log('l1 busy ok'); });
}
// ---- tab roots, ago
{
  let wide = false;
  const w = world({ ACTOR: { role: 'church' }, CAMP_MODE: 'at-camp', _isWide: () => wide, campPhase: () => 'checkin' });
  w.load(['const NAV_ITEM={', 'const _CARE=', 'const NAV={', 'function navModel', 'function _isTabRoot', 'function _agoText']);
  const r = w.ctx._isTabRoot;
  ok(r('home') && r('checkin') && r('students') && r('notifs') && !r('camper') && !r('budget'), 'tab roots for church at camp');
  w.ctx.ACTOR = { role: 'director' }; ok(!r('budget'), 'extras are not roots on a phone'); wide = true; ok(r('budget'), 'sidebar extras are roots when wide');
  ok(w.ctx._agoText(20000) === 'just now' && w.ctx._agoText(5 * 60000) === '5 min ago' && w.ctx._agoText(3 * 3600000) === '3 h ago', 'ago text');
}
// ---- END
console.log("l1-shell-harness: "+pass+" checks passed");
