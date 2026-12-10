// LS.1: screenshot run. Memory-mode instances of THIS worktree only (4293 Hub pre-camp, 4294 Portal camp mode).
// node scripts/screenshot-run.js [outDir] [--only=role[,role]:width]   (default outDir C:/Users/ThomasPC/wt/camp-run/shots/)
// node scripts/screenshot-run.js <outDir> --scenes[=390,820,1366]   handover gate scenes (status panel states, roll-over, Home line, cancel card, Accommodation, Expired pill, settings hint, mode sheet, digest not-arrived segment); fresh servers per width.
// Files: <role>-<hub|portal>-<screen>-<width>.png, plus index.json. Servers are stopped by PID at the end / on error.
process.env.PLAYWRIGHT_BROWSERS_PATH = process.env.PLAYWRIGHT_BROWSERS_PATH || 'C:/Users/ThomasPC/AppData/Local/ms-playwright';
const { chromium } = require('C:/dev/e2e-console/node_modules/playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const only = (args.find((a) => a.startsWith('--only=')) || '').slice(7); // role:width
const OUT = (args.find((a) => !a.startsWith('--')) || 'C:/Users/ThomasPC/wt/camp-run/shots/').replace(/\\/g, '/').replace(/\/?$/, '/');
const ROLES = ['victory', 'gracepoint', 'riverbend', 'yellowzone', 'director', 'admin', 'firstaid', 'prayer'];
const WIDTHS = { 390: 844, 430: 932, 1366: 900 }; // layout round: 430 added, 820 dropped
const APPS = [{ name: 'hub', port: 4293, mode: 'pre-camp' }, { name: 'portal', port: 4294, mode: 'at-camp' }];
const PW = 'demo1234'; // seed password, src/data/seed.ts
const procs = [];
const index = [];
const HARD = {}; // port -> ids of the hard fictional people (layout round)
const lint = []; // layout-lint findings, every screen
const { layoutLint } = require('./layout-lint');

function start(port) {
  const p = spawn(process.execPath, [path.join(ROOT, 'node_modules/tsx/dist/cli.mjs'), 'src/index.ts'], {
    cwd: ROOT, stdio: 'ignore', windowsHide: true,
    env: { ...process.env, PORT: String(port), PERSISTENCE: 'memory', SESSION_SECRET: 'screenshot-run-demo-secret-not-real' },
  });
  procs.push(p);
  return p;
}
function stopAll() { // by PID only
  for (const p of procs) { try { if (p.pid) spawn('taskkill', ['/PID', String(p.pid), '/T', '/F'], { stdio: 'ignore' }); } catch {} }
}
async function waitUp(port) {
  for (let i = 0; i < 60; i++) {
    try { if ((await fetch(`http://127.0.0.1:${port}/health`)).ok) return; } catch {}
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error('server ' + port + ' did not start');
}
async function seed(port, mode) { // a few fictional people, signed in; Portal flips to camp mode
  const B = `http://127.0.0.1:${port}`;
  const call = async (p, method, body, tok) => {
    const r = await fetch(B + p, { method, headers: { 'content-type': 'application/json', ...(tok ? { authorization: 'Bearer ' + tok } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const t = await r.text(); try { return JSON.parse(t); } catch { return t; }
  };
  const tok = (await call('/auth/login', 'POST', { username: 'admin', password: PW })).token;
  const ch = await call('/accounts/churches', 'GET', null, tok);
  const today = new Date().toISOString().slice(0, 10);
  const people = [['Ava', 'Hartley', 'female', 7, 'youth', 'Asthma'], ['Noah', 'Brennan', 'male', 8, 'youth', ''], ['Mia', 'Okafor', 'female', 9, 'youth', ''], ['Liam', 'Voss', 'male', 10, 'youth', ''], ['Dana', 'Marlow', 'female', null, 'leader', '']];
  const ids = [];
  for (const [i, c] of ch.slice(0, 3).entries()) {
    for (const [f, l, g, gr, kind, med] of people.slice(i === 0 ? 0 : 2)) {
      const p = await call('/registrants', 'POST', { firstName: f, lastName: l + (i ? i : ''), gender: g, grade: gr, kind, churchId: c.id, churchName: c.name, zone: c.zone, medical: med || null, mobile: '0400 111 20' + i, parentName: kind === 'youth' ? 'Pat ' + l : null, parentPhone: kind === 'youth' ? '0411 222 30' + i : null, paymentStatus: 'paid' }, tok);
      if (p && p.id) ids.push(p.id);
    }
  }
  // Layout round: hard fictional people through the form import (the only API path for meds, relation, blue card).
  const H = "Date Submitted,Submission Status,Person,Person Status,First Name,Last Name,Gender,Date of Birth,School Grade,Mobile Number,Email Address,Suburb,Postcode,State,Medicare Number,Medical Conditions,Dietary Requirements,List Other Medical Conditions or Medication Taken,Attendee's Church,\"If from a church not listed, please specify church name & Youth Pastor\",Blue Card/Working with Children Card Number,Blue Card/Working with Children Card Expiry,I give medical consent for my child as listed above.,I give photography and video consent for my child as listed above.,I understand and agree to the Supervision policy.,Parent/Guardian Name,Relation to Child,Parent/Guardian Phone Number,Today's Date";
  const c0 = ch[0].name, d = '01/12/2026';
  const rows = [
    `${d},Pending,,Pending,Maximilian-Alexander,Featherstonehaugh-Whitley,Male,12/03/2013,8,0400 555 101,mf@example.test,Noosaville,4566,QLD,,Asthma (severe; uses a spacer),Peanut allergy - carries an EpiPen,Ventolin inhaler as needed and hayfever tablets each morning,${c0},,,,Yes,Yes,Yes,Bartholomew Featherstonehaugh-Whitley,Father,0411 555 102,${d}`,
    `${d},Pending,,Pending,Anastasia-Gwendolyn,Kowalczyk-Ramaswamy,Female,05/07/2012,9,0400 555 103,ak@example.test,Tewantin,4565,QLD,,Type 1 diabetes,,,${c0},,,,Yes,Yes,Yes,Rosalind Kowalczyk-Ramaswamy,Mother,0411 555 104,${d}`,
    `${d},Pending,,Pending,Josephine,Van der Westhuizen-Okonkwo,Female,02/02/1995,18+ Leader,0400 555 105,jv@example.test,Noosa Heads,4567,QLD,,,,,${c0},,1234567/1,30/04/2029,Yes,Yes,Yes,,,,${d}`,
  ];
  await call('/import/csv', 'POST', { csvData: [H, ...rows].join('\n') }, tok);
  const all = await call('/registrants', 'GET', null, tok);
  const hard = (Array.isArray(all) ? all : []).filter((p) => /Featherstonehaugh|Kowalczyk|Westhuizen/.test(p.lastName || ''));
  HARD[port] = hard.map((p) => p.id);
  ids.unshift(...HARD[port]);
  if (mode === 'at-camp') {
    await call('/settings', 'PATCH', { startDate: today, endDate: today, checkInDays: [today] }, tok);
    await call('/admin/mode', 'POST', { campMode: 'at-camp' }, tok);
    for (const id of ids.slice(0, 3 + HARD[port].length)) await call('/attendance/sign-in', 'POST', { camperId: id, leaderName: 'Staff' }, tok);
  }
}
async function login(page, base, user) {
  await page.goto(base, { waitUntil: 'networkidle' });
  await page.fill('#username', user); await page.fill('#password', PW);
  await page.click('#loginForm button[type=submit]');
  await page.waitForTimeout(1500);
  if (await page.locator('#sheet input').count()) { // first-login initials sheet
    await page.fill('#sheet input', 'VC'); await page.click('#sheet button.btn'); await page.waitForTimeout(800);
  }
}
async function shot(page, role, app, screen, w, how) {
  const file = `${role}-${app}-${screen}-${w}.png`;
  await page.evaluate(() => window.scrollTo(0, 0)).catch(() => {});
  // S38: >=900px the screen scrolls inside #stage, so a full-page shot stops at the viewport. Grow the viewport to the
  // pane's content height for the shot and the lint, then put it back.
  const vp = page.viewportSize();
  const tall = await page.evaluate(() => { const s = [...document.querySelectorAll('#stage .screen')].filter((x) => x.offsetParent || x.getClientRects().length); if (!s.length || getComputedStyle(document.body).overflow !== 'hidden') return 0; const top = document.getElementById('stage').getBoundingClientRect().top; return Math.ceil(top + Math.max(...s.map((x) => x.scrollHeight))); }).catch(() => 0);
  if (vp && tall > vp.height) { await page.setViewportSize({ width: vp.width, height: tall }); await page.waitForTimeout(200); }
  await page.waitForTimeout(150);
  await page.screenshot({ path: OUT + file, fullPage: true });
  for (const f of await page.evaluate(layoutLint).catch((e) => [{ rule: 'error', sel: String(e).slice(0, 120) }])) lint.push({ shot: file, screen, width: w, role, ...f });
  if (vp && tall > vp.height) await page.setViewportSize(vp);
  index.push({ file, role, app, screen, width: w, how });
}
const wrap = async (what, fn) => { try { await fn(); } catch (e) { index.push({ error: what, message: String(e).split('\n')[0].slice(0, 200) }); } };

async function runRole(browser, app, role, w) {
  const base = `http://127.0.0.1:${app.port}`;
  const ctx = await browser.newContext(w === 390 ? { viewport: { width: w, height: WIDTHS[w] }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: w, height: WIDTHS[w] } });
  const page = await ctx.newPage();
  try {
    await login(page, base, role);
    // reachable screens = the page's own NAV table (L2): bottom tabs, More, wide sidebar
    const ids = await page.evaluate(() => { const m = navModel(ACTOR.role, CAMP_MODE); return [...new Set([...m.tabs, ...m.more, ...m.side].map((t) => t.id))]; });
    let personDone = false;
    for (const id of ids) {
      await wrap(`${role}/${app.name}/${id}/${w}`, async () => {
        await page.evaluate((i) => gotoTab(i), id); await page.waitForTimeout(900);
        await shot(page, role, app.name, id, w, `gotoTab('${id}')`);
        if (!personDone) { // person screen (L4): first row that opens one on a list screen
          const row = page.locator('[onclick*="openPerson("]:visible').first();
          if (!(await row.count()) && id === 'search') { // search-first roles (firstaid, prayer): find a seed surname
            const box = page.locator(`#${id} input`).first();
            if (await box.count()) { await box.fill('Hartley'); await page.waitForTimeout(1500); }
          }
          if (await row.count()) {
            await row.click(); await page.waitForTimeout(1200);
            await shot(page, role, app.name, 'person', w, `tap first person row on ${id}`);
            personDone = true;
          }
        }
      });
    }
    if (w !== 1366) for (const [n, id] of (HARD[app.port] || []).entries()) await wrap(`${role}/${app.name}/person-hard${n + 1}/${w}`, async () => {
      if (!(await page.evaluate((i) => { try { openPerson(i, { src: CAMP_MODE === 'at-camp' ? 'camper' : 'registrant' }); return true; } catch { return false; } }, id))) return;
      await page.waitForTimeout(1500);
      if (await page.locator('#person .card, #person .fa-alert').count()) await shot(page, role, app.name, `person-hard${n + 1}`, w, `openPerson(hard ${n + 1})`);
    });
  } finally { await ctx.close(); }
}
// L3: one throttled check-in run (Portal, victory, phone): slow network via CDP, tap a row, before/after
async function throttledCheckin(browser, app) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  try {
    await login(page, `http://127.0.0.1:${app.port}`, 'victory');
    await page.evaluate(() => gotoTab('checkin')); await page.waitForTimeout(1000);
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 1500, downloadThroughput: 20 * 1024, uploadThroughput: 20 * 1024 }); // slow 2G-ish
    await shot(page, 'victory', 'portal', 'checkin-throttled-before', 390, 'slow network on');
    const row = page.locator('[data-nm][onclick], [data-ci][onclick]').first();
    if (await row.count()) {
      await row.click(); await page.waitForTimeout(250);
      await shot(page, 'victory', 'portal', 'checkin-throttled-tapped', 390, 'tap a row, 250 ms later');
      await page.waitForTimeout(6000);
      await shot(page, 'victory', 'portal', 'checkin-throttled-after', 390, 'tap + 6 s');
    } else index.push({ error: 'throttled check-in', message: 'no tappable row' });
  } finally { await ctx.close(); }
}

// ---- Handover gate scenes (--scenes): a fresh pair of servers per width, fictional seed only, camp dates set per scene. ----
const SCENE_W = { 390: 844, 820: 1180, 1366: 900 };
const brisbaneDay = (n = 0) => new Date(Date.now() + 10 * 3600e3 + n * 864e5).toISOString().slice(0, 10);
const mkApi = (port) => async (p, method = 'GET', body, tok) => {
  const r = await fetch(`http://127.0.0.1:${port}` + p, { method, headers: { 'content-type': 'application/json', ...(tok ? { authorization: 'Bearer ' + tok } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; } return r.ok ? j : Object.assign(new Error(t.slice(0, 200)), { status: r.status });
};
const scenePage = async (browser, port, w) => {
  const ctx = await browser.newContext(w === 390 ? { viewport: { width: w, height: SCENE_W[w] }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: w, height: SCENE_W[w] } });
  const page = await ctx.newPage(); await login(page, `http://127.0.0.1:${port}`, 'admin'); return { ctx, page };
};
async function injectPanel(page, mode, patch) { // real _statusRows/_statusPanelHtml, synthetic inputs for states the memory server cannot reach
  await page.evaluate(({ mode, patch }) => {
    const iso = (n) => new Date(Date.now() + 10 * 3600e3 + n * 864e5).toISOString().slice(0, 10);
    const pre = mode === 'pre-camp';
    const x = { role: 'admin', mode, today: localDateISO(), now: '10:00', ready: 'ok', unalloc: 0, review: 0, alerts: { on: 3, total: 3 }, failed15: 0, notArrived: null, usersNewest: null,
      s: { startDate: pre ? iso(40) : iso(0), endDate: pre ? iso(43) : iso(2), formImportedAt: new Date().toISOString(), defaultsSavedAt: new Date().toISOString(), churchLoginLocked: false } };
    if (!pre) x.review = null;
    const { s, ...rest } = patch; Object.assign(x, rest); Object.assign(x.s, s || {});
    if (typeof x.s.formImportedAt === 'number') x.s.formImportedAt = new Date(Date.now() + x.s.formImportedAt * 864e5).toISOString();
    document.getElementById('statusPanel').innerHTML = _statusPanelHtml(_statusRows(x));
  }, { mode, patch });
}
async function runScenes(browser, w) {
  const A = mkApi(4293), B = mkApi(4294), t0 = brisbaneDay(0);
  const snap = async (page, app, name, how) => { await page.waitForTimeout(500); await shot(page, 'admin', app, name, w, how); };
  const sc = (name, fn) => wrap(`scene ${name}/${w}`, fn);
  const ta = (await A('/auth/login', 'POST', { username: 'admin', password: PW })).token;
  const tb = (await B('/auth/login', 'POST', { username: 'admin', password: PW })).token;
  await B('/settings', 'PATCH', { startDate: t0, endDate: brisbaneDay(2), checkInDays: [t0, brisbaneDay(1), brisbaneDay(2)] }, tb); // Brisbane today (seed used UTC)
  // ---- Hub 4293, pre-camp, seed dates past ----
  let { ctx, page } = await scenePage(browser, 4293, w);
  await sc('home-last-camp-ended', async () => { await page.evaluate(() => go('home')); await page.waitForTimeout(1500); await snap(page, 'hub', 'home-last-camp-ended', 'Home, seed dates past'); });
  await sc('status-setup-a-real', async () => { await page.evaluate(() => go('admin')); await page.waitForSelector('#statusPanel details', { timeout: 8000 }); await snap(page, 'hub', 'status-setup-a-real', 'Admin, real panel, dates last year'); });
  await ctx.close();
  await A('/settings', 'PATCH', { startDate: brisbaneDay(40), endDate: brisbaneDay(43), checkInDays: [brisbaneDay(40), brisbaneDay(41), brisbaneDay(42), brisbaneDay(43)] }, ta);
  ({ ctx, page } = await scenePage(browser, 4293, w));
  await page.evaluate(() => go('admin')); await page.waitForSelector('#statusPanel details', { timeout: 8000 }).catch(() => {});
  await sc('status-real-pre', async () => snap(page, 'hub', 'status-real-pre', 'Admin, real panel, future dates, memory server'));
  const PRE = [['all-good', {}], ['late-import', { s: { formImportedAt: -1 } }], ['never-imported-late', { s: { formImportedAt: null } }], ['app-down', { ready: 'down' }], ['app-demo', { ready: 'n/a' }], ['app-unreachable', { ready: 'unknown' }],
    ['unalloc-pre', { unalloc: 5 }], ['needs-review', { review: 3 }], ['failed-signins', { failed15: 2 }], ['setup-a', { s: { startDate: brisbaneDay(-200), endDate: brisbaneDay(-197) } }], ['setup-b', { s: { churchLoginLocked: true } }], ['setup-c', { s: { defaultsSavedAt: null } }],
    ['director-late', { role: 'director', alerts: null, failed15: null, s: { formImportedAt: -1 } }], ['alerts-off-pre', { alerts: { on: 1, total: 3 } }]];
  for (const [n, p] of PRE) await sc('status-' + n, async () => { await injectPanel(page, 'pre-camp', p); await snap(page, 'hub', 'status-' + n, 'injected inputs: ' + JSON.stringify(p)); });
  await sc('settings-hint', async () => { await page.evaluate(() => go('adminSettings')); await page.waitForSelector('details.setg summary'); await page.evaluate(() => { document.querySelector('details.setg').open = true; }); await snap(page, 'hub', 'settings-hint', 'Camp settings, Camp details and dates open'); });
  await sc('mode-confirm-sheet', async () => { await page.evaluate(() => go('admin')); await page.waitForTimeout(800); await page.evaluate(() => switchMode()); await snap(page, 'hub', 'mode-confirm-sheet', 'switchMode() sheet, pre-camp to camp'); await page.evaluate(() => closeModal()); });
  await sc('expired-pill', async () => {
    const regs = await A('/registrants', 'GET', null, ta); const lead = regs.find((p) => p.kind === 'leader');
    const r = await A('/registrants/' + lead.id, 'PATCH', { blueCardCollected: true, blueCardNumber: 'BC1234567', blueCardExpiry: brisbaneDay(-30) }, ta);
    if (r instanceof Error) index.push({ error: 'expired seed', message: r.message });
    await ctx.close(); ({ ctx, page } = await scenePage(browser, 4293, w)); // fresh page: the SPA caches /registrants
    await page.evaluate(() => { go('people'); }); await page.waitForTimeout(1500);
    await page.evaluate(() => { const q = document.getElementById('pq'); if (q) { q.value = 'Marlow'; drawPeople(); } });
    await snap(page, 'hub', 'expired-pill-list', 'People list, leader with expired blue card');
    await page.evaluate((id) => openPerson(id, { src: 'registrant' }), lead.id); await page.waitForTimeout(1500);
    await snap(page, 'hub', 'expired-pill-person', 'Person screen, Blue card row');
  });
  await ctx.close();
  // ---- roll-over flow (Hub) ----
  const rollover = async (name, how) => { const r = await scenePage(browser, 4293, w); const pg = r.page; try {
    await pg.evaluate(() => go('adminCloseOut')); await pg.waitForSelector('#co1'); for (const i of [1, 2, 3]) await pg.check('#co' + i);
    await pg.click('#coConfirmBtn'); await pg.waitForTimeout(900); await snap(pg, 'hub', name, how); } finally { await r.ctx.close(); } };
  await A('/settings', 'PATCH', { startDate: t0, endDate: t0, checkInDays: [t0] }, ta);
  await sc('rollover-campday', () => rollover('rollover-campday-refusal', 'Close-out, Roll over on a camp day'));
  await A('/settings', 'PATCH', { startDate: brisbaneDay(40), endDate: brisbaneDay(43), checkInDays: [brisbaneDay(40), brisbaneDay(43)] }, ta);
  await A('/admin/defaults', 'POST', {}, ta);
  await fetch('http://127.0.0.1:4293/export/audit', { headers: { authorization: 'Bearer ' + ta } }).then((r) => r.arrayBuffer());
  await new Promise((r) => setTimeout(r, 1200));
  const note = await A('/notes', 'POST', { body: 'Gate note after the export.', category: 'note' }, ta);
  if (note instanceof Error) index.push({ error: 'stale setup note', message: note.message });
  await sc('rollover-stale', () => rollover('rollover-stale-export-refusal', 'Close-out, export older than a new note'));
  await fetch('http://127.0.0.1:4293/export/audit', { headers: { authorization: 'Bearer ' + ta } }).then((r) => r.arrayBuffer());
  await sc('rollover-success', () => rollover('rollover-success', 'Close-out, defaults saved, fresh export'));
  // ---- Portal 4294, at camp, arrivals present ----
  ({ ctx, page } = await scenePage(browser, 4294, w));
  await page.evaluate(() => go('admin')); await page.waitForSelector('#statusPanel details', { timeout: 8000 }).catch(() => {});
  await sc('status-real-camp', async () => snap(page, 'portal', 'status-real-camp', 'Admin at camp, real panel'));
  const CAMP = [['alerts-off-camp', { alerts: { on: 1, total: 3 } }], ['unalloc-camp', { unalloc: 5 }], ['churches-not-arrived', { notArrived: 2 }], ['camp-all-good', { notArrived: 0 }]];
  for (const [n, p] of CAMP) await sc('status-' + n, async () => { await injectPanel(page, 'at-camp', p); await snap(page, 'portal', 'status-' + n, 'injected inputs: ' + JSON.stringify(p)); });
  await sc('digest-churches-not-arrived', async () => { // real Home + real _renderDirectorDigest; only the session endpoints are stubbed (the current session depends on the clock). Day 1, /registrants real.
    await page.evaluate(() => { const real = window.api; window._realApi = real; window.api = (p, ...r) => p === '/checkin/sessions/current' ? Promise.resolve({ id: 'gate~pm' }) : /^\/checkin\/sessions\/.*\/status/.test(p) ? Promise.resolve({ checkedInCount: 1, totalCount: 2, roster: [{ church: 'Gate A', checkedIn: true }, { church: 'Gate A', checkedIn: false }] }) : real(p, ...r); go('home'); });
    await page.waitForFunction(() => { const e = document.getElementById('digestNotArrived'); return e && !e.hidden && e.textContent; }, null, { timeout: 8000 });
    await snap(page, 'portal', 'digest-churches-not-arrived', 'Admin Home at camp day 1, director digest with the not-arrived segment (session endpoints stubbed)');
    await page.evaluate(() => { window.api = window._realApi; });
  });
  await sc('cancel-card-arrived', async () => {
    const campers = await B('/campers', 'GET', null, tb); const arr = (Array.isArray(campers) ? campers : campers.items || [])[0];
    await page.evaluate(() => go('import')); await page.waitForSelector('#allocWrap', { timeout: 8000 }); await page.waitForTimeout(1500);
    await page.evaluate((id) => { crAdd(id); const d = [...document.querySelectorAll('#allocWrap details')].find((x) => /Registration cancels/.test(x.textContent)); if (d) { d.open = true; d.scrollIntoView(); } }, arr.id);
    await snap(page, 'portal', 'cancel-card-arrived', 'Data Import, Registration cancels card, arrived student added: ' + arr.firstName);
  });
  await ctx.close();
  // accommodation 8/8: room holds 4 not-yet-arrived + 4 arrived classroom girls
  await sc('accom-8of8', async () => {
    const ch = await B('/accounts/churches', 'GET', null, tb); const c = ch[2];
    const ids = [];
    for (const f of ['Ivy', 'Kira', 'Lena', 'Mara', 'Nina', 'Orla', 'Pia', 'Quin']) {
      const p = await B('/registrants', 'POST', { firstName: f, lastName: 'Gatefield', gender: 'female', grade: 8, kind: 'youth', churchId: c.id, churchName: c.name, zone: c.zone, mobile: '0400 111 300', parentName: 'Pat Gatefield', parentPhone: '0411 222 300', paymentStatus: 'paid', accommodationKind: 'classroom' }, tb);
      if (p && p.id) ids.push(p.id); else index.push({ error: 'accom seed', message: String(p && p.message || p) });
    }
    for (const id of ids.slice(0, 4)) await B('/attendance/sign-in', 'POST', { camperId: id, leaderName: 'Staff' }, tb);
    for (const p of await B('/registrants', 'GET', null, tb)) if (p.churchId === c.id && p.accommodationKind !== 'classroom') await B('/registrants/' + p.id, 'PATCH', { accommodationKind: 'classroom' }, tb);
    const camp = await B('/campers', 'GET', null, tb);
    for (const p of (Array.isArray(camp) ? camp : camp.items || [])) if (p.churchId === c.id && p.accommodationKind !== 'classroom') await B('/registrants/' + p.id, 'PATCH', { accommodationKind: 'classroom' }, tb);
    const rooms = await B('/accommodation/classrooms', 'GET', null, tb);
    const al = await B('/accommodation/allocations', 'PATCH', { allocations: { [rooms[0].id]: [{ key: `${c.id}|female`, n: 8 }] } }, tb);
    if (al instanceof Error) index.push({ error: 'accom alloc', message: al.message });
    const r = await scenePage(browser, 4294, w);
    try { await r.page.evaluate(() => go('accom')); await r.page.waitForTimeout(2500); await snap(r.page, 'portal', 'accom-8of8', 'Accommodation, Room 1 holds 4 registered + 4 arrived'); } finally { await r.ctx.close(); }
  });
}
async function sceneMain() {
  fs.mkdirSync(OUT, { recursive: true });
  const widths = ((args.find((a) => a.startsWith('--scenes=')) || '').slice(9) || '390,820,1366').split(',').map(Number);
  for (const w of widths) {
    let browser;
    try {
      for (const a of APPS) start(a.port);
      for (const a of APPS) { await waitUp(a.port); await seed(a.port, a.mode); }
      browser = await chromium.launch();
      await wrap(`scenes/${w}`, () => runScenes(browser, w));
    } finally {
      if (browser) await browser.close().catch(() => {});
      stopAll(); procs.length = 0; await new Promise((r) => setTimeout(r, 3000));
    }
  }
  fs.writeFileSync(OUT + 'index.json', JSON.stringify(index, null, 1));
  fs.writeFileSync(OUT + 'layout-lint.json', JSON.stringify(lint, null, 1));
  const by = {}; for (const f of lint) by[f.rule] = (by[f.rule] || 0) + 1;
  console.log(`layout-lint: ${lint.length} findings ${JSON.stringify(by)}`);
  console.log(`${index.filter((i) => i.file).length} shots, ${index.filter((i) => i.error).length} errors -> ${OUT}`);
}
if (args.some((a) => a === '--scenes' || a.startsWith('--scenes='))) sceneMain().catch((e) => { stopAll(); console.error(e); process.exitCode = 1; });
else
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const [oRole, oWidth] = only ? only.split(':') : [];
  let browser;
  try {
    for (const a of APPS) start(a.port);
    for (const a of APPS) { await waitUp(a.port); await seed(a.port, a.mode); }
    browser = await chromium.launch();
    for (const app of APPS) for (const role of ROLES) for (const w of Object.keys(WIDTHS).map(Number)) {
      if (only && (!oRole.split(',').includes(role) || (oWidth && String(w) !== oWidth))) continue;
      await wrap(`${role}/${app.name}/${w}`, () => runRole(browser, app, role, w));
    }
    if (!only || (oRole.split(',').includes('victory') && (!oWidth || oWidth === '390'))) await wrap('throttled check-in', () => throttledCheckin(browser, APPS[1]));
  } finally {
    if (browser) await browser.close().catch(() => {});
    stopAll();
    fs.writeFileSync(OUT + 'index.json', JSON.stringify(index, null, 1));
    fs.writeFileSync(OUT + 'layout-lint.json', JSON.stringify(lint, null, 1));
    const by = {}; for (const f of lint) by[f.rule] = (by[f.rule] || 0) + 1;
    console.log(`layout-lint: ${lint.length} findings ${JSON.stringify(by)}, person screens ${lint.filter((f) => /^person/.test(f.screen)).length}`);
    console.log(`${index.filter((i) => i.file).length} shots, ${index.filter((i) => i.error).length} errors -> ${OUT}`);
  }
})().catch((e) => { console.error(e); process.exitCode = 1; });
