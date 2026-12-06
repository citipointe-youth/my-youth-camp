/*
 * L6 harness (camp round, 6 Dec spec): Who's ready state, Accounts/Data Export/Reset/Wizard
 * source shape. Runs the REAL functions and reads the real index.html.   node scripts/l6-harness.js
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const SRC = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
function extract(decl) {
  const i = SRC.indexOf(decl);
  if (i < 0) throw new Error('not found: ' + decl);
  let depth = 0, started = false;
  for (let j = i; j < SRC.length; j++) {
    const ch = SRC[j];
    if (ch === '{') { depth++; started = true; }
    else if (ch === '}') { depth--; if (started && depth === 0) return SRC.slice(i, j + 1); }
  }
  throw new Error('unbalanced: ' + decl);
}
const ctx = { console, Array };
vm.createContext(ctx);
for (const f of ['_pushReached', '_readyState']) vm.runInContext(extract('function ' + f + '('), ctx);
let n = 0;
const ok = (label, c) => { if (!c) { console.error('FAIL ' + label); process.exit(1); } n++; };

const phone = [{ lastSuccessAt: '2026-12-04T01:00:00Z' }];
const a = ctx._readyState({ loginHistory: ['2026-12-04T00:00:00Z'], failedLoginHistory: [] }, phone);
ok('ready: signed in, alerts on, no failures', a.ready && a.alerts && a.failed === 0 && a.lastLogin);
const b = ctx._readyState({ loginHistory: [], failedLoginHistory: ['2026-12-05T00:00:00Z', '2026-12-05T01:00:00Z'] }, []);
ok('never logged in + alerts off + 2 failed', !b.ready && b.failed === 2 && b.reasons.join() === 'never logged in,alerts off');
const c = ctx._readyState({ loginHistory: ['x'] }, [{ lastSuccessAt: null }]);
ok('phone never delivered = alerts off, missing failed list = 0', c.reasons.join() === 'alerts off' && c.failed === 0);
ok('no devices argument', ctx._readyState({ loginHistory: ['x'] }, undefined).alerts === false);

ok('adminNewYear gone', !/adminNewYear/.test(SRC));
ok('adminRecords gone', !/adminRecords/.test(SRC));
ok('loginActivity/pushActivity screens gone', !/loginActivity'|pushActivity'|RENDER\.(loginActivity|pushActivity)/.test(SRC));
const data = extract('RENDER.adminData=async function');
ok('Danger zone is on Data Export/Reset, collapsed, admin only', /<details class="setg"><summary>\$\{icSm\('alert'\)\} Danger zone/.test(data) && /dataResetCard=isAdmin\?/.test(data) && !/<details class="setg"[^>]* open/.test(data));
ok('both wipes still reach the typed-phrase sheets', /adminResetLogs\(\)/.test(data) && /adminReset\(\)/.test(data));
ok('only Download audit workbook is a filled button in the cards', /class="btn" style="width:100%;margin-top:8px" onclick="downloadAuditExport\(\)"/.test(data) && /class="btn ghost" style="margin-top:8px" onclick="adminSaveDefaults\(\)"/.test(data) && /class="btn ghost" onclick="go\('adminCloseOut'\)"/.test(data));
ok('Reset sheets name the L7.6 guard and L7.7 keep', /newer than the latest check-in/.test(SRC) && /refunds and cancellations are kept/.test(SRC));
const acc = extract('RENDER.adminAccounts=async function');
ok('Account tile has no Delete; Edit has one', !/onDel/.test(acc) && /Delete this account/.test(extract('function editLeaderName(')) && /Delete church and both logins/.test(extract('function editChurchName(')));
ok('passwords card collapsed, renamed, below the lists', /<details class="setg"[^>]*><summary>[^<]*Start of season: new passwords for everyone/.test(acc) && acc.indexOf('Start of season') > acc.indexOf('Leadership accounts') && !/All login passwords/.test(SRC));
const steps = SRC.slice(SRC.indexOf('const WIZARD_STEPS=['), SRC.indexOf('function _wizardGo('));
ok('wizard has 11 steps, 9-11 are the close-out ones', (steps.match(/\{key:'/g) || []).length === 11 && /key:'passwords'[^]*key:'defaults'[^]*key:'switch'/.test(steps));
ok('L6.6: settings form sends the version it loaded and has no dev history', /expectedUpdatedAt:window._stUpdatedAt/.test(extract('async function saveSettings(')) && !/Since 2026-08-02/.test(SRC));
const pre = extract('function _prefetch(');
ok('L6.7: director prefetch skips /accounts/users, admin keeps it', pre.includes("ACTOR.role==='admin'?['/accounts/churches','/accounts/users']:ACTOR&&ACTOR.role==='director'?['/accounts/churches']") && !/director[^:]*accounts\/users/.test(pre.replace(/\/\/.*$/gm, '')));
ok('F40: wizard says camp mode, not At-Camp', !/Switch to At-Camp on day 1/.test(SRC) && /Switch to camp mode on day 1/.test(SRC));
ok('SF-1: reset copy says admin logins stay', !/except this login|Only this login/.test(SRC));
ok('L6.7: CSP meta has no frame-ancestors (X-Frame-Options header carries it)', !/<meta[^>]*Content-Security-Policy[^>]*frame-ancestors/.test(SRC));
ok('L6.7: notes call is gated on arrival', /const notesOk=q=>/.test(SRC) && !SRC.includes("jobs.push(api('/notes/camper/'+id)"));
console.log('l6-harness: ' + n + ' checks passed');
