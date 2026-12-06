/*
 * Check-in instant flip harness (camp round 2026-12-06, L3.3-L3.5, design-L3.md section 7).
 * Runs the REAL check-in queue span, _performCheck, undoCheck, the gather (_renderDailyCheckin),
 * the painter (_ciPaint), the Undo toast functions and _ciNet from public/index.html in a vm, with
 * a fake server behind _doFetch, a clock the test controls and a fake paint() that keeps the HTML.
 * Taps run the onclick text taken from the painted HTML, so the test taps what a finger would.
 *
 *   node scripts/checkin-flip-harness.js
 */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const SRC = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8').split('\r\n').join('\n');
function between(a, b) { const i = SRC.indexOf(a), j = SRC.indexOf(b, i); if (i < 0 || j < 0) throw new Error('markers ' + a + ' / ' + b); return SRC.slice(i, j); }
function extract(sig) { const i = SRC.indexOf(sig); if (i < 0) throw new Error('missing ' + sig); let d = 0, s = false; for (let k = i; k < SRC.length; k++) { if (SRC[k] === '{') { d++; s = true; } else if (SRC[k] === '}') { d--; if (s && !d) return SRC.slice(i, k + 1); } } }
const line = (start) => { const i = SRC.indexOf(start); if (i < 0) throw new Error('missing ' + start); return SRC.slice(i, SRC.indexOf('\n', i)); };
const flush = async (n = 30) => { for (let i = 0; i < n; i++) await new Promise((r) => setImmediate(r)); };
const ROSTER = [['a1', 'Ava', 'Hartley', 'female'], ['b1', 'Ben', 'Okafor', 'male'], ['c1', 'Cal', 'Nguyen', 'male']];

