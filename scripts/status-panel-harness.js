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
console.log('status-panel-harness: ' + pass + ' checks passed');
