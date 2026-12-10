/*
 * Status panel harness (handover round, lane L3). Runs the REAL functions from public/index.html
 * (function extraction by name, no browser).   node scripts/status-panel-harness.js
 */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const SRC = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
function extract(decl) {
  const i = SRC.indexOf(decl); if (i < 0) throw new Error('not found: ' + decl);
  if (decl === 'const IMPORT_LEAD_DAYS') return SRC.slice(i, SRC.indexOf('\n', i));
  let d = 0, st = false;
  for (let j = i; j < SRC.length; j++) { if (SRC[j] === '{') { d++; st = true; } else if (SRC[j] === '}') { d--; if (st && d === 0) return SRC.slice(i, j + 1); } }
  throw new Error('unbalanced: ' + decl);
}
const PENDING = [];
let pass = 0; const ok = (c, m) => { assert.ok(c, m); pass++; };

// ---- S11: _csStarted ----
{
  const ctx = { SETTINGS: {} }; vm.createContext(ctx);
  vm.runInContext(extract('function _csStarted'), ctx);
  const am = { id: 'D~am', day: 'D' }, pm = { id: 'D~pm', day: 'D' };
  const f = (s, today, now) => ctx._csStarted(s, today, now);
  ok(f(am, 'D', '10:20') === true && f(pm, 'D', '10:20') === false, 'today 10:20: AM kept, PM dropped');
  ok(f(am, 'E', '03:00') === true && f(pm, 'E', '03:00') === true, 'yesterday: both kept');
  ok(f(am, 'C', '23:00') === false && f(pm, 'C', '23:00') === false, 'tomorrow: none');
  ctx.SETTINGS = { checkinWindowPmStart: '13:00' };
  ok(f(pm, 'D', '12:30') === false && f(pm, 'D', '13:00') === true, 'custom PM start honoured');
  ctx.SETTINGS = { checkinWindowAmStart: '07:00' };
  ok(f(am, 'D', '06:30') === false, 'custom AM start honoured');
}
// ---- S14: switchMode confirm sheet ----
{
  let sheet = '';
  const ctx = { CAMP_MODE: 'pre-camp', SETTINGS: { startDate: '2999-01-01' }, _modeSwitchLocked: () => false, toast() {}, localDateISO: () => '2026-12-10', esc: x => x, dayFmt: x => x, modal: h => { sheet = h; } };
  vm.createContext(ctx); vm.runInContext(extract('function switchMode'), ctx);
  ctx.switchMode();
  ok(sheet.includes('deletes all first-aid and prayer records'), 'at-camp sheet names the deletion');
  ok(sheet.includes("You can't switch back until camp ends. It also deletes all first-aid and prayer records logged before camp."), 'exact copy');
  ctx.CAMP_MODE = 'at-camp'; ctx.switchMode();
  ok(!sheet.includes('deletes all first-aid and prayer records'), 'back sheet does not');
  ok(/class="btn"/.test(sheet) && !/btn red/.test(sheet), 'back sheet button stays purple');
  ctx.CAMP_MODE = 'pre-camp'; ctx.switchMode();
  ok(/class="btn red" onclick="_switchModeConfirmed/.test(sheet), 'at-camp sheet button is red (destructive)');
}
// ---- S15: churches not arrived ----
{
  const ctx = {}; vm.createContext(ctx); vm.runInContext(extract('function _churchesNotArrived'), ctx);
  const regs = [
    { churchName: 'Alpha', kind: 'student', status: 'registered' },
    { churchName: 'Beta', kind: 'student', status: 'registered' },
    { churchName: 'Gamma', kind: 'student', status: 'cancelled' },
    { churchName: 'Delta', kind: 'leader', status: 'registered' },
    { churchName: '', kind: 'student', status: 'registered' },
    { kind: 'student', status: 'registered' },
  ];
  ok(ctx._churchesNotArrived([{ church: 'Alpha' }], regs) === 1, '3 churches, 1 on roster, 1 only cancelled -> 1 (Beta); leaders and unallocated ignored');
  ok(ctx._churchesNotArrived([], regs) === 2, 'empty roster counts Alpha + Beta');
  const digest = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
  const card = extract('function _digestCardHtml');
  ok(card.includes('id="digestNotArrived"') && card.includes("gotoTab('checkin')") && !card.includes('display:none'), 'card has one node for the segment and taps Check-in');
  ok(/id="digestNotArrived" hidden/.test(card), 'segment starts hidden: no empty flex gap when the count is null or 0');
  // _renderDirectorDigest with stubs
  const run = async ({ day, session, status, regsRes, days = ['D1', 'D2'] }) => {
    const els = {}; const el = id => els[id] || (els[id] = { textContent: '', hidden: true });
    let regsCalls = 0;
    const c = {
      ACTOR: { role: 'admin' }, CAMP_MODE: 'at-camp', SETTINGS: { checkInDays: days }, _realCampDayNumber: () => day, localDateISO: () => 'D', _faIsAmend: () => false, _scoped: p => p,
      document: { getElementById: el },
      api: async p => {
        if (p === '/checkin/sessions/current') return session;
        if (p.startsWith('/checkin/sessions/') && p.endsWith('/status')) { if (status instanceof Error) throw status; return status; }
        if (p === '/registrants') { regsCalls++; if (regsRes instanceof Error) throw regsRes; return regsRes; }
        return [];
      },
      _churchesNotArrived: ctx._churchesNotArrived,
    };
    vm.createContext(c); vm.runInContext(extract('async function _day1NotArrived'), c); vm.runInContext(extract('async function _renderDirectorDigest'), c);
    await c._renderDirectorDigest();
    return { text: el('digestNotArrived').textContent, shown: !el('digestNotArrived').hidden, regsCalls };
  };
  const st = { checkedInCount: 1, totalCount: 2, roster: [{ church: 'Alpha', checkedIn: true }, { church: 'Alpha', checkedIn: false }] };
  PENDING.push((async () => {
    let r = await run({ day: 1, session: { id: 'X~pm' }, status: st, regsRes: regs });
    ok(r.text === '1 church not arrived yet' && r.shown, 'day 1: segment filled and shown');
    r = await run({ day: 1, session: { id: 'X~pm' }, status: st, regsRes: [{ churchName: 'B' }, { churchName: 'C' }] });
    ok(r.text === '2 churches not arrived yet', 'plural');
    r = await run({ day: 2, session: { id: 'X~pm' }, status: st, regsRes: regs });
    ok(r.text === '' && !r.shown && r.regsCalls === 0, 'day 2: not filled, no extra read');
    r = await run({ day: 1, session: { id: 'X~pm' }, status: st, regsRes: new Error('x') });
    ok(r.text === '' && !r.shown, 'failed /registrants: empty, no throw');
    r = await run({ day: 1, session: null, status: st, regsRes: regs });
    ok(r.text === '' && !r.shown && r.regsCalls === 0, 'day 1 with no current session: hidden (Review Focus 7)');
    r = await run({ day: 1, session: { id: 'X~pm' }, status: new Error('x'), regsRes: regs });
    ok(r.text === '' && !r.shown, 'day 1 with failed /status: hidden');
    r = await run({ day: 1, session: { id: 'X~pm' }, status: { checkedInCount: 0, totalCount: 0, roster: [] }, regsRes: regs });
    ok(r.text === '' && !r.shown, 'day 1 with empty roster: hidden');
    r = await run({ day: 1, session: { id: 'X~pm' }, status: st, regsRes: regs, days: [] });
    ok(r.text === '' && !r.shown && r.regsCalls === 0, 'day 1 with no check-in days: hidden, no extra read');
  })());
}


// ---- S16: _statusRows / _statusPill ----
const _lDate = (at) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Australia/Brisbane', year: 'numeric', month: '2-digit', day: '2-digit' }).format(at ? new Date(at) : new Date());
const _dtFmt = (iso) => 'DT(' + iso + ')';
const _esc = (x) => String(x == null ? '' : x).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
function panelCtx(extra) {
  const c = Object.assign({ localDateISO: _lDate, dtFmt: _dtFmt, esc: _esc, console }, extra || {});
  vm.createContext(c);
  ['const IMPORT_LEAD_DAYS', 'function _statusRows', 'function _statusPill', 'function _statusPanelHtml'].forEach(n => vm.runInContext(extract(n), c));
  return c;
}
{
  const c = panelCtx();
  const base = { role: 'admin', mode: 'pre-camp', today: '2027-01-10', now: '10:00', s: { startDate: '2027-01-20', endDate: '2027-01-23', formImportedAt: '2027-01-10T00:30:00Z', churchLoginLocked: false, defaultsSavedAt: '2027-01-09T00:00:00Z' }, ready: 'ok', unalloc: 0, review: 0, alerts: { on: 3, total: 3 }, failed15: 0, notArrived: null, usersNewest: '2027-01-01T00:00:00Z' };
  const rows = (o) => c._statusRows(Object.assign({}, base, o));
  const row = (o, id) => rows(o).find(r => r.id === id);
  ok(vm.runInContext('IMPORT_LEAD_DAYS', c) === 90, 'IMPORT_LEAD_DAYS is 90');
  // imports
  let r = row({}, 'imp');
  ok(r.state === 'ok' && r.value.startsWith('Form: DT(') && r.means === "Today's import arrived. Nothing to do.", 'imports ok in window (stamp 10:30 Brisbane today)');
  r = row({ s: Object.assign({}, base.s, { formImportedAt: '2027-01-08T00:30:00Z' }) }, 'imp');
  ok(r.state === 'warn' && r.value.startsWith('Late \u00b7 Form: DT(') && r.means === "Today's import has not arrived: the Form stamp is older than today 09:30." && r.todo.startsWith('Do the 3-file hand import: Admin > Data Import, upload the Form, Ticket List and Invoice exports from Elvanto (Form first).'), 'imports late');
  r = row({ s: Object.assign({}, base.s, { formImportedAt: null }) }, 'imp');
  ok(r.state === 'warn' && r.value === 'Late \u00b7 Form: never imported', 'imports never');
  r = row({ today: '2026-09-01', s: Object.assign({}, base.s, { formImportedAt: null }) }, 'imp');
  ok(r.state === 'ok' && r.means === 'The daily import runs from 90 days before camp to the last camp day.', 'imports outside window (before lead)');
  r = row({ today: '2027-02-01', s: Object.assign({}, base.s, { formImportedAt: null }) }, 'imp');
  ok(r.state === 'ok', 'imports outside window (after end)');
  r = row({ now: '09:29', s: Object.assign({}, base.s, { formImportedAt: '2027-01-08T00:30:00Z' }) }, 'imp');
  ok(r.state === 'ok', 'imports before 09:30 is not late');
  r = row({ now: '09:30', s: Object.assign({}, base.s, { formImportedAt: '2027-01-08T00:30:00Z' }) }, 'imp');
  ok(r.state === 'warn', 'imports exactly 09:30 is late');
  // 2027-01-09T23:30Z = 2027-01-10 09:30 Brisbane: previous UTC day, today in Brisbane
  r = row({ s: Object.assign({}, base.s, { formImportedAt: '2027-01-09T23:30:00Z' }) }, 'imp');
  ok(r.state === 'ok', 'a Form stamp late on the previous UTC day that is today in Brisbane counts as arrived');
  // app
  r = row({}, 'app'); ok(r.state === 'ok' && r.value === 'Database OK', 'app ok');
  r = row({ ready: 'down' }, 'app'); ok(r.state === 'bad' && r.value === 'Database not answering' && r.todo.startsWith('Tell leaders to keep tapping'), 'app down');
  r = row({ ready: 'n/a' }, 'app'); ok(r.state === 'ok' && r.value === 'Demo (no database)', 'app n/a');
  r = row({ ready: 'unknown' }, 'app');
  ok(r.state === 'warn' && r.value === "Can't reach the app" && r.means.startsWith('This phone could not reach the app.') && r.todo.startsWith("Check the phone's signal"), 'app unknown');
  ok(!JSON.stringify(rows({ ready: 'unknown' })).includes('Database not answering'), 'unknown never says Database not answering');
  ok(c._statusPill(rows({ ready: 'unknown' })) === 'Check', 'unknown -> pill Check');
  // alerts
  r = row({}, 'alr'); ok(r.state === 'ok' && r.value === '3 of 3 church logins', 'alerts all on');
  r = row({ mode: 'at-camp', alerts: { on: 2, total: 3 } }, 'alr'); ok(r.state === 'warn' && r.value === '2 of 3 church logins', 'alerts one off at-camp warn');
  r = row({ alerts: { on: 2, total: 3 } }, 'alr'); ok(r.state === 'ok', 'alerts one off pre-camp ok');
  // unallocated
  r = row({}, 'una'); ok(r.state === 'ok' && r.value === '0', 'unallocated 0');
  r = row({ unalloc: 4 }, 'una'); ok(r.state === 'warn' && r.value === '4 people' && r.means === '4 imported people have no church, so no church can check them in.' && r.todo === 'Admin > Data Import > Unallocated people: pick a church for each.', 'unallocated pre-camp warn');
  r = row({ unalloc: 4, mode: 'at-camp' }, 'una'); ok(r.state === 'bad', 'unallocated at-camp bad');
  // needs review
  r = row({ review: 5 }, 'rev'); ok(r.state === 'warn' && r.value === '5 people', 'review pre-camp warn');
  ok(!row({ mode: 'at-camp', review: 5 }, 'rev'), 'review not shown at camp');
  // failed sign-ins
  r = row({ failed15: 2 }, 'sig'); ok(r.state === 'warn' && r.value === '2 logins in the last 15 min', 'failed sign-ins warn');
  r = row({}, 'sig'); ok(r.state === 'ok' && r.value === '0', 'failed sign-ins 0');
  // churches not arrived
  r = row({ mode: 'at-camp', notArrived: 2 }, 'chu'); ok(r.state === 'warn' && r.value === '2', 'churches not arrived warn');
  ok(!row({ mode: 'at-camp', notArrived: null }, 'chu') && !row({ notArrived: 2 }, 'chu'), 'churches row only at camp with a count');
  // setup
  r = row({ s: Object.assign({}, base.s, { endDate: '2027-01-05' }) }, 'set'); ok(r.state === 'warn' && r.value === "Dates are last year's" && r.todo === "Admin > Camp settings: set next camp's dates.", 'setup (a)');
  r = row({ s: Object.assign({}, base.s, { churchLoginLocked: true }) }, 'set'); ok(r.value === 'Church logins locked' && r.todo === 'Admin > Camp settings: turn off Lock church logins.', 'setup (b)');
  r = row({ s: Object.assign({}, base.s, { defaultsSavedAt: '2026-12-01T00:00:00Z' }) }, 'set'); ok(r.state === 'warn' && r.value === 'Save defaults' && r.todo === 'Admin > Data Export/Reset > Save defaults.', 'setup (c) older');
  r = row({ s: Object.assign({}, base.s, { defaultsSavedAt: null }) }, 'set'); ok(r.value === 'Save defaults', 'setup (c) null');
  r = row({ s: Object.assign({}, base.s, { endDate: '2027-01-05', churchLoginLocked: true }) }, 'set'); ok(r.value === "Dates are last year's", 'setup first match wins');
  r = row({}, 'set'); ok(r.state === 'ok' && r.value === 'Dates, logins and defaults OK', 'setup ok');
  r = row({ mode: 'at-camp', s: Object.assign({}, base.s, { endDate: '2027-01-05', churchLoginLocked: true }) }, 'set'); ok(r.state === 'ok', 'setup rules are pre-camp only');
  // nulls omit rows
  const bare = c._statusRows({ role: 'admin', mode: 'pre-camp', today: base.today, now: base.now, s: null, ready: 'unknown', unalloc: null, review: null, alerts: null, failed15: null, notArrived: null, usersNewest: null });
  ok(bare.length === 1 && bare[0].id === 'app', 'null inputs leave rows out; s null leaves only App');
  ok(!row({ unalloc: null }, 'una') && !row({ review: null }, 'rev') && !row({ alerts: null }, 'alr') && !row({ failed15: null }, 'sig'), 'each null omits its row');
  // director
  const dir = rows({ role: 'director', unalloc: 3, s: Object.assign({}, base.s, { formImportedAt: null }) });
  const dirSet = rows({ role: 'director', s: Object.assign({}, base.s, { endDate: '2027-01-05' }) });
  ok(!dir.find(x => x.id === 'alr') && !dir.find(x => x.id === 'sig'), 'director: no Alerts/Failed rows');
  ok(dir.find(x => x.id === 'imp').todo === 'Ask an admin to do the 3-file hand import.', 'director imports todo: ' + dir.find(x => x.id === 'imp').todo);
  ok(dir.find(x => x.id === 'una').todo === 'Ask an admin to pick a church for each.', 'director unallocated todo');
  ok(dirSet.find(x => x.id === 'set').todo === "Ask an admin to set next camp's dates.", 'director setup todo');
  ok(!rows({ role: 'director', defaultsSavedAt: null, s: Object.assign({}, base.s, { defaultsSavedAt: null }) }).find(x => x.id === 'set' && x.value === 'Save defaults'), 'director never gets setup (c)');
  // pill
  ok(c._statusPill(rows({})) === 'All good', 'pill all good');
  ok(c._statusPill(rows({ review: 2 })) === 'Check', 'pill check');
  ok(c._statusPill(rows({ ready: 'down', review: 2 })) === 'Act now', 'pill worst wins');
}

// ---- S16: _statusPanelHtml ----
{
  const c = panelCtx();
  const rs = [{ id: 'app', name: 'App healthy', state: 'ok', value: 'Database OK', means: 'M1', todo: '' }, { id: 'una', name: 'Unallocated', state: 'warn', value: '2 people', means: 'M2', todo: 'T2' }];
  const h = c._statusPanelHtml(rs);
  ok(h.includes('Camp status') && h.includes('Check'), 'panel header and pill');
  ok((h.match(/<details/g) || []).length === 2 && (h.match(/<details open/g) || []).length === 1, 'one row each; only the not ok row starts open');
  ok(h.includes('What it means') && h.includes('What to do') && h.includes('T2'), 'means and todo shown');
  ok(c._statusPanelHtml([]) === '', 'no rows, no panel');
}

// ---- S16: _loadStatusPanel ----
// Response-like stub in the real /ready shapes (express-adapter.ts): 200 {status:'ready',db:'ok'|'n/a'}, 503 {status:'degraded',db:'error'}.
const resp = (status, body) => ({ status, ok: status >= 200 && status < 300, json: async () => body });
function loaderCtx(o) {
  const el = { innerHTML: '' };
  const c = Object.assign({
    localDateISO: _lDate, dtFmt: _dtFmt, esc: _esc, brisbaneNowTime: () => '10:00', _scoped: p => p, _realCampDayNumber: () => 2,
    PREVIEW_MODE: false, ACCOUNT_PREVIEW: false, ACTOR: { role: 'admin' }, CAMP_MODE: 'pre-camp', SETTINGS: { checkInDays: ['D1', 'D2'] },
    document: { getElementById: id => (id === 'statusPanel' ? el : null) }, console,
    AbortController, setTimeout, clearTimeout,
    fetch: async () => resp(200, { status: 'ready', db: 'ok' }),
  }, o);
  vm.createContext(c);
  ['const IMPORT_LEAD_DAYS', 'function _statusRows', 'function _statusPill', 'function _statusPanelHtml', 'function _pushReached', 'function _readyState', 'function _churchesNotArrived', 'async function _day1NotArrived', 'async function _readyProbe', 'async function _loadStatusPanel'].forEach(n => vm.runInContext(extract(n), c));
  c.__el = el;
  return c;
}
const SETTINGS_OK = { startDate: '2999-01-20', endDate: '2999-01-23', formImportedAt: null, churchLoginLocked: false, defaultsSavedAt: '2999-01-01T00:00:00Z' };
const fail = (status) => { const e = new Error('x'); if (status) e.status = status; return e; };
PENDING.push((async () => {
  // preview / other role / no slot
  let c = loaderCtx({ PREVIEW_MODE: true, api: async () => { throw new Error('no reads in a preview'); } });
  await c._loadStatusPanel(); ok(c.__el.innerHTML === '', 'renders nothing in a preview');
  c = loaderCtx({ ACCOUNT_PREVIEW: true, api: async () => { throw new Error('no reads'); } });
  await c._loadStatusPanel(); ok(c.__el.innerHTML === '', 'renders nothing in an account preview');
  c = loaderCtx({ ACTOR: { role: 'church' }, api: async () => { throw new Error('no reads'); } });
  await c._loadStatusPanel(); ok(c.__el.innerHTML === '', 'renders nothing for another role');
  // everything rejects with no status (offline)
  c = loaderCtx({ fetch: async () => { throw new TypeError('Failed to fetch'); }, api: async () => { throw fail(); } });
  await c._loadStatusPanel();
  ok(c.__el.innerHTML.includes("Can't reach the app") && !c.__el.innerHTML.includes('Database not answering') && (c.__el.innerHTML.match(/<details/g) || []).length === 1, 'offline: App row alone, Can\'t reach the app');
  // /settings alone failing
  const good = { '/import/unallocated': [], '/registrants?includeCancelled=1': [], '/accounts/users': [], '/push/devices': { byUser: {} }, '/settings': SETTINGS_OK };
  const apiOf = (over) => async (p) => { const v = Object.prototype.hasOwnProperty.call(over, p) ? over[p] : good[p]; if (v instanceof Error) throw v; return v; };
  c = loaderCtx({ api: apiOf({ '/settings': fail() }) }); // fetch stub: 200 ok
  await c._loadStatusPanel(); ok((c.__el.innerHTML.match(/<details/g) || []).length === 1 && c.__el.innerHTML.includes('Database OK'), '/settings failing: App row only');
  // 503 -> down
  c = loaderCtx({ fetch: async () => resp(503, { status: 'degraded', db: 'error' }), api: apiOf({}) });
  await c._loadStatusPanel(); ok(c.__el.innerHTML.includes('Database not answering') && c.__el.innerHTML.includes('Act now'), '/ready 503 {degraded,error} -> down');
  c = loaderCtx({ fetch: async () => resp(200, { status: 'degraded', db: 'error' }), api: apiOf({}) });
  await c._loadStatusPanel(); ok(c.__el.innerHTML.includes('Database not answering'), '/ready body db:error -> down');
  c = loaderCtx({ fetch: async () => resp(404, null), api: apiOf({}) });
  await c._loadStatusPanel(); ok(c.__el.innerHTML.includes("Can't reach the app"), '/ready 404 (non-5xx failure) -> unknown');
  // db n/a
  c = loaderCtx({ fetch: async () => resp(200, { status: 'ready', db: 'n/a' }), api: apiOf({}) });
  await c._loadStatusPanel(); ok(c.__el.innerHTML.includes('Demo (no database)'), '/ready db n/a');
  // alerts join
  const users = [{ id: 'u1', role: 'church', loginHistory: [], failedLoginHistory: [] }, { id: 'u2', role: 'church', loginHistory: [], failedLoginHistory: [] }, { id: 'u3', role: 'director', loginHistory: [], failedLoginHistory: [] }];
  c = loaderCtx({ CAMP_MODE: 'at-camp', api: apiOf({ '/accounts/users': users, '/push/devices': { byUser: { u1: [{ lastSuccessAt: '2999-01-01T00:00:00Z' }], u2: [{}] } } }) });
  await c._loadStatusPanel(); ok(c.__el.innerHTML.includes('1 of 2 church logins'), 'alerts join: 1 of 2 church logins');
  // failed sign-ins inside / outside 15 min
  const recent = new Date(Date.now() - 5 * 60000).toISOString(), old = new Date(Date.now() - 60 * 60000).toISOString();
  const us2 = [{ id: 'u1', role: 'church', failedLoginHistory: [recent] }, { id: 'u2', role: 'church', failedLoginHistory: [old] }, { id: 'u3', role: 'church', failedLoginHistory: [recent, old] }];
  c = loaderCtx({ api: apiOf({ '/accounts/users': us2 }) });
  await c._loadStatusPanel(); ok(c.__el.innerHTML.includes('2 logins in the last 15 min'), 'failed sign-ins: 2 logins inside 15 min, the old one outside');
  // needs review count excludes cancelled
  c = loaderCtx({ api: apiOf({ '/registrants?includeCancelled=1': [{ needsReview: true, status: 'registered' }, { needsReview: true, status: 'cancelled' }, { needsReview: false, status: 'registered' }] }) });
  await c._loadStatusPanel(); ok(c.__el.innerHTML.includes('1 people'), 'needs review excludes cancelled');
  // director whose /import/unallocated rejects: no Unallocated row; director makes no /accounts/users read
  const seen = [];
  c = loaderCtx({ ACTOR: { role: 'director' }, api: async (p) => { seen.push(p); return apiOf({ '/import/unallocated': fail(403) })(p); } });
  await c._loadStatusPanel(); ok(!c.__el.innerHTML.includes('Unallocated') && c.__el.innerHTML.includes('Camp status'), 'director with failed unallocated read: no Unallocated row');
  ok(!seen.includes('/accounts/users') && !seen.includes('/push/devices'), 'director reads no admin-only endpoints');
  // at camp: no registrants read for needs-review; day 1 not-arrived needs roster
  const seen2 = [];
  c = loaderCtx({ CAMP_MODE: 'at-camp', _realCampDayNumber: () => 2, api: async (p) => { seen2.push(p); return apiOf({})(p); } });
  await c._loadStatusPanel(); ok(!seen2.some(p => p.startsWith('/registrants')) && !c.__el.innerHTML.includes('Needs review'), 'at camp day 2: no registrants read, no review row');
  const regs = [{ churchName: 'Alpha', kind: 'student', status: 'registered' }, { churchName: 'Beta', kind: 'student', status: 'registered' }];
  const st = { roster: [{ church: 'Alpha', checkedIn: true }] };
  c = loaderCtx({ CAMP_MODE: 'at-camp', _realCampDayNumber: () => 1, api: apiOf({ '/checkin/sessions/current': { id: 'X~pm' }, '/checkin/sessions/X~pm/status': st, '/registrants': regs }) });
  await c._loadStatusPanel(); ok(c.__el.innerHTML.includes('Churches not arrived') && c.__el.innerHTML.includes('>1<'), 'day 1: churches not arrived row');
  c = loaderCtx({ CAMP_MODE: 'at-camp', _realCampDayNumber: () => 1, SETTINGS: { checkInDays: [] }, api: apiOf({ '/checkin/sessions/current': { id: 'X~pm' }, '/checkin/sessions/X~pm/status': st, '/registrants': regs }) });
  await c._loadStatusPanel(); ok(!c.__el.innerHTML.includes('Churches not arrived'), 'day 1 with no check-in days: row hidden');
  c = loaderCtx({ CAMP_MODE: 'at-camp', _realCampDayNumber: () => 1, api: apiOf({ '/checkin/sessions/current': null, '/registrants': regs }) });
  await c._loadStatusPanel(); ok(!c.__el.innerHTML.includes('Churches not arrived'), 'day 1 with no open session: row hidden');
  c = loaderCtx({ CAMP_MODE: 'at-camp', _realCampDayNumber: () => 1, api: apiOf({ '/checkin/sessions/current': { id: 'X~pm' }, '/checkin/sessions/X~pm/status': fail(500), '/registrants': regs }) });
  await c._loadStatusPanel(); ok(!c.__el.innerHTML.includes('Churches not arrived'), 'day 1 with failed /status: row hidden');
  // sw.js API_RE
  const sw = fs.readFileSync(path.join(__dirname, '..', 'public', 'sw.js'), 'utf8');
  const re = vm.runInNewContext(sw.match(/const API_RE = (\/.*\/);/)[1]);
  ok(re.test('/ready') && re.test('/ready?x=1') && re.test('/settings'), 'API_RE matches /ready');
})());
// ---- S17 camp part: adminSettings copy ----
{
  const i = SRC.indexOf('RENDER.adminSettings=async function'), j = SRC.indexOf('\nasync function setPhaseOverride', i);
  const as = SRC.slice(i, j);
  ok(as.includes('The daily importer reads these dates too. It runs each morning from ${IMPORT_LEAD_DAYS} days before the start date to the last day.'), 'import-dates hint interpolates IMPORT_LEAD_DAYS');
  ok(as.includes('<label>End date</label>') && as.indexOf('The daily importer reads') > as.indexOf('<label>End date</label>'), 'hint sits after the End date row');
  ok(as.includes('up to 48 hours') && !as.includes('up to 24 hours'), 'lock help says 48 hours');
}

Promise.all(PENDING).then(() => console.log('status-panel-harness: ' + pass + ' checks passed')).catch(e => { console.error(e); process.exit(1); });