function box(opt = {}) {
  const clock = { t: Date.now() };
  class FDate extends Date { static now() { return clock.t; } }
  const store = {};
  // server: what /status says, what POSTs landed, and how a POST is answered
  const srv = { in: {}, posts: [], mode: 'ok', hold: null, reads: 0, calls: [] };
  const out = { html: '', paints: 0, toasts: [], hides: 0, errs: [] };
  const timers = new Map(); let tid = 0;
  const input = { id: 'nmQ_checkin', value: '', focus() { doc.activeElement = this; if (opt.focusThrows) throw new Error('focus'); }, select() { this.selected = true; }, setSelectionRange() {} };
  const doc = {
    activeElement: null,
    getElementById: (id) => (id === 'nmQ_checkin' ? input : null),
    querySelectorAll: () => [],
    querySelector: (sel) => {
      if (opt.qsThrows) throw new Error('qs');
      let m = /data-ci="([^"]+)"/.exec(sel);
      if (m) return out.html.includes('data-ci="' + m[1] + '"') ? { offsetHeight: 52 } : null;
      if (sel.includes('ci-done')) return out.html.includes('class="ci-done"') ? { open: !!out.doneOpen } : null;
      if (sel === '#toast .toast-msg') return out.toastUp ? { textContent: out.toasts[out.toasts.length - 1].m } : null;
      return null;
    },
  };
  const fail = (o) => Object.assign(new Error(o.message || 'x'), o);
  const c = {
    console, JSON, Set, Map, Promise, Math, Object, Array, String, Error, Date: FDate,
    setTimeout: (f, ms) => { const id = ++tid; timers.set(id, { f, ms, at: clock.t + (ms || 0) }); return { fake: id }; },
    clearTimeout: (h) => { if (h && h.fake) timers.delete(h.fake); },
    navigator: { onLine: true }, window: { matchMedia: () => ({ matches: !!opt.reduce }) },
    matchMedia: () => ({ matches: !!opt.reduce }),
    localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } },
    document: doc,
    paint: (id, html) => { if (opt.paintThrows) throw new Error('paint'); if (id === 'checkin') { out.html = html; out.paints++; if (!out.flipCalls) out.flipCalls = srv.calls.slice(); } },
    toast: (m, o) => { if (opt.toastThrows) throw new Error('toast'); out.toasts.push({ m, o: o || {} }); out.toastUp = true; },
    _toastHide: () => { out.hides++; out.toastUp = false; },
    _doFetch: async (p, o) => {
      srv.calls.push(p);
      if (!c.navigator.onLine) throw fail({ transient: true, message: 'No signal.' });
      if (p === '/checkin' && o.method === 'POST') {
        if (srv.hold) { const h = srv.hold; srv.hold = null; await h; }
        if (srv.mode === '503') throw fail({ transient: true, status: 503, message: 'Server error' });
        if (srv.mode === '400') throw fail({ status: 400, message: 'Check-in is closed right now' });
        srv.posts.push(o.body.camperId + ':' + o.body.type); srv.in[o.body.camperId] = o.body.type === 'in';
        return { ok: true };
      }
      if (p === '/checkin/sessions') return [{ id: 's1', label: 'Sun AM' }];
      if (p === '/checkin/sessions/current') return { id: 's1' };
      if (p === '/checkin/sessions/s1/status') {
        srv.reads++;
        const said = srv.override || srv.in;
        return { session: { id: 's1', label: 'Sun AM' }, notOnSiteCount: opt.nos !== undefined ? opt.nos : (opt.regs || []).length, roster: ROSTER.map(([id, f, l, g]) => ({ camperId: id, firstName: f, lastName: l, gender: g, grade: 9, church: (opt.churches || {})[id], checkedIn: !!said[id] })) };
      }
      if (p === '/registrants' && opt.regs) { srv.regReads = (srv.regReads || 0) + 1; if (opt.regs === 'fail') throw fail({ transient: true, status: 503 }); return opt.regs; }
      if (p === '/accounts/churches' && opt.churchRecs) { if (opt.churchRecs === 'fail') throw fail({ transient: true, status: 503 }); return opt.churchRecs; }
      throw new Error('unexpected ' + p);
    },
  };
  vm.createContext(c);
  vm.runInContext(`var Cache={get:()=>null,set(){},clear(){}},_inflight=new Map(),_invalidate=()=>{};
var PREVIEW_MODE=false,ACCOUNT_PREVIEW=false,TOKEN='tok',ACTOR=${JSON.stringify(opt.actor || { id: 'u1', username: 'admin', role: 'admin' })};
var SETTINGS={},STACK=['checkin'],SESSIONS=[],SEL_SESSION=null,LEADER_INITIALS='AD',_bootOffline=false,_rosterInUse=false,_previewLocalFlips={};
var FILTER={gender:'all',grade:'all',zone:'all',church:'all'},GRADES=[7,8,9,10,11,12],_ciPulseChurch=null,_ciQ='';
var _offlineBootRecover=()=>{},_rosterSynced=()=>{},_rosterView=()=>null,_saveFilters=()=>{},_ciFilter=()=>FILTER;
var _previewSimActive=()=>false,_ensureInitials=()=>true,_ciLabel=s=>s.label||s.id||'',dtFmt=s=>s;
var contactPair=(ph)=>ph?'<span class="cp">CALL '+ph+'</span>':'<span class="cp cp-none">No number on file</span>',_filterActive=f=>Object.keys(f).some(k=>f[k]!=='all'),_filterBits=f=>[f.church!=='all'?f.church:'',f.gender!=='all'?(f.gender==='male'?'Guys':'Girls'):''].filter(Boolean).join(' · '),_scoped=p=>p,gbadge=()=>'',_medPill=()=>'',ic=()=>'',icSm=()=>'',helpTip=()=>'',_filterBanner=()=>'',_NM_NONE='',_applyNameFilter=()=>{};
var _nameSearchHtml=()=>'<input id="nmQ_checkin">',_nmKey=s=>String(s).toLowerCase(),_tabDueSet=null,_setTabDue=n=>{_tabDueSet=n;};
var RENDER={};`, c);
  vm.runInContext(line('const esc=s=>') + '\n' + line('const jsq=s=>'), c);
  vm.runInContext(between('async function api(', '/* After login, warm'), c);
  vm.runInContext(between('const CHECKIN_QUEUE=[]', 'function _dismissFailedCheckins(').replace("window.addEventListener('online'", "void 0&&window.addEventListener('online'"), c);
  vm.runInContext(extract('function _dismissFailedCheckins('), c);
  vm.runInContext(extract('function _reducedMotion('), c);
  vm.runInContext(line('const _rosterStatus=') + '\n' + extract('function _rosterKey(') + extract('function _rosterSave('), c);
  vm.runInContext(between('async function _renderDailyCheckin(){', 'function selDay('), c);
  vm.runInContext(line('function stHtml(') + '\n' + line('function _ciNet('), c);
  vm.runInContext(between("let _ciUndoMsg='';", 'function undoCheck(){'), c);
  vm.runInContext(extract('function _performCheck(') + extract('function undoCheck('), c);
  vm.runInContext(`RENDER.checkin=_renderDailyCheckin;var _rCheckin=()=>_renderDailyCheckin().catch(e=>{__errs.push(String(e&&e.message));});`, c);
  c.__errs = out.errs;
  const r = (code) => vm.runInContext(code, c);
  // Rows of the painted due list, in order: {id, cls, onclick}. The Done fold is after <details.
  const rows = (part) => {
    const h = out.html, k = h.indexOf('<details class="ci-done"'), s = part === 'done' ? (k < 0 ? '' : h.slice(k)) : (k < 0 ? h : h.slice(0, k));
    return [...s.matchAll(/<div class="(row[^"]*)" data-ci="([^"]+)"([^>]*)>/g)].map((m) => ({ id: m[2], cls: m[1], attrs: m[3], onclick: (/ onclick="([^"]*)"/.exec(m[3]) || [])[1] || null }));
  };
  const due = () => rows('due').map((x) => x.id + (x.cls.includes('ci-in') ? '(ci-in)' : ''));
  const done = () => rows('done').map((x) => x.id);
  const unesc = (s) => s.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&');
  const tapRow = (id) => { const x = rows('due').find((y) => y.id === id); assert.ok(x && x.onclick, 'row ' + id + ' is tappable'); r(unesc(x.onclick)); };
  const q = () => JSON.parse(r('JSON.stringify(CHECKIN_QUEUE.map(e=>e.camperId+":"+e.type))'));
  const disk = () => JSON.parse(store.ycp_ciq_admin || '[]').map((e) => e.camperId + ':' + e.type);
  const status = () => (/<div class="ci-status" role="status">([^<]*)<\/div>/.exec(out.html) || [])[1];
  const fire = async (pred = () => true) => { const all = [...timers.entries()].filter(([, t]) => pred(t)); all.forEach(([k]) => timers.delete(k)); for (const [, t] of all) t.f(); await flush(); };
  const hold = () => { let res; srv.hold = new Promise((x) => (res = x)); return () => res(); };
  // Every due row's onclick names its own data-ci, and a fold row has none.
  const rowsHonest = () => rows('due').forEach((x) => {
    if (x.cls.includes('ci-in')) assert.strictEqual(x.onclick, null, 'a ci-in row has no onclick');
    else if (x.onclick) assert.ok(x.onclick.includes("_performCheck('" + x.id + "'"), 'row ' + x.id + ' taps itself');
  });
  return { c, r, srv, out, store, clock, timers, rows, due, done, tapRow, q, disk, status, fire, hold, rowsHonest, input, doc,
    open: async () => { r('_queueLoad(true)'); await r('_rCheckin()'); await flush(); } };
}

const results = []; let failures = 0;
async function T(name, fn) { try { await fn(); results.push('PASS ' + name); } catch (e) { failures++; results.push('FAIL ' + name + '\n     ' + (e && e.stack)); } }

(async () => {
await T('1 tap with the network down: flips at once and queues one entry', async () => {
  const b = box(); await b.open();
  assert.deepStrictEqual(b.due(), ['a1', 'b1', 'c1']);
  b.c.navigator.onLine = false;
  const fetchesBefore = b.srv.calls.length;
  b.out.flipCalls = null;
  b.tapRow('a1'); // synchronous: nothing awaited, nothing flushed
  assert.deepStrictEqual(b.out.flipCalls.slice(fetchesBefore), ['/checkin'], 'before the flip only the queue drain (unchanged) tried the network');
  assert.deepStrictEqual(b.due(), ['a1(ci-in)', 'b1', 'c1'], 'Ava folds in place');
  assert.ok(/2 to go/.test(b.out.html), 'count one lower');
  assert.strictEqual(b.r('_tabDueSet'), 2, 'R18 S1: the tap-time paint sets the tab mark through _setTabDue');
  assert.deepStrictEqual(b.done(), ['a1'], 'Ava in Done at once');
  const doneHtml = b.out.html.slice(b.out.html.indexOf('<details class="ci-done"'));
  assert.ok(doneHtml.includes('Waiting to send'), 'Done row says Waiting to send');
  assert.deepStrictEqual(b.q(), ['a1:in']); assert.deepStrictEqual(b.disk(), ['a1:in']);
  assert.deepStrictEqual(b.srv.posts, []);
  assert.strictEqual(b.status(), 'No signal. 1 check-in waiting to send.');
  const t = b.out.toasts[b.out.toasts.length - 1];
  assert.strictEqual(t.m, 'Ava Hartley · waiting to send'); assert.strictEqual(t.o.action.label, 'Undo');
  b.rowsHonest();
  await flush();
  assert.deepStrictEqual(b.q(), ['a1:in'], 'still queued after the failed reads');
  assert.deepStrictEqual(b.done(), ['a1'], 'a failed gather leaves the flip on screen');
});

await T('2 a 5xx leaves the entry queued; a later try sends it and says so', async () => {
  const b = box(); await b.open();
  b.srv.mode = '503';
  b.tapRow('a1'); await flush();
  assert.deepStrictEqual(b.q(), ['a1:in']); assert.strictEqual(b.r('CHECKIN_QUEUE[0].tries'), 1);
  assert.deepStrictEqual(b.disk(), ['a1:in']); assert.ok(b.r('!!_drainRetry'), 'retry armed'); assert.strictEqual(b.r('_checkinFailed'), 0);
  b.clock.t += 600; b.r('_ciPaint()');
  assert.deepStrictEqual(b.due(), ['b1', 'c1']); assert.deepStrictEqual(b.done(), ['a1']);
  assert.ok(b.out.html.slice(b.out.html.indexOf('ci-done')).includes('Waiting to send'));
  assert.strictEqual(b.status(), 'The app had a problem. 1 check-in waiting to send.');
  b.srv.mode = 'ok';
  await b.fire((t) => t.ms === 30000);
  assert.deepStrictEqual(b.srv.posts, ['a1:in']); assert.deepStrictEqual(b.q(), []);
  assert.ok(!b.out.html.includes('Waiting to send') && !b.out.html.includes('Sending…'), 'no mark');
  assert.strictEqual(b.status(), '1 check-in sent.');
  b.clock.t += 6000; await b.fire((t) => t.ms < 6000 && t.ms > 4000);
  assert.strictEqual(b.status(), '', 'the sent line goes after 5 s');
});

await T('3 Undo before send removes it; nothing is ever posted', async () => {
  const b = box(); await b.open();
  b.c.navigator.onLine = false;
  b.tapRow('a1'); await flush();
  assert.deepStrictEqual(b.q(), ['a1:in']);
  const undo = b.out.toasts.filter((t) => t.o.action).pop();
  b.r('_toastHide()'); undo.o.action.fn(); // what the toast button does
  assert.deepStrictEqual(b.q(), []); assert.deepStrictEqual(b.disk(), []);
  assert.deepStrictEqual(b.due(), ['a1', 'b1', 'c1'], 'Ava back first, same task');
  const last = b.out.toasts[b.out.toasts.length - 1];
  assert.strictEqual(last.m, 'Undone: Ava Hartley'); assert.strictEqual(last.o.ms, 2000); assert.ok(!last.o.action);
  b.c.navigator.onLine = true; b.r('drainQueue()'); await b.fire(); await flush();
  assert.deepStrictEqual(b.srv.posts, [], 'no POST for Ava, ever');
});

await T('4 two fast taps on neighbouring rows check in the two right children', async () => {
  const b = box(); await b.open();
  b.tapRow('a1');
  b.rowsHonest();
  b.clock.t += 100;
  b.r("_performCheck('b1','in','Ben Okafor')"); // Ben's row, under the lock
  assert.deepStrictEqual(b.q(), ['a1:in'], 'second tap inside 500 ms is not queued');
  assert.ok(/That tap on Ben Okafor was ignored/.test(b.out.toasts[b.out.toasts.length - 1].m), 'and it says so');
  await flush();
  b.rowsHonest();
  b.clock.t += 500; b.r('_ciPaint()');
  const first = b.rows('due').find((x) => x.onclick);
  assert.strictEqual(first.id, 'b1', 'the first tappable row is Ben');
  b.tapRow(first.id); b.rowsHonest(); await flush();
  assert.deepStrictEqual(b.srv.posts, ['a1:in', 'b1:in']);
  assert.ok(!b.srv.posts.some((p) => p.startsWith('c1')), 'Cal never queued');
  b.rowsHonest();
});

await T('5 row order through the fold', async () => {
  const b = box(); await b.open();
  b.c.navigator.onLine = false; // keep the gather from repainting under the test
  b.tapRow('a1');
  assert.deepStrictEqual(b.due(), ['a1(ci-in)', 'b1', 'c1']);
  assert.ok(/animation-delay:250ms/.test(b.out.html));
  b.clock.t += 300; b.r('_ciPaint()');
  assert.deepStrictEqual(b.due(), ['a1(ci-in)', 'b1', 'c1']); assert.ok(/animation-delay:-50ms/.test(b.out.html));
  b.clock.t += 150; b.r('_ciPaint()');
  assert.deepStrictEqual(b.due(), ['b1', 'c1']);
});

await T('6 a display fault costs no tap', async () => {
  {
    const bb = box({ paintThrows: true, toastThrows: true, qsThrows: true }); bb.r("SESSIONS=[{id:'s1'}];SEL_SESSION='s1';_lastRoster=[{id:'a1',name:'Ava Hartley',srv:false,present:false}];_ciView={sessionId:'s1',label:'x'}");
    bb.r("_performCheck('a1','in','Ava Hartley')"); await flush();
    assert.deepStrictEqual(bb.srv.posts, ['a1:in']); assert.deepStrictEqual(bb.q(), []);
    assert.strictEqual(bb.r('_checkinFailed'), 0); assert.strictEqual(bb.r('_undoCamperId'), 'a1');
  }
  const b = box(); await b.open();
  // the real 'synced' hook swallows its own faults: make its first write throw
  b.r('_ciSent=new Proxy({},{set(){throw new Error("hook")}})');
  b.tapRow('a1'); await flush();
  assert.deepStrictEqual(b.srv.posts, ['a1:in']); assert.strictEqual(b.r('_checkinFailed'), 0, 'a fault in the synced hook is not a failed tap');
});

await T('7 Undo while in flight: in then out, Ava back in the due list', async () => {
  const b = box(); await b.open();
  const release = b.hold();
  b.tapRow('a1');
  b.out.toasts.filter((t) => t.o.action).pop().o.action.fn();
  assert.deepStrictEqual(b.q(), ['a1:in', 'a1:out']);
  assert.ok(b.due().includes('a1'));
  release(); await flush(); await flush();
  assert.deepStrictEqual(b.srv.posts, ['a1:in', 'a1:out']);
  assert.ok(b.due().includes('a1'), 'Ava in the due list');
});

await T('8 4xx drop: back in the list, red banner, only its own toast hidden', async () => {
  const b = box(); await b.open();
  b.srv.mode = '400';
  b.tapRow('a1'); await flush();
  assert.deepStrictEqual(b.q(), []); assert.strictEqual(b.r('_checkinFailed'), 1);
  b.clock.t += 600; b.r('_ciPaint()');
  assert.ok(b.due().includes('a1') && !b.due().includes('a1(ci-in)'));
  assert.ok(/Not sent: Ava Hartley\. Check-in is closed right now\. Check them on the Students tab before trying again\. Tap to dismiss\./.test(b.out.html));
  assert.ok(b.out.hides >= 1, 'the Undo toast for Ava was hidden');
  // an unrelated toast is left alone
  const b2 = box(); await b2.open(); b2.srv.mode = '400';
  b2.tapRow('a1'); b2.out.toasts.push({ m: 'Something else', o: {} }); const h = b2.out.hides;
  await flush();
  assert.strictEqual(b2.out.hides, h, 'an unrelated toast is not hidden');
});

await T('9 a sent row does not jump back on a stale read', async () => {
  const b = box(); await b.open();
  b.tapRow('a1'); await flush();
  assert.deepStrictEqual(b.srv.posts, ['a1:in']);
  b.clock.t += 600; b.r('_ciPaint()'); assert.deepStrictEqual(b.done(), ['a1']);
  b.srv.override = {}; // a read asked before the POST landed
  await b.r('_rCheckin()'); assert.deepStrictEqual(b.done(), ['a1'], 'within 30 s the send wins');
  b.clock.t += 31000; await b.r('_rCheckin()'); assert.deepStrictEqual(b.done(), [], 'after 30 s the read wins');
});

await T('10 reduced motion: removed at once', async () => {
  const b = box({ reduce: true }); await b.open();
  b.c.navigator.onLine = false;
  b.tapRow('a1');
  assert.ok(!b.out.html.includes('ci-in'));
  assert.deepStrictEqual(b.due(), ['b1', 'c1']);
});

await T('11 offline/online repaint from memory, no fetch, queue untouched', async () => {
  const b = box(); await b.open();
  b.c.navigator.onLine = false; b.tapRow('a1'); await flush();
  const qb = JSON.stringify(b.r('CHECKIN_QUEUE')), reads = b.srv.reads, paints = b.out.paints;
  b.r('_ciNet()');
  assert.strictEqual(b.out.paints, paints + 1, 'painted in the same task'); assert.ok(b.status().startsWith('No signal.'));
  assert.strictEqual(b.srv.reads, reads); assert.strictEqual(JSON.stringify(b.r('CHECKIN_QUEUE')), qb);
  b.c.navigator.onLine = true; b.r('_ciNet()');
  assert.strictEqual(b.status(), 'Can&#39;t connect. 1 check-in waiting to send.', 'the line changes'); assert.strictEqual(b.srv.reads, reads, '_ciNet starts no fetch');
});

await T('12 the saved offline list keeps gender', async () => {
  const b = box({ actor: { id: 'u4', username: 'church1', role: 'church' } });
  b.r("SESSIONS=[{id:'s1'}];_rosterSave({session:{id:'s1',day:'2026-12-07'},clock:{},roster:[{camperId:'a1',firstName:'Ava',lastName:'Hartley',gender:'female',grade:9,checkedIn:false}]})");
  const saved = JSON.parse(b.store.ycp_roster_church1);
  assert.strictEqual(saved.roster[0].gender, 'female');
  assert.strictEqual(b.r("_rosterStatus({session:{},roster:[{id:'a1',name:'Ava',gender:'female',grade:9}]}).roster[0].gender"), 'female');
  b.r("FILTER.gender='female';_lastRoster=[{id:'a1',name:'Ava Hartley',gender:'female',present:false},{id:'b1',name:'Ben Okafor',gender:'male',present:false},{id:'x1',name:'Old Row',present:false}];_ciView={sessionId:'s1',label:'Sun AM',off:{savedAt:new Date().toISOString(),session:{id:'s1'}}};_ciPaint()");
  assert.deepStrictEqual(b.due(), ['a1', 'x1'], 'filtered offline; a row with no gender passes under Girls');
  assert.ok(/^No signal\. List saved \d{1,2}:\d\d [ap]m\.$/.test(b.status()), 'status: ' + b.status());
});

await T('13 IA-7: search focused at the tap keeps the keyboard, name selected; focus throwing costs no tap', async () => {
  const b = box(); await b.open();
  b.doc.activeElement = b.input; b.input.selected = false;
  b.tapRow('a1');
  assert.strictEqual(b.doc.activeElement, b.input); assert.ok(b.input.selected, 'text selected');
  const n = box({ focusThrows: true }); await n.open(); n.doc.activeElement = n.input;
  n.tapRow('a1'); await flush();
  assert.deepStrictEqual(n.srv.posts, ['a1:in']);
  const m = box(); await m.open(); m.doc.activeElement = null; m.input.selected = false;
  m.clock.t += 5000; m.tapRow('a1');
  assert.ok(!m.input.selected && m.doc.activeElement === null, 'a tap without the search focused opens no keyboard');
});

await T('14 source pins', async () => {
  const pc = extract('function _performCheck(').replace(/\/\/.*$/gm, '');
  assert.ok(!/async\s+function _performCheck/.test(SRC), '_performCheck is not async');
  assert.ok(!/await|fetch\(|api\(|\.then\(/.test(pc), '_performCheck has no await/fetch/api/then');
  assert.ok(pc.indexOf('_queueEntry(camperId,type);') < pc.indexOf('_ciFlip('), '_queueEntry before _ciFlip');
  const flip = extract('function _ciFlip('), paintSrc = between('function _ciPaint(){', '// "List saved 9:25 am"');
  for (const [n, s] of [['_ciFlip', flip], ['_ciPaint', paintSrc]]) assert.ok(!/await|fetch\(|api\(/.test(s), n + ' has no await/fetch/api');
  const writes = /CHECKIN_QUEUE\.(push|splice)|CHECKIN_QUEUE\.length\s*=[^=]|_qRemove\(|_persistQueue\(|_queueEntry\(|drainQueue\(|\b(_queueWaiting|_draining|_inFlight|_drainRetry|_queueGen)\s*=[^=]/;
  const readers = { _ciFlip: flip, _ciPaint: paintSrc, _ciNet: line('function _ciNet('), stHtml: line('function stHtml('), _updateSyncDots: extract('function _updateSyncDots('),
    undoToasts: between("let _ciUndoMsg='';", 'function _ciUndoTap('), _ciLoadExtra: extract('function _ciLoadExtra('), _ciOpenNos: extract('function _ciOpenNos(') };
  for (const [n, s] of Object.entries(readers)) assert.ok(!writes.test(s), n + ' writes nothing to the queue');
  const lockWrites = SRC.match(/_ciTapLockUntil\s*=[^=]/g) || [];
  assert.strictEqual(lockWrites.length, 2, 'declaration + one write'); assert.ok(/_ciTapLockUntil=Date\.now\(\)\+500;/.test(SRC));
  assert.ok(/min-height:44px/.test(between('function _ciPaint(){', '// "List saved 9:25 am"')), 'Check in button 44 px');
  assert.ok(/\.notebtn\{[^}]*min-height:44px/.test(SRC), 'note button 44 px');
});

await T('15 L3.6 Not on site fold: Sign in per person, hidden offline, the count opens it', async () => {
  const regs = [{ id: 'z1', firstName: 'Isla', lastName: 'Nakamura', kind: 'camper', status: 'registered', gender: 'female', grade: 8, churchName: 'Grace' },
    { id: 'z2', firstName: 'Old', lastName: 'Gone', kind: 'camper', status: 'cancelled', gender: 'male', grade: 8 },
    { id: 'z3', firstName: 'Lee', lastName: 'Leader', kind: 'leader', status: 'registered' },
    { id: 'a1', firstName: 'Ava', lastName: 'Hartley', kind: 'camper', status: 'registered', gender: 'female', grade: 9 }];
  const m = box({ regs, actor: { id: 'u2', username: 'church1', role: 'church' } });
  await m.open(); await flush();
  assert.strictEqual(m.srv.regReads, 1, 'one registrants read');
  const h = m.out.html;
  assert.ok(h.includes('id="ciNos"') && h.includes('Not on site · <span class="nm-cnt" data-total="1">1</span>'), 'fold lists one person (not cancelled, not a leader, not on the roster)');
  assert.ok(h.includes('Isla Nakamura') && !h.includes('Old Gone') && !h.includes('Lee Leader'));
  assert.ok(h.includes("signInConfirmList('z1','Isla Nakamura',false)"), 'Sign in opens the sign-in sheet');
  assert.ok(/<button type="button" class="ci-nos-lnk" onclick="_ciOpenNos\(\)">\d+ not on site ›<\/button>/.test(h), 'the count opens it');
  m.c.navigator.onLine = false; m.r('_ciNet()');
  assert.ok(!m.out.html.includes('id="ciNos"') && !m.out.html.includes('ci-nos-lnk'), 'offline: no fold, no link');
  assert.ok(/No match\. New arrivals can be signed in once you have signal\./.test(m.out.html), 'offline miss text');
});

await T('16 L3.6 an empty search names the filter that hides people', async () => {
  const m = box(); await m.open();
  assert.ok(!/is hiding/.test(m.out.html), 'no filter, nothing hidden: no filter sentence');
  m.r("FILTER.gender='female'"); await m.r('_rCheckin()'); await flush();
  assert.ok(/No names match your search\. Your filter \(Girls\) is hiding 2 people\./.test(m.out.html), m.out.html.match(/nm-none[^<]*/)[0]);
});

await T('17 L3.7 grouped by church: order fixed, a finished church stays, Call and Msg per leader, one church on a Home tap', async () => {
  const churches = { a1: 'Grace', b1: 'Riverbend', c1: 'Riverbend' };
  const churchRecs = [{ name: 'Grace', contacts: { male: { primary: { name: 'Kai', phone: '0422000222' } }, female: { primary: { name: 'Pat', phone: '0411000111' } } } },
    { name: 'Riverbend', contacts: { male: { primary: { name: 'Sam', phone: '' } } } }];
  const m = box({ churches, churchRecs }); await m.open(); await flush();
  const heads = () => [...m.out.html.matchAll(/<span class="ci-gn"><b>([^<]*)<\/b> · ([^<]*)</g)].map((x) => x[1] + '|' + x[2]);
  assert.deepStrictEqual(heads(), ['Riverbend|2 to go', 'Grace|1 to go'], 'most to go first');
  assert.ok(/to go across 2 churches/.test(m.out.html), 'count says how many churches');
  assert.ok(m.out.html.includes('CALL 0411000111') && !m.out.html.includes('0422000222'), 'Grace: the girls leader for a girl still due');
  assert.ok(m.out.html.includes('<span class="sub">Pat</span>'), 'the leader is named');
  assert.ok(m.out.html.includes('cp cp-none'), 'no number: "No number on file"');
  assert.strictEqual(m.srv.calls.filter((p) => p === '/accounts/churches').length, 1, 'one church-list read');
  assert.ok(!m.srv.calls.some((p) => p.startsWith('/search/contacts')), 'no per-church contact reads');
  m.tapRow('b1'); m.clock.t += 600; m.tapRow('c1'); m.clock.t += 600; await flush();
  assert.deepStrictEqual(heads(), ['Riverbend|all in ✓', 'Grace|1 to go'], 'a finished church stays in place');
  m.r("_ciFilter=()=>({...FILTER,church:'Grace'})"); m.r('_ciNet()');
  assert.deepStrictEqual(heads(), ['Grace|1 to go'], 'a Home tap on one church shows that group');
});

await T('18 L3.8 a first-day circle in a preview says taps are off and ticks nothing', async () => {
  const msgs = [], c = { PREVIEW_MODE: true, ACCOUNT_PREVIEW: false, toast: (m) => msgs.push(m), window: { _fdPending: new Set() }, fdDraw() { msgs.push('drew'); } };
  vm.createContext(c); vm.runInContext(extract('function fdToggle('), c);
  c.fdToggle('x1'); assert.deepStrictEqual(msgs, ['This is a preview. Nothing is saved.']); assert.strictEqual(c.window._fdPending.size, 0);
  c.PREVIEW_MODE = false; c.window._fdPending = new Set(); vm.runInContext('window=window', c); msgs.length = 0; c.fdToggle('x1');
  assert.deepStrictEqual(msgs, ['drew'], 'live: it ticks as before');
});

await T('19 R9 S1 a long list removes the tapped row at once (no fold past the lock)', async () => {
  const mk = (n) => { const b = box(); b.c.navigator.onLine = false;
    b.r(`SESSIONS=[{id:'s1'}];SEL_SESSION='s1';_lastRoster=Array.from({length:${n}},(_,i)=>({id:'p'+i,name:'P '+i,church:'Grace',srv:false,present:false}));_ciView={sessionId:'s1',label:'Sun AM'};_ciPaint()`);
    b.tapRow('p0'); return b; };
  const big = mk(201);
  assert.ok(!big.out.html.includes('ci-in') && big.due()[0] === 'p1', '201 rows: gone at once');
  assert.deepStrictEqual(big.q(), ['p0:in']);
  const small = mk(200);
  assert.strictEqual(small.due()[0], 'p0(ci-in)', '200 rows: folds as before');
});

await T('20 R9 S2 / R10 S1 extra reads: none when all are on site, a failed one waits 120 s', async () => {
  const a = box({ actor: { id: 'u2', username: 'church1', role: 'church' }, regs: [] }); await a.open(); await flush();
  assert.ok(!a.srv.calls.includes('/registrants'), 'nobody off site: no registrants read');
  const b = box({ regs: 'fail', nos: 2, churchRecs: 'fail' }); await b.open(); await flush();
  const n = (p) => b.srv.calls.filter((x) => x === p).length;
  assert.strictEqual(n('/registrants'), 1); assert.strictEqual(n('/accounts/churches'), 1);
  b.tapRow('a1'); b.clock.t += 600; await flush(); b.tapRow('b1'); b.clock.t += 600; await flush(); await b.r('_rCheckin()'); await flush();
  assert.strictEqual(n('/registrants'), 1, 'taps do not re-ask a failed read'); assert.strictEqual(n('/accounts/churches'), 1);
  assert.deepStrictEqual(b.srv.posts, ['a1:in', 'b1:in'], 'check-ins went');
  b.clock.t += 121000; await b.r('_rCheckin()'); await flush();
  assert.strictEqual(n('/registrants'), 2, 'asked again after 120 s'); assert.strictEqual(n('/accounts/churches'), 2);
});

await T('21 ZN-3 offline with a tried entry says No signal, never "the app had a problem"', async () => {
  const b = box(); await b.open();
  b.c.navigator.onLine = false; b.tapRow('a1'); await flush();
  b.r('CHECKIN_QUEUE[0].tries=1'); b.r('_ciNet()');
  assert.strictEqual(b.status(), 'No signal. 1 check-in waiting to send.');
});

await T('22 R9 N4 an older toast\'s Undo does not undo a later child', async () => {
  const b = box(); await b.open(); b.c.navigator.onLine = false;
  b.tapRow('a1'); const first = b.out.toasts.filter((t) => t.o.action).pop();
  b.clock.t += 600; b.tapRow('b1');
  first.o.action.fn();
  assert.deepStrictEqual(b.q(), ['a1:in', 'b1:in'], 'nothing undone');
  b.out.toasts.filter((t) => t.o.action).pop().o.action.fn();
  assert.deepStrictEqual(b.q(), ['a1:in'], 'its own toast undoes Ben');
});

console.log(results.join('\n'));
if (failures) { console.error(failures + ' failed'); process.exit(1); }
console.log('checkin-flip-harness: all ' + results.length + ' passed');
})().catch((e) => { console.error(e); process.exit(1); });
