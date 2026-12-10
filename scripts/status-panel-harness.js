/*
 * Status panel harness (handover round, lane L3). Runs the REAL functions from public/index.html
 * (function extraction by name, no browser).   node scripts/status-panel-harness.js
 */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const SRC = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
function extract(decl) {
  const i = SRC.indexOf(decl); if (i < 0) throw new Error('not found: ' + decl);
  let d = 0, st = false;
  for (let j = i; j < SRC.length; j++) { if (SRC[j] === '{') { d++; st = true; } else if (SRC[j] === '}') { d--; if (st && d === 0) return SRC.slice(i, j + 1); } }
  throw new Error('unbalanced: ' + decl);
}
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
  ok(card.includes('id="digestNotArrived"') && card.includes("gotoTab('checkin')"), 'card has the segment and taps Check-in');
  // _renderDirectorDigest with stubs
  const run = async ({ day, session, status, regsRes }) => {
    const els = {}; const el = id => els[id] || (els[id] = { textContent: '', parentNode: { style: { display: 'none' } } });
    let regsCalls = 0;
    const c = {
      ACTOR: { role: 'admin' }, CAMP_MODE: 'at-camp', _realCampDayNumber: () => day, localDateISO: () => 'D', _faIsAmend: () => false, _scoped: p => p,
      document: { getElementById: el },
      api: async p => {
        if (p === '/checkin/sessions/current') return session;
        if (p.startsWith('/checkin/sessions/') && p.endsWith('/status')) { if (status instanceof Error) throw status; return status; }
        if (p === '/registrants') { regsCalls++; if (regsRes instanceof Error) throw regsRes; return regsRes; }
        return [];
      },
      _churchesNotArrived: ctx._churchesNotArrived,
    };
    vm.createContext(c); vm.runInContext(extract('async function _renderDirectorDigest'), c);
    await c._renderDirectorDigest();
    return { text: el('digestNotArrived').textContent, shown: el('digestNotArrived').parentNode.style.display === '', regsCalls };
  };
  const st = { checkedInCount: 1, totalCount: 2, roster: [{ church: 'Alpha', checkedIn: true }, { church: 'Alpha', checkedIn: false }] };
  (async () => {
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
    console.log('status-panel-harness (async): ok');
  })().catch(e => { console.error(e); process.exit(1); });
}
console.log('status-panel-harness: ' + pass + ' checks passed');
