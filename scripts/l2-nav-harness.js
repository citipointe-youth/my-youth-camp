/*
 * L2 nav harness (camp round, lane L2). Runs the REAL NAV table / navModel from public/index.html.
 *   node scripts/l2-nav-harness.js
 * Checks the role-by-screen output against design-L2.md section 4: no role loses a screen it had at
 * 5118d1b, and the only gains are Notices for first aid / prayer (L7.4) and Help for everyone (IA-3).
 */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const SRC = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
function extract(decl) {
  const i = SRC.indexOf(decl); if (i < 0) throw new Error('not found: ' + decl);
  let d = 0, st = false;
  for (let j = i; j < SRC.length; j++) { if (SRC[j] === '{') { d++; st = true; } else if (SRC[j] === '}') { d--; if (st && d === 0) return SRC.slice(i, j + 1); } }
  throw new Error('unbalanced: ' + decl);
}
let phase = 'checkin';
const ctx = { campPhase: () => phase, String };
vm.createContext(ctx);
['const NAV_ITEM={', 'const _CARE=', 'const NAV={', 'function navModel'].forEach(n => vm.runInContext(extract(n), ctx));
let pass = 0; const ok = (c, m) => { assert.ok(c, m); pass++; };
const ids = a => a.map(x => x.id).join(' ');
const nm = (r, m) => ctx.navModel(r, m);

// 1. the table, exactly as design-L2.md section 1 (tabs in order)
const T = {
  'church pre-camp': 'home people notifs', 'church at-camp': 'home checkin students notifs',
  'zoneLeader pre-camp': 'home people notifs', 'zoneLeader at-camp': 'home checkin students notifs',
  'director pre-camp': 'home people data notifs', 'director at-camp': 'home checkin students notifs',
  'admin pre-camp': 'home people data notifs admin', 'admin at-camp': 'home students notifs admin',
  'firstAid pre-camp': 'search allstudents records schedule notifs', 'firstAid at-camp': 'search allstudents records schedule notifs',
  'prayer pre-camp': 'search allstudents records schedule notifs', 'prayer at-camp': 'search allstudents records schedule notifs',
};
for (const k in T) { const [r, m] = k.split(' '); ok(ids(nm(r, m).tabs) === T[k], 'tabs ' + k + ': ' + ids(nm(r, m).tabs)); }
ok(ids(nm('church', 'at-camp').more) === '' && ids(nm('church', 'pre-camp').more) === '' && ids(nm('zoneLeader', 'pre-camp').more) === '', 'church and pre-camp zone leader: no More');
ok(ids(nm('zoneLeader', 'at-camp').more) === 'incidents notes', 'zone more');
ok(ids(nm('director', 'at-camp').more) === 'incidents notes data budget accom', 'director at-camp more');
ok(ids(nm('admin', 'at-camp').more) === 'checkin incidents notes data budget accom', 'admin at-camp more (check-in first, IA-6)');
ok(ids(nm('admin', 'pre-camp').more) === 'budget accom' && ids(nm('director', 'pre-camp').more) === 'budget accom', 'oversight pre-camp more');
ok(ids(nm('admin', 'pre-camp').side) === 'home people data import notifs budget accom admin', 'admin pre-camp sidebar keeps Data Import');
ok(ids(nm('admin', 'at-camp').side) === 'home checkin students notifs accom budget admin', 'admin at-camp sidebar D2 order');
ok(nm('director', 'pre-camp').more.every(x => x.id !== 'budget' || x.icon === 'dollar'), 'dollar icon');
ok(nm('admin', 'at-camp').tabs.every(t => t.id !== 'help'), 'Help is not a tab');
phase = 'signin';
ok(nm('church', 'at-camp').tabs[1].label === 'Sign-in' && nm('admin', 'at-camp').more[0].label === 'Sign-in' && nm('admin', 'at-camp').side[1].label === 'Sign-in', 'Sign-in label in all three lists');
phase = 'checkin';
ok(nm('church', 'at-camp').tabs[1].label === 'Check-in' && nm('church', 'at-camp').tabs[1].id === 'checkin', 'Check-in label, id stays');

// 2. nothing lost, only the ruled gains
const OLD = { // 5118d1b nav-level screens (tabs, sidebar, Home tiles and cards), help included where it was a tab
  'church pre-camp': 'home people help notifs', 'zoneLeader pre-camp': 'home people help notifs',
  'director pre-camp': 'home people data help notifs budget accom import', 'admin pre-camp': 'home people data import admin notifs budget accom',
  'church at-camp': 'home checkin students notifs', 'zoneLeader at-camp': 'home checkin students notifs notes incidents',
  'director at-camp': 'home checkin students notifs notes budget accom data incidents import', 'admin at-camp': 'home checkin students notifs accom budget admin data notes incidents import',
  'firstAid pre-camp': 'search allstudents records schedule', 'firstAid at-camp': 'search allstudents records schedule',
  'prayer pre-camp': 'search allstudents records schedule', 'prayer at-camp': 'search allstudents records schedule',
};
for (const k in OLD) {
  const [r, m] = k.split(' '); const n = nm(r, m);
  const now = new Set([...n.tabs, ...n.more, ...n.side].map(x => x.id)); now.add('help');
  if (['director', 'admin'].includes(r) && now.has('data')) now.add('import'); // Data -> Data Import button
  const old = new Set(OLD[k].split(' '));
  old.forEach(s => ok(now.has(s), k + ' lost ' + s));
  const gained = [...now].filter(s => !old.has(s)).sort().join(' ');
  const care = ['firstAid', 'prayer'].includes(r);
  const allowed = [care ? 'notifs' : '', !old.has('help') ? 'help' : ''].filter(Boolean).sort().join(' ');
  ok(gained === allowed, k + ' gained [' + gained + '] allowed [' + allowed + ']');
}
// 3. every id in the table has an item
for (const r in vm.runInContext('NAV', ctx)) for (const m of ['pre-camp', 'at-camp']) { const n = nm(r, m); [...n.tabs, ...n.more, ...n.side].forEach(x => ok(x.icon && x.label, 'item ' + x.id)); }
console.log('l2-nav-harness: ' + pass + ' checks passed');
