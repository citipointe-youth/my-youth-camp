// LS.1: screenshot run. Memory-mode instances of THIS worktree only (4293 Hub pre-camp, 4294 Portal camp mode).
// node scripts/screenshot-run.js [outDir] [--only=role:width]   (default outDir C:/Users/ThomasPC/wt/camp-run/shots/)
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
const WIDTHS = { 390: 844, 820: 1180, 1366: 900 }; // Thomas's ruling: 1180 wide dropped
const APPS = [{ name: 'hub', port: 4293, mode: 'pre-camp' }, { name: 'portal', port: 4294, mode: 'at-camp' }];
const PW = 'demo1234'; // seed password, src/data/seed.ts
const procs = [];
const index = [];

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
  if (mode === 'at-camp') {
    await call('/settings', 'PATCH', { startDate: today, endDate: today, checkInDays: [today] }, tok);
    await call('/admin/mode', 'POST', { campMode: 'at-camp' }, tok);
    for (const id of ids.slice(0, 3)) await call('/attendance/sign-in', 'POST', { camperId: id, leaderName: 'Staff' }, tok);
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
  await page.waitForTimeout(150);
  await page.screenshot({ path: OUT + file, fullPage: true });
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
          const row = page.locator('[onclick*="openPerson("]').first();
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

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const [oRole, oWidth] = only ? only.split(':') : [];
  let browser;
  try {
    for (const a of APPS) start(a.port);
    for (const a of APPS) { await waitUp(a.port); await seed(a.port, a.mode); }
    browser = await chromium.launch();
    for (const app of APPS) for (const role of ROLES) for (const w of Object.keys(WIDTHS).map(Number)) {
      if (only && (role !== oRole || (oWidth && String(w) !== oWidth))) continue;
      await wrap(`${role}/${app.name}/${w}`, () => runRole(browser, app, role, w));
    }
    if (!only || (oRole === 'victory' && (!oWidth || oWidth === '390'))) await wrap('throttled check-in', () => throttledCheckin(browser, APPS[1]));
  } finally {
    if (browser) await browser.close().catch(() => {});
    stopAll();
    fs.writeFileSync(OUT + 'index.json', JSON.stringify(index, null, 1));
    console.log(`${index.filter((i) => i.file).length} shots, ${index.filter((i) => i.error).length} errors -> ${OUT}`);
  }
})().catch((e) => { console.error(e); process.exitCode = 1; });
