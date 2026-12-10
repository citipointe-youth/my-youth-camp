/*
 * Import preview harness (camp arch round 2026-11-07, Gate A UX fixes). Runs the REAL
 * `_renderImportPreview`, `_warnGroupHtml` and `_importExtraLine` from public/index.html against stubs.
 *
 *   node scripts/import-preview-harness.js
 *
 * UX 1: a file the server refuses (e.g. a consent column missing) hides "Confirm & import" and says what to do.
 * UX 2: the "absent, KEPT, needs review" group opens by default so the names are seen.
 * UX 3: a Ticket preview whose orphans are all near-miss spellings does not say "import the Form first".
 * I2: the batch previews in one POST /import/batch; per-file errors stay on their file.
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const SRC = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
function extract(decl) {
  const i = SRC.indexOf(decl);
  if (i < 0) throw new Error('not found in index.html: ' + decl);
  let depth = 0, started = false;
  for (let j = i; j < SRC.length; j++) {
    if (SRC[j] === '{') { depth++; started = true; }
    else if (SRC[j] === '}') { depth--; if (started && depth === 0) return SRC.slice(i, j + 1); }
  }
  throw new Error('unbalanced extraction for ' + decl);
}

const ctxSheets = []; let sheetAnswer = true;
function sandbox(api, batch) {
  const box = { style: {}, innerHTML: '' };
  const ctx = {
    JSON, Map, String, Promise, api,
    document: { getElementById: (id) => (id === 'impResult' ? box : null) },
    esc: (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])),
    icSm: () => '', zoneSel: () => '', toast: () => {}, _loadImportStamps: () => {}, _loadAllocation: () => { ctx.allocCalls = (ctx.allocCalls || 0) + 1; }, confirmSheet: (o) => { ctxSheets.push(o); return Promise.resolve(sheetAnswer); },
  };
  vm.createContext(ctx);
  for (const decl of ['const IMPORT_TYPES={', 'const IMPORT_WARN_LABELS={', 'const _WARN_SEV_ORDER={', 'const _WARN_SEV_COLOR={',
    'function _warnMeta(', 'function _warnGroupHtml(', 'function _importExtraLine(', 'function _nameRow(', 'function _deleteListHtml(', 'async function _renderImportPreview(', 'async function _confirmImport(']) {
    vm.runInContext(extract(decl), ctx);
  }
  vm.runInContext(SRC.match(/^const _NEW_LOGINS_HINT=.*$/m)[0] + SRC.match(/^const WARN_ROW_CAP=.*$/m)[0] + SRC.match(/^const _WARN_HEAD=.*$/m)[0] + 'let _importPreview=null;let _importBatch=' + JSON.stringify(batch) + ';', ctx);
  return { ctx, box };
}

(async () => {
  // UX 1: one file hard-stopped -> no Confirm button, a next step instead. Cancel stays.
  {
    const api = (p) => (p === '/settings' ? Promise.resolve({})
      : Promise.reject(new Error('Consent column missing from this file: "A". Import stopped.')));
    const { ctx, box } = sandbox(api, [{ type: 'form', name: 'form.csv', csvData: 'x' }]);
    await ctx._renderImportPreview();
    assert.ok(!box.innerHTML.includes('_confirmImport()'), 'hard stop: Confirm hidden');
    assert.ok(box.innerHTML.includes('Nothing was imported'), 'hard stop: next step shown');
    assert.ok(box.innerHTML.includes('_clearImport()'), 'hard stop: Cancel still there');
  }
  // A clean preview still offers Confirm.
  {
    const ok = { created: 1, updated: 0, skipped: 0, errors: [], warnings: [] };
    const api = (p) => Promise.resolve(p === '/settings' ? {} : { dryRun: true, results: [{ type: 'form', result: ok }] });
    const { ctx, box } = sandbox(api, [{ type: 'form', name: 'form.csv', csvData: 'x' }]);
    await ctx._renderImportPreview();
    assert.ok(box.innerHTML.includes('Import: add 1, update 0'), 'clean: button says what it does');
  }
  // I2: the whole batch previews in ONE POST /import/batch, files in order; a per-file error stays
  // on that file; Ticket/Invoice cards show their real counts (no "Matches finalise" suppression).
  {
    const calls = [];
    const t = { created: 0, updated: 2, skipped: 0, errors: [], warnings: [] };
    const api = (p, o) => {
      if (p === '/settings') return Promise.resolve({});
      calls.push({ p, body: o && o.body });
      return Promise.resolve({ dryRun: true, results: [{ type: 'form', error: 'Consent column missing' }, { type: 'tickets', result: t }] });
    };
    const { ctx, box } = sandbox(api, [{ type: 'form', name: 'form.csv', csvData: 'F' }, { type: 'tickets', name: 't.csv', csvData: 'T' }]);
    await ctx._renderImportPreview();
    assert.strictEqual(calls.length, 1, 'batch: one preview request');
    assert.strictEqual(calls[0].p, '/import/batch', 'batch: endpoint');
    assert.strictEqual(calls[0].body.files.map((f) => f.type + ':' + f.csvData).join(','), 'form:F,tickets:T', 'batch: files in order');
    assert.ok(box.innerHTML.includes('Consent column missing'), 'batch: per-file error shown');
    assert.ok(box.innerHTML.includes('2 to update'), 'batch: ticket counts shown');
    assert.ok(!box.innerHTML.includes('Matches finalise'), 'batch: no suppression line');
    assert.ok(!box.innerHTML.includes('_confirmImport()'), 'batch: a refused file still hides Confirm');
  }
  // C11 review 1: the batch body is over Vercel's 4.5 MB cap (413, a non-app answer) -> preview file
  // by file with dryRun as before, same cards, old "Matches finalise" line, Confirm still offered.
  {
    const calls = [];
    const ok = { created: 3, updated: 0, skipped: 0, errors: [], warnings: [] };
    const api = (p, o) => {
      if (p === '/settings') return Promise.resolve({});
      calls.push({ p, body: o && o.body });
      if (p === '/import/batch') return Promise.reject(Object.assign(new Error('That is too large to send. Try a smaller file.'), { transient: true, nonApp: true }));
      return Promise.resolve(ok);
    };
    const { ctx, box } = sandbox(api, [{ type: 'form', name: 'form.csv', csvData: 'F' }, { type: 'tickets', name: 't.csv', csvData: 'T' }]);
    await ctx._renderImportPreview();
    assert.deepStrictEqual(calls.map((c) => c.p), ['/import/batch', '/import/csv', '/import/tickets'], '413: per-file fallback in order');
    assert.ok(calls.slice(1).every((c) => c.body.dryRun === true && c.body.updateExisting === true), '413: fallback is a dry run');
    assert.ok(!box.innerHTML.includes('too large'), '413: batch error not shown on the cards');
    assert.ok(box.innerHTML.includes('3 to add'), '413: per-file counts shown');
    assert.ok(box.innerHTML.includes('Matches finalise'), '413: fallback keeps the old ticket line');
    assert.ok(box.innerHTML.includes('Import: add 6, update 0'), '413: Confirm still offered, counts summed');
  }
  // CR-N2: a server without /import/batch (rolled back before C11, newer SPA shell) answers 404 ->
  // fall back to the per-file preview instead of showing "not found" on every card.
  {
    const calls = [];
    const api = (p) => {
      if (p === '/settings') return Promise.resolve({});
      calls.push(p);
      if (p === '/import/batch') return Promise.reject(Object.assign(new Error('Route not found'), { status: 404 }));
      return Promise.resolve({ created: 3, updated: 0, skipped: 0, errors: [], warnings: [] });
    };
    const { ctx, box } = sandbox(api, [{ type: 'form', name: 'form.csv', csvData: 'F' }]);
    await ctx._renderImportPreview();
    assert.deepStrictEqual(calls, ['/import/batch', '/import/csv'], '[CR-N2] 404: per-file fallback');
    assert.ok(!box.innerHTML.includes('Route not found'), '[CR-N2] 404: batch error not shown');
    assert.ok(box.innerHTML.includes('3 to add'), '[CR-N2] 404: per-file counts shown');
  }
  // A real validation 4xx from the batch call stays on the cards (no fallback).
  {
    const calls = [];
    const api = (p) => {
      if (p === '/settings') return Promise.resolve({});
      calls.push(p);
      return Promise.reject(Object.assign(new Error('files: too many'), { status: 400 }));
    };
    const { ctx, box } = sandbox(api, [{ type: 'form', name: 'form.csv', csvData: 'F' }]);
    await ctx._renderImportPreview();
    assert.deepStrictEqual(calls, ['/import/batch'], '400: no fallback');
    assert.ok(box.innerHTML.includes('files: too many'), '400: message shown');
  }
  // C11 UX 1: Ticket orphans with the Form in the same batch -> no "Import the Form file first".
  {
    const t = { created: 2, updated: 1, skipped: 0, errors: [], warnings: [] };
    const api = (p) => Promise.resolve(p === '/settings' ? {} : { dryRun: true, results: [{ type: 'form', result: { created: 1, updated: 0, skipped: 0, errors: [], warnings: [] } }, { type: 'tickets', result: t }] });
    const { ctx, box } = sandbox(api, [{ type: 'form', name: 'form.csv', csvData: 'F' }, { type: 'tickets', name: 't.csv', csvData: 'T' }]);
    await ctx._renderImportPreview();
    assert.ok(!box.innerHTML.includes('Import the <b>Form</b> file first'), 'form in batch: no import-Form-first advice');
    assert.ok(box.innerHTML.includes('Check the names in the Ticket List against the Form'), 'form in batch: spelling advice');
  }
  // UX 2: the needs-review "kept" group (and its block) render open, listing the names.
  {
    const { ctx } = sandbox(() => Promise.resolve({}), []);
    const html = ctx._warnGroupHtml({ warnings: [
      { code: 'absent-kept-needs-review', row: 0, message: 'Bobby Builder (Victory) is no longer in this file' },
      { code: 'unknown-grade', row: 3, message: 'grade x' },
    ] });
    const opens = (html.match(/<details[^>]*\bopen\b/g) || []).length;
    assert.strictEqual(opens, 0, 'W0.3: the kept group is collapsed');
    assert.ok(html.includes('Bobby Builder'), 'needs-review: name listed');
    assert.strictEqual(html.split('cancel them under Registration cancels').length, 2, 'W0.4: header sentence once');
    const plain = ctx._warnGroupHtml({ warnings: [{ code: 'unknown-grade', row: 3, message: 'grade x' }] });
    assert.ok(!/<details[^>]*\bopen\b/.test(plain), 'review-only block stays collapsed');
  }
  // W0.3: deletes on their own red line, open; button names the action; red + sheet at the limit.
  const names = (n) => Array.from({ length: n }, (_, i) => ({ code: 'absent-will-delete', row: 0, message: 'Mia Lane' + i + ' (Victory Church) is no longer in this file and will be DELETED' }));
  {
    const f = { created: 2, updated: 0, skipped: 0, deleted: 2, deleteConfirmRequired: false, campTotal: 59, errors: [], warnings: names(2) };
    const api = (p) => Promise.resolve(p === '/settings' ? {} : { dryRun: true, results: [{ type: 'form', result: f }] });
    const { ctx, box } = sandbox(api, [{ type: 'form', name: 'form.csv', csvData: 'F' }]);
    await ctx._renderImportPreview();
    assert.ok(box.innerHTML.includes('Import and delete 2 people'), 'delete: button names the count');
    assert.ok(!box.innerHTML.includes('btn red'), 'delete under limit: not red');
    assert.ok(box.innerHTML.includes('2 people will be removed'), 'delete: own line');
    assert.ok(/<details open/.test(box.innerHTML), 'delete: list open');
    assert.ok(box.innerHTML.includes('Mia Lane0 · Victory Church'), 'delete: short row names');
  }
  {
    const f = { created: 2, updated: 0, skipped: 0, deleted: 33, deleteConfirmRequired: true, campTotal: 59, errors: [], warnings: names(33) };
    const posts = [];
    const api = (p, o) => { if (p === '/settings') return Promise.resolve({}); if (p === '/import/batch') return Promise.resolve({ dryRun: true, results: [{ type: 'form', result: f }] }); posts.push(o.body); return Promise.resolve({ created: 2, updated: 0, skipped: 0, deleted: 33, errors: [], warnings: [] }); };
    const { ctx, box } = sandbox(api, [{ type: 'form', name: 'form.csv', csvData: 'F' }]);
    await ctx._renderImportPreview();
    assert.ok(/class="btn red"[^>]*>Delete 33 and import/.test(box.innerHTML), 'over limit: red Delete 33 and import');
    sheetAnswer = false; await ctx._confirmImport();
    assert.strictEqual(posts.length, 0, 'sheet cancelled: nothing sent');
    assert.strictEqual(ctxSheets[0].title, 'Delete 33 people?', 'sheet title');
    assert.ok(ctxSheets[0].body.includes('This file has 2 people. The camp has 59.'), 'sheet body');
    sheetAnswer = true; await ctx._renderImportPreview(); await ctx._confirmImport();
    assert.strictEqual(posts.length, 1, 'sheet confirmed: sent');
    assert.strictEqual(posts[0].confirmDeletes, 33, 'confirmDeletes = previewed count');
  }
  {
    const f = { created: 1, updated: 0, skipped: 0, deleted: 0, deleteConfirmRequired: false, campTotal: 5, errors: [], warnings: [] };
    const posts = [];
    const api = (p, o) => { if (p === '/settings') return Promise.resolve({}); if (p === '/import/batch') return Promise.resolve({ dryRun: true, results: [{ type: 'form', result: f }] }); posts.push(o.body); return Promise.resolve(f); };
    const { ctx } = sandbox(api, [{ type: 'form', name: 'form.csv', csvData: 'F' }]);
    await ctx._renderImportPreview(); await ctx._confirmImport();
    assert.strictEqual(posts[0].confirmDeletes, 0, 'Form commit always sends confirmDeletes, even 0');
  }
  // S9: a committed import refreshes the allocation cards beside the stamps (B9).
  {
    const f = { created: 1, updated: 0, skipped: 0, deleted: 0, deleteConfirmRequired: false, campTotal: 5, errors: [], warnings: [] };
    const api = (p, o) => { if (p === '/settings') return Promise.resolve({}); if (p === '/import/batch') return Promise.resolve({ dryRun: true, results: [{ type: 'form', result: f }] }); return Promise.resolve(f); };
    const { ctx } = sandbox(api, [{ type: 'form', name: 'form.csv', csvData: 'F' }]);
    await ctx._renderImportPreview(); await ctx._confirmImport();
    assert.strictEqual(ctx.allocCalls, 1, 'commit success calls _loadAllocation');
  }
  // S13/K1: phantom-church copy says what creating does and that the import is the next step; plural logic kept.
  for (const [names, head] of [[['East Church'], '1 unrecognised church in the Form file'], [['East Church', 'West Church'], '2 unrecognised churches in the Form file']]) {
    const f = { created: 1, updated: 0, skipped: 0, deleted: 0, errors: [], warnings: [], phantomChurches: names };
    const api = (p) => Promise.resolve(p === '/settings' ? {} : { dryRun: true, results: [{ type: 'form', result: f }] });
    const { ctx, box } = sandbox(api, [{ type: 'form', name: 'form.csv', csvData: 'F' }]);
    await ctx._renderImportPreview();
    assert.ok(box.innerHTML.includes(head + '. Set the zone and username base, then create them. Creating saves the churches and their logins now; the import is the next step.'), 'phantom copy: ' + box.innerHTML.slice(0, 300));
  }
  // S9: any /import write also clears the cached /settings (so Last exported / imported stamps re-read); other branches untouched.
  {
    const src = SRC.slice(SRC.indexOf('const Cache=(()=>'), SRC.indexOf('})();', SRC.indexOf('const Cache=(()=>')) + 5) + extract('function _invalidate(');
    const c = {}; vm.createContext(c); vm.runInContext(src, c);
    const has = (k) => vm.runInContext('Cache.get(' + JSON.stringify(k) + ')', c) !== null;
    const seed = () => vm.runInContext("['/settings','/registrants','/checkin'].forEach(k=>Cache.set(k,{x:1}))", c);
    seed(); vm.runInContext("_invalidate('/import/csv')", c);
    assert.ok(!has('/settings') && !has('/registrants'), 'POST /import/csv clears /settings and /registrants');
    seed(); vm.runInContext("_invalidate('/checkin')", c);
    assert.ok(has('/settings'), '/checkin branch does not touch /settings');
  }
  // UX 3: all ticket orphans are near-miss spellings -> no "import the Form first" advice.
  {
    const { ctx } = sandbox(() => Promise.resolve({}), []);
    const near = ctx._importExtraLine('tickets', { created: 1, warnings: [{ code: 'ticket-possible-match' }] });
    assert.ok(!near.includes('Form'), 'possible match: no Form advice');
    const real = ctx._importExtraLine('tickets', { created: 2, warnings: [{ code: 'ticket-possible-match' }] });
    assert.ok(real.includes('Form'), 'plain orphan: Form advice kept');
  }
  console.log('All checks passed.');
})().catch((e) => { console.error(e); process.exit(1); });
