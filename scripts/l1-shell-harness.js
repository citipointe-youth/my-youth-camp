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
    document: { getElementById: id => els[id] || null, createElement: mkEl, documentElement: { style: { setProperty() {} } } },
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
// ---- END
console.log("l1-shell-harness: "+pass+" checks passed");
