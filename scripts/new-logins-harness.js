/*
 * New church logins harness (camp round L6.1: DR-B2, DR-B3, DR-Q8). Runs the REAL addChurch,
 * _createPhantomChurches, _showNewLogins, _sendLogin, modal and closeModal from public/index.html
 * against a tiny DOM stub. Proves each new password shows once, Send hands it to the share sheet,
 * and after the sheet closes no password is in the DOM, a log, storage, a toast or a global.
 *   node scripts/new-logins-harness.js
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
let pass = 0; const ok = (c, m) => { assert.ok(c, m); pass++; };
const CRED = (church, base, pb, pg) => ({
  church: { id: 'c-' + base, name: church },
  users: [],
  credentials: [
    { username: 'b-' + base, church, gender: 'male', password: pb },
    { username: 'g-' + base, church, gender: 'female', password: pg },
  ],
});
const PWS = ['Maple.421', 'River.178', 'Cedar.305', 'Ocean.612'];

function world(apiImpl, extra) {
  const cls = new Set();
  const modalEl = { classList: { add: c => cls.add(c), remove: c => cls.delete(c), contains: c => cls.has(c) } };
  const sheet = { innerHTML: '', style: {}, insertAdjacentHTML(_, h) { this.innerHTML += h; } };
  const buttons = [];
  const logs = [], stored = [], toasts = [], shared = [], bodies = [];
  const quiet = (...a) => logs.push(a.map(String).join(' '));
  const ctx = Object.assign({
    document: {
      getElementById: id => (id === 'modal' ? modalEl : id === 'sheet' ? sheet : null),
      querySelectorAll: sel => {
        if (sel !== '#sheet [data-nl]') return [];
        buttons.length = 0;
        for (const m of sheet.innerHTML.matchAll(/data-nl="(\d+)"/g)) buttons.push({ dataset: { nl: m[1] } });
        return buttons;
      },
      activeElement: null,
    },
    window: {}, matchMedia: () => ({ matches: true }),
    setTimeout: () => 0, clearTimeout: () => {},
    console: { log: quiet, warn: quiet, error: quiet, info: quiet },
    localStorage: { setItem: (k, v) => stored.push(k + '=' + v), getItem: () => null },
    location: { origin: 'https://camp.example', href: '' },
    navigator: { share: o => { shared.push(o.text); return Promise.resolve(); } },
    esc: s => String(s), encodeURIComponent,
    toast: m => toasts.push(String(m)),
    val: id => ({ ncName: 'Northside Church', ncUser: 'northside' })[id] || '',
    sel: () => 'Yellow',
    api: (p, o) => { bodies.push(JSON.stringify(o.body)); return apiImpl(p, o); },
    _rAccts: async () => {}, _renderImportPreview: () => {}, _focusFirstInModal() {},
    _modalReturnFocus: null,
  }, extra || {});
  vm.createContext(ctx);
  for (const n of ['let _confirmResolver=null;', 'let _modalWipe=false;', 'let _modalCloseT;', 'function _reducedMotion',
    'function modal(', 'function closeModal', 'function _showNewLogins', 'function _sendLogin', 'async function addChurch',
    'async function _createPhantomChurches', 'async function addDualLogin', 'function _settingsFail']) vm.runInContext(n.startsWith('let ') ? n : extract(n), ctx);
  return { ctx, sheet, modalEl, buttons, logs, stored, toasts, shared, bodies };
}
// After close: no password anywhere it could outlive the sheet.
function noLeak(w, label) {
  const globals = Object.keys(w.ctx).filter(k => typeof w.ctx[k] !== 'function' && !['document', 'console', 'localStorage', 'navigator', 'window'].includes(k))
    .map(k => { try { return JSON.stringify(w.ctx[k]); } catch (_) { return ''; } }).join('|');
  const lexical = vm.runInContext('JSON.stringify([_confirmResolver,_modalWipe])', w.ctx);
  const where = { dom: w.sheet.innerHTML, logs: w.logs.join('|'), storage: w.stored.join('|'), toasts: w.toasts.join('|'), globals: globals + lexical };
  for (const [k, v] of Object.entries(where)) ok(!PWS.some(p => v.includes(p)), label + ': no password in ' + k);
}

(async () => {
  // ---- Accounts: Create church + accounts
  {
    const w = world(async () => CRED('Northside Church', 'northside', PWS[0], PWS[1]));
    await w.ctx.addChurch();
    ok(JSON.parse(w.bodies[0]).accountUsername === 'northside' && !w.bodies[0].includes('accountPassword'), 'create sends the username base and no password');
    ok(w.modalEl.classList.contains('show'), 'sheet opens after create');
    const h = w.sheet.innerHTML;
    ok(h.includes('Northside Church is ready'), 'title names the church');
    ok(h.includes('Give each leader their login. This is the only time the passwords are shown here.'), 'once text');
    ok(h.includes('b-northside') && h.includes('g-northside') && h.includes(PWS[0]) && h.includes(PWS[1]), 'both logins and passwords shown');
    ok(h.includes('Guys leaders') && h.includes('Girls leaders'), 'blocks named for guys and girls leaders');
    ok(w.buttons.length === 2 && (h.match(/>Send</g) || []).length === 2, 'one Send button per login');
    ok(!/copy/i.test(h) && !h.includes('All login passwords'), 'no Copy, no All login passwords card');
    ok(!/data-[a-z]+="[^"]*(Maple|River)/.test(h) && !/onclick="[^"]*(Maple|River)/.test(h), 'password not in an attribute');
    w.buttons[0].onclick();
    ok(w.shared.length === 1 && w.shared[0].includes('b-northside') && w.shared[0].includes(PWS[0]) && !w.shared[0].includes(PWS[1]), 'Send shares that login only');
    ok(w.shared[0].includes('Sign in at https://camp.example'), 'Send names where to sign in');
    w.ctx.closeModal();
    ok(w.sheet.innerHTML === '' && !w.modalEl.classList.contains('show'), 'Done empties the sheet');
    noLeak(w, 'after close');
  }
  // ---- No share sheet: email; a failed list refresh still shows the passwords
  {
    const w = world(async () => CRED('Northside Church', 'northside', PWS[0], PWS[1]), { _rAccts: async () => { throw new Error('offline'); } });
    delete w.ctx.navigator.share;
    await w.ctx.addChurch();
    ok(w.sheet.innerHTML.includes(PWS[0]), 'passwords shown even when the list refresh fails');
    w.buttons[1].onclick();
    ok(w.ctx.location.href.startsWith('mailto:?body=') && decodeURIComponent(w.ctx.location.href).includes(PWS[1]), 'no share sheet: Send opens email');
    w.ctx.location.href = '';
    w.ctx.closeModal(); noLeak(w, 'email path after close');
  }
  // ---- A refused create shows no sheet
  {
    const w = world(async () => { throw new Error('That church already exists'); });
    await w.ctx.addChurch();
    ok(!w.modalEl.classList.contains('show') && w.toasts[0] === 'That church already exists', 'refused create: error toast, no sheet');
  }
  // ---- Import preview: phantom churches
  {
    let n = 0;
    const w = world(async (p, o) => {
      n++;
      if (n === 2) throw new Error('server error');
      return CRED(o.body.churchName, o.body.accountUsername, PWS[2], PWS[3]);
    }, { event: { currentTarget: { disabled: false, textContent: '' } } });
    w.ctx.document.getElementById = (id => (id === 'pzUser_0' ? { value: 'eastgate' } : id === 'pzUser_1' ? { value: 'hillcrest' } : id === 'modal' ? w.modalEl : id === 'sheet' ? w.sheet : null));
    await w.ctx._createPhantomChurches(['Eastgate Church', 'Hillcrest Church']);
    ok(w.bodies.every(b => !b.includes('accountPassword')), 'phantom create sends no password');
    ok(w.sheet.innerHTML.includes('b-eastgate') && w.sheet.innerHTML.includes(PWS[2]), 'a later failure still shows the logins already made');
    ok(w.toasts.some(t => t.includes('Hillcrest Church')), 'the failure is named');
    w.ctx.closeModal(); noLeak(w, 'phantom after close');
  }
  // ---- Bad username base stops before anything is made
  {
    const w = world(async () => { throw new Error('should not be called'); }, { event: null });
    w.ctx.document.getElementById = (id => (id === 'pzUser_0' ? { value: 'no spaces' } : null));
    await w.ctx._createPhantomChurches(['Eastgate Church']);
    ok(w.bodies.length === 0 && w.toasts[0].startsWith('Username base for "Eastgate Church"'), 'bad base: nothing sent');
  }
  // ---- Dual-gender login (R15 SF-2): password shown once, never in an attribute, wiped on close
  {
    const w = world(async () => ({ credential: { username: 'all-northside', password: 'Birch.907' } }));
    await w.ctx.addDualLogin('c1');
    ok(w.sheet.innerHTML.includes('Birch.907') && !/value="/.test(w.sheet.innerHTML), 'dual login shows the password, not in an attribute');
    w.ctx.closeModal(); noLeak(w, 'dual login after close');
    ok(!w.sheet.innerHTML.includes('Birch.907'), 'dual login sheet wiped on close');
  }
  // ---- Settings 409 (R16 SF-1): Reload action refetches and refreshes the version
  {
    const calls = [], gos = []; let act = null;
    const w = world(async p => { calls.push(p); return { updatedAt: 'NEW' }; }, {
      toast: (m, o) => { act = o && o.action; }, go: id => gos.push('go:' + id), _navTo: id => gos.push(id), // R18 S3: no second Settings on the stack
    });
    w.ctx.window._stUpdatedAt = 'OLD';
    w.ctx._settingsFail(Object.assign(new Error('stale'), { code: 'SETTINGS_STALE' }));
    ok(act && act.label === 'Reload', '409 toast has a Reload action');
    await act.fn();
    ok(calls[0] === '/settings' && w.ctx.window._stUpdatedAt === 'NEW' && gos[0] === 'adminSettings', 'Reload refetches settings, refreshes the version, re-renders');
    act = null; w.ctx._settingsFail(new Error('other'));
    ok(!act, 'other errors get no Reload');
  }
  // ---- An ordinary sheet is not wiped (only {wipe:1} sheets are)
  {
    const w = world(async () => null);
    w.ctx.modal('<h3>Plain</h3>'); w.ctx.closeModal();
    ok(w.sheet.innerHTML.startsWith('<h3>Plain</h3>'), 'plain sheet keeps its content on close');
  }
  // ---- R22 N1: admin-set password sheets are wiped too (change password, bulk church)
  {
    const w = world(async () => null);
    w.ctx._findUser = () => ({ username: 'x' });
    vm.runInContext(extract('function changePassword('), w.ctx);
    w.ctx.changePassword('u1'); w.sheet.innerHTML += 'Typed.Pass1'; w.ctx.closeModal();
    ok(!w.sheet.innerHTML.includes('Typed.Pass1'), 'change-password sheet wiped on close');
    ok(/\{wipe:1\}\); \/\/ R22 N1\s*\}\s*async function saveBulkChurch/.test(SRC), 'bulk church sheet opens with {wipe:1}');
  }
  console.log('new-logins-harness: ' + pass + ' checks passed');
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
