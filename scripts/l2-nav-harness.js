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
  'firstAid pre-camp': 'search records schedule notifs', 'firstAid at-camp': 'search records schedule notifs',
  'prayer pre-camp': 'search records schedule notifs', 'prayer at-camp': 'search records schedule notifs',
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
// "Before" is read from the 5118d1b code (navModel + navSidebar, run in a vm), not typed. Only the Home
// tiles and cards (not nav code) stay as a short typed list.
const OLDSRC = require('child_process').execSync('git show 5118d1b:public/index.html', { cwd: path.join(__dirname, '..'), maxBuffer: 1 << 28 }).toString('utf8');
const oldCtx = { campPhase: () => 'checkin', String }; vm.createContext(oldCtx);
const exOld = decl => { const i = OLDSRC.indexOf(decl); let d = 0, st = false; for (let j = i; j < OLDSRC.length; j++) { if (OLDSRC[j] === '{') { d++; st = true; } else if (OLDSRC[j] === '}') { d--; if (st && d === 0) return OLDSRC.slice(i, j + 1); } } throw new Error('old: ' + decl); };
['function navModel', 'function navSidebar'].forEach(n => vm.runInContext(exOld(n), oldCtx));
const HOME_OLD = { // Home tiles and cards at 5118d1b that are not nav items
  'zoneLeader at-camp': 'notes incidents', 'director pre-camp': 'import',
  'director at-camp': 'data incidents import', 'admin at-camp': 'data notes incidents import',
};
for (const m of ['pre-camp', 'at-camp']) for (const r of ['church', 'zoneLeader', 'director', 'admin', 'firstAid', 'prayer']) {
  const k = r + ' ' + m, n = nm(r, m), o = oldCtx.navModel(r, m);
  const now = new Set([...n.tabs, ...n.more, ...n.side].map(x => x.id)); now.add('help');
  if (['director', 'admin'].includes(r) && now.has('data')) now.add('import'); // Data -> Data Import button (checked in section 2b)
  const old = new Set([...o.tabs, ...o.extras, ...oldCtx.navSidebar(r, m)].map(x => x.id).concat((HOME_OLD[k] || '').split(' ')).filter(Boolean)); old.delete('allstudents'); // L4: All Students folded into the one Students list (search)
  old.forEach(s => ok(now.has(s), k + ' lost ' + s));
  const gained = [...now].filter(s => !old.has(s)).sort().join(' ');
  const care = ['firstAid', 'prayer'].includes(r);
  const allowed = [care ? 'notifs' : '', !old.has('help') ? 'help' : ''].filter(Boolean).sort().join(' ');
  ok(gained === allowed, k + ' gained [' + gained + '] allowed [' + allowed + ']');
}
// 2b. gains outside NAV: the screens' own role gates, read from the source
const sq = x => x.replace(/\s+/g, ' ');
ok(/const navCard=\(ACTOR&&\['director','admin'\]\.includes\(ACTOR\.role\)\)/.test(SRC), 'Data: Data Import button is director + admin only');
ok(/\$\{ACTOR\.role==='director'\?`<button[^`]*adminData/.test(SRC), 'Data: Records & Export is director only');
ok(sq(SRC).includes("const canSend=['zoneLeader','director','admin'].includes(ACTOR.role);") && /\$\{canSend\?`<button class="btn" onclick="composeNew\(\)">/.test(SRC) && /const seg=canSend\?_noticeSeg\(\):''/.test(SRC) && /if\(canSend&&NOTICE_SUB==='scheduled'\)/.test(SRC), 'Notices: Send, Sent/Scheduled switch and scheduled list are canSend only (no first aid or prayer)');
ok(/const canDel=n=>\['director','admin'\]\.includes\(ACTOR\.role\)\|\|n\.senderId===ACTOR\.id\|\|\(ACTOR\.role==='zoneLeader'/.test(SRC), 'Notices: Delete gate unchanged (care roles never)');
ok(/hb\.innerHTML='<button type="button" class="hdr-help"[^']*onclick="openHelp\(\)">\?<\/button>'/.test(SRC) && !/if\(ACTOR&&\[[^\]]*\]\.includes\(ACTOR\.role\)\)hb\.innerHTML/.test(SRC), 'header ? is drawn for every signed-in role (IA-3)');
// 3. every id in the table has an item
for (const r in vm.runInContext('NAV', ctx)) for (const m of ['pre-camp', 'at-camp']) { const n = nm(r, m); [...n.tabs, ...n.more, ...n.side].forEach(x => ok(x.icon && x.label, 'item ' + x.id)); }

// 4. Home parts: _nowNext (pure), More tiles, mode reminder, header identity
{
  let today = '2026-07-02';
  const c2 = { campPhase: () => 'checkin', String, esc: x => String(x), ic: n => '[' + n + ']', dayFmt: d => 'Thu 1 Jul', _dm: d => '4 Jul', localDateISO: () => today, _realCampDayNumber: () => 2,
    ACTOR: { role: 'church' }, CAMP_MODE: 'at-camp', PREVIEW_MODE: false, SETTINGS: { startDate: '2026-07-01', endDate: '2026-07-04' }, Date, Math };
  vm.createContext(c2);
  ['const NAV_ITEM={', 'const _CARE=', 'const NAV={', 'function navModel', 'function _nowNext', 'function _homeMoreHtml', 'function _modeReminderHtml', 'function _hdrIdentity', 'function _hdrSubText'].forEach(n => vm.runInContext(extract(n), c2));
  const day = [{ startTime: '09:00', title: 'Worship' }, { startTime: '12:30', title: 'Lunch' }, { startTime: '14:00', title: 'Team challenge' }];
  const nn = (t) => { const r = c2._nowNext(day, t); return (r.now && r.now.title) + '|' + (r.next && r.next.title); };
  ok(nn('08:00') === 'null|Worship' && nn('09:00') === 'Worship|Lunch' && nn('12:45') === 'Lunch|Team challenge' && nn('15:00') === 'Team challenge|null', 'now/next');
  ok(c2._nowNext([], '10:00').now === null, 'now/next empty');
  for (const m of ['pre-camp', 'at-camp']) { c2.CAMP_MODE = m; c2.ACTOR = { role: 'church' }; ok(c2._homeMoreHtml() === '', 'church: no More ' + m); }
  c2.CAMP_MODE = 'pre-camp'; c2.ACTOR = { role: 'zoneLeader' }; ok(c2._homeMoreHtml() === '', 'zone pre-camp: no More');
  c2.ACTOR = { role: 'director' }; ok((c2._homeMoreHtml().match(/class="tile"/g) || []).length === 2, 'director pre-camp: 2 tiles');
  c2.CAMP_MODE = 'at-camp'; c2.ACTOR = { role: 'admin' }; ok((c2._homeMoreHtml().match(/class="tile"/g) || []).length === 6 && /openMore\('checkin'\)/.test(c2._homeMoreHtml()), 'admin at camp: 6 tiles, check-in first');
  c2.CAMP_MODE = 'pre-camp'; today = '2026-06-27'; c2.ACTOR = { role: 'admin' }; ok(c2._modeReminderHtml() === '', 'reminder: not before 3 days');
  today = '2026-06-28'; ok(/switchMode\(\)/.test(c2._modeReminderHtml()), 'admin reminder acts');
  c2.ACTOR = { role: 'director' }; const dr = c2._modeReminderHtml(); ok(/An admin switches/.test(dr) && !/onclick|button/.test(dr), 'director reminder is plain text');
  c2.ACTOR = { role: 'church' }; ok(c2._modeReminderHtml() === '', 'church: no reminder');
  c2.CAMP_MODE = 'at-camp'; today = '2026-07-05'; c2.ACTOR = { role: 'admin' }; ok(/adminData/.test(c2._modeReminderHtml()), 'after camp: export row');
  c2.ACTOR = { role: 'director' }; ok(/adminData/.test(c2._modeReminderHtml()), 'after camp: director too');
  c2.ACTOR = { role: 'church', churchName: 'Grace Point' }; ok(c2._hdrSubText('') === 'Grace Point · Day 2' && c2._hdrSubText('3 remaining') === '3 remaining', 'identity + own sub');
  c2.ACTOR = { role: 'admin' }; c2.CAMP_MODE = 'pre-camp'; ok(c2._hdrSubText('') === 'All churches', 'admin identity');
}
// 5. Handover S7: after a roll-over (pre-camp, last camp's end date past) Home asks for next camp's dates
{
  let today = '2026-07-05';
  const c3 = { esc: x => String(x), dayFmt: d => 'Sat 7 Jul', _dm: d => '4 Jul', localDateISO: () => today, ACTOR: { role: 'admin' }, CAMP_MODE: 'pre-camp', PREVIEW_MODE: false,
    SETTINGS: { startDate: '2026-07-01', endDate: '2026-07-04' }, Date, Math };
  vm.createContext(c3); vm.runInContext(extract('function _modeReminderHtml'), c3);
  const a = c3._modeReminderHtml();
  ok(a.includes("Last camp ended 4 Jul. Set next camp's dates") && a.includes(`onclick="go('adminSettings')"`) && /class="hrow remind"/.test(a), 'S7 admin: set-dates button ' + a);
  c3.ACTOR = { role: 'director' }; const d = c3._modeReminderHtml();
  ok(d === `<p class="remind">Last camp ended 4 Jul. An admin sets next camp's dates.</p>`, 'S7 director: plain text ' + d);
  c3.ACTOR = { role: 'admin' }; c3.SETTINGS = { startDate: '2026-07-07', endDate: '2026-07-10' };
  ok(c3._modeReminderHtml().includes('Camp starts Sat 7 Jul. Switch to camp mode') && /switchMode\(\)/.test(c3._modeReminderHtml()), 'S7: start in 2 days unchanged');
  c3.CAMP_MODE = 'at-camp'; c3.SETTINGS = { startDate: '2026-07-01', endDate: '2026-07-04' };
  ok(c3._modeReminderHtml().includes('Camp finished 4 Jul. Export, then switch back'), 'S7: at-camp after end unchanged');
}
// 6. Handover S10: doNewYear's refusal toasts
{
  const toasts = []; let err;
  const c4 = { SETTINGS: { year: 2026 }, Date, String, esc: x => String(x), modal: () => { toasts.push(['modal']); }, icSm: () => '',
    toast: (m, o) => toasts.push([m, o]), api: async () => { throw err; } };
  vm.createContext(c4); vm.runInContext(extract('async function doNewYear'), c4);
  const run = async (msg) => { toasts.length = 0; err = new Error(msg); await c4.doNewYear(); return toasts[0]; };
  (async () => {
    const stale = await run('There are check-ins, notes, first-aid records or incidents newer than the last audit export. Download the audit workbook export again (Records & Export), then retry.');
    ok(stale[0] === 'There are check-ins, notes, first-aid records or incidents newer than the last audit export. Download the audit workbook again (Step 1 on this page), then roll over again.' && stale[1] && stale[1].error, 'S10 stale: exact copy, error style');
    const bare = await run('No audit export since the last wipe');
    ok(bare[0] === 'Download the audit workbook first (Step 1, the Download button), then roll over again.', 'S10 bare: old Step 1 line');
    const camp = await run('Camp is running. The roll-over is locked until after the last camp day.');
    ok(camp[0] === 'Camp is running. The roll-over is locked until after the last camp day.' && camp[1] && camp[1].error, 'S8 message verbatim');
    console.log('l2-nav-harness: ' + pass + ' checks passed');
  })().catch(e => { console.error(e); process.exit(1); });
}
