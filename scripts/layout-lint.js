// Layout lint (layout round, Dec 2026). Run inside the page by scripts/screenshot-run.js:
//   page.evaluate(layoutLint) -> [{ rule, sel, px, text }]
// Rules: overlap (a), wrap (b), gap (c), level (d), overflow (e), tight (f), midword (g). See docs/reference/spa-platform-lessons.md.
// The function must stay self-contained: Playwright serialises it into the page.
function layoutLint() {
  // Allow list: { rule, sel: RegExp source matched against the selector, why }. Keep each reason.
  const ALLOW = [
    { rule: 'overlap', sel: 'sr-only|visually-hidden', why: 'screen-reader text is clipped to 1px on purpose' },
    { rule: 'wrap', sel: '\\.vpdbg', why: 'camp-only: debug readout, off by default' },
    { rule: 'wrap', sel: '\\.pill\\.medsum', why: 'camp-only: the list medical summary wraps on purpose; medical text is never cut off' },
    { rule: 'wrap', sel: 'kv2\\.ct > span\\.k', why: 'camp-only: a long contact name wraps under itself rather than being cut; rule (d) still checks the number stays level with its first line' },
    { rule: 'tight', sel: 'wide-nav', why: 'camp-only: the desktop sidebar and the header are grid areas that meet by design' },
    { rule: 'level', sel: '\\.pcons', why: 'camp-only: the consents row holds two stacked consent lines, not a label/value pair' },
  ];
  const out = [];
  const W = window.innerWidth;
  const r0 = (n) => Math.round(n);
  const vis = (el) => {
    if (!el.getClientRects().length) return false;
    const d = el.closest('details:not([open])'); // a closed <details> keeps boxes for its hidden body
    if (d && !el.closest('summary')) return false;
    const cs = getComputedStyle(el);
    return cs.visibility !== 'hidden' && cs.opacity !== '0';
  };
  const sel = (el) => {
    const one = (e) => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + [...e.classList].slice(0, 3).map((c) => '.' + c).join('');
    const p = el.parentElement;
    const scr = el.closest('section.screen');
    return (scr && scr !== el && scr !== p ? '#' + scr.id + ' ' : '') + (p ? one(p) + ' > ' : '') + one(el);
  };
  const txt = (el) => (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40);
  const add = (rule, el, px, extra) => {
    const s = sel(el);
    if (ALLOW.some((a) => a.rule === rule && new RegExp(a.sel).test(s))) return;
    out.push({ rule, sel: s, px: r0(px), text: txt(el), ...(extra || {}) });
  };
  // fixed/sticky chrome (header, bottom nav, toast) overlays content by design
  const pinned = (el) => { for (let e = el; e; e = e.parentElement) { const p = getComputedStyle(e).position; if (p === 'fixed' || p === 'sticky') return true; } return false; };
  // text line boxes of an element: distinct line tops of its text nodes
  const lines = (el) => {
    const tops = [];
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      if (!n.textContent.trim() || !vis(n.parentElement)) continue; // e.g. a hidden tooltip bubble
      const rg = document.createRange(); rg.selectNodeContents(n);
      for (const r of rg.getClientRects()) if (r.width > 0 && !tops.some((t) => Math.abs(t.top - r.top) < r.height / 2)) tops.push({ top: r.top, mid: (r.top + r.bottom) / 2 });
    }
    return tops.sort((a, b) => a.top - b.top);
  };
  const all = [...document.querySelectorAll('body *')].filter((el) => !['SCRIPT', 'STYLE', 'TEMPLATE', 'svg', 'path', 'OPTION'].includes(el.tagName) && !el.closest('svg') && vis(el));

  // (e) horizontal overflow: the page scrolls sideways, or an element runs past the viewport (shown or cut off by an
  // overflow:hidden screen) or out of its card/row box. Content inside a sideways scroller (overflow-x auto/scroll) is fine.
  const se = document.scrollingElement;
  if (se.scrollWidth > se.clientWidth + 1) out.push({ rule: 'overflow', sel: 'document', px: se.scrollWidth - se.clientWidth, text: '' });
  const scroller = (el) => { for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) if (/auto|scroll/.test(getComputedStyle(a).overflowX)) return true; return false; };
  const over = new Set();
  for (const el of all) {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || pinned(el)) continue;
    let box = null; // the nearest ancestor drawn as a box: a border or a fill
    for (let a = el.parentElement; a && a !== document.body && !box; a = a.parentElement) {
      const c = getComputedStyle(a);
      if (parseFloat(c.borderRightWidth) > 0 || (c.backgroundColor !== 'rgba(0, 0, 0, 0)' && c.backgroundColor !== 'transparent')) box = a;
    }
    const past = Math.max(r.right - W, box ? r.right - box.getBoundingClientRect().right : 0);
    if (past <= 1 || scroller(el)) continue;
    over.add(el);
    if (!over.has(el.parentElement)) add('overflow', el, past); // report the outermost offender only
  }
  // text cut off mid-letter: a clipping box whose own text is wider than it, with no ellipsis
  for (const el of all) {
    const cs = getComputedStyle(el);
    if (cs.overflowX !== 'hidden' && cs.overflowX !== 'clip') continue;
    if (cs.textOverflow === 'ellipsis' || el.scrollWidth <= el.clientWidth + 1) continue;
    if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
    add('overflow', el, el.scrollWidth - el.clientWidth, { clip: 1 });
  }

  // (b) one-line labels that wrap
  const ONE_LINE = '.k, .pill, .chip, .tag, .btn, button, .tab, [role=tab], .lbl';
  for (const el of all) if (el.matches(ONE_LINE) && !pinned(el)) { const l = lines(el); if (l.length > 1) add('wrap', el, l[l.length - 1].top - l[0].top, { lines: l.length }); }

  // (d) key/value rows: the value's first line level with the label's first line
  for (const row of all) if (row.matches('.kv2, .fa-alert .row')) {
    const k = row.querySelector(":scope > .k, :scope > .tag") || row.firstElementChild, v = row.querySelector(":scope > .v, :scope > .b") || row.lastElementChild;
    if (!k || !v || k === v || !vis(k) || !vis(v)) continue;
    const lk = lines(k)[0], lv = lines(v)[0];
    if (lk && lv && Math.abs(lk.mid - lv.mid) > 4) add('level', row, Math.abs(lk.mid - lv.mid));
  }

  // (c) gap of 24 px or more between stacked siblings inside a card
  for (const box of all) {
    if (!box.closest('.card, .fa-alert') || pinned(box)) continue;
    // a closed <details> is one block as tall as its summary (vis() skips it, so it used to vanish and the rows above it read as a gap)
    const closed = (c) => c.matches('details:not([open])') && c.querySelector(':scope > summary');
    const rect = (c) => (closed(c) || c).getBoundingClientRect();
    const kids = [...box.children].filter((c) => (vis(c) || (closed(c) && vis(closed(c)))) && rect(c).height > 0 && getComputedStyle(c).position !== 'absolute');
    for (let i = 1; i < kids.length; i++) {
      let a = rect(kids[i - 1]); const b = rect(kids[i]);
      // loose text between the two siblings is content too: measure from the bottom of its last line
      for (let n = kids[i].previousSibling; n && n !== kids[i - 1]; n = n.previousSibling) {
        if (n.nodeType !== 3 || !n.textContent.trim()) continue;
        const rg = document.createRange(); rg.selectNodeContents(n); const t = rg.getBoundingClientRect();
        if (t.height > 0) { a = { top: a.top, bottom: Math.max(a.bottom, t.bottom) }; break; }
      }
      if (b.top >= a.bottom - 1 && b.top - a.bottom >= 24) add('gap', kids[i], b.top - a.bottom);
    }
  }

  // (a) overlap: atoms (controls and text holders) whose boxes cross, neither containing the other.
  // ponytail: O(n^2) over atoms of the page; fine at a few hundred, bucket by row if a screen gets huge.
  const atoms = all.filter((el) => !pinned(el) && (el.matches('button, a, input, select, textarea, img, .pill, .chip, .tag, .k, .v') || [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())))
    .map((el) => ({ el, rs: [...el.getClientRects()].filter((r) => r.width > 2 && r.height > 2) })).filter((a) => a.rs.length);
  // inline text that breaks across lines has one rect per line; its bounding box would "overlap" its neighbours
  const cross = (P, Q) => { let best = 0; for (const a of P) for (const b of Q) { const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left), oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top); if (ox > 2 && oy > 2) best = Math.max(best, Math.min(ox, oy)); } return best; };
  for (let i = 0; i < atoms.length; i++) for (let j = i + 1; j < atoms.length; j++) {
    const A = atoms[i], B = atoms[j];
    if (A.el.contains(B.el) || B.el.contains(A.el)) continue;
    const px = cross(A.rs, B.rs);
    if (px) add('overlap', B.el, px, { with: sel(A.el) });
  }

  // (f) tight: two stacked boxes (each with a border or a fill) under 4 px apart, touching included. Rows of the same
  // kind (same tag and first class, or class-less siblings) are a joined list, and table parts are joined by design; both are skipped.
  const boxed = (el) => { const c = getComputedStyle(el); return parseFloat(c.borderTopWidth) > 0 || parseFloat(c.borderBottomWidth) > 0 || (c.backgroundColor !== 'rgba(0, 0, 0, 0)' && c.backgroundColor !== 'transparent'); };
  const boxes = all.filter((el) => !pinned(el) && !/^(TR|TD|TH|TBODY|THEAD)$/.test(el.tagName) && el.getBoundingClientRect().height > 8 && boxed(el)).map((el) => ({ el, r: el.getBoundingClientRect() }));
  for (const B of boxes) for (const A of boxes) {
    if (A === B || A.el.contains(B.el) || B.el.contains(A.el)) continue;
    const g = B.r.top - A.r.bottom, ox = Math.min(A.r.right, B.r.right) - Math.max(A.r.left, B.r.left);
    if (g > -0.5 && g < 4 && ox > 8 && !(A.el.tagName === B.el.tagName && A.el.classList[0] === B.el.classList[0] && (A.el.classList[0] || A.el.parentElement === B.el.parentElement))) add('tight', B.el, g, { gap: +g.toFixed(2), with: sel(A.el) });
  }

  // (g) midword: a text line that breaks between two letters with no hyphen ("Bartholome / w")
  const LET = /\p{L}/u;
  for (const el of all) for (const n of el.childNodes) {
    if (n.nodeType !== 3 || n.textContent.trim().length < 2 || pinned(el)) continue;
    const rg = document.createRange(); rg.selectNodeContents(n);
    if (rg.getClientRects().length < 2) continue;
    const s = n.textContent; let prevTop = null;
    for (let i = 0; i < s.length; i++) {
      if (/\s/.test(s[i])) continue;
      rg.setStart(n, i); rg.setEnd(n, i + 1);
      const r = rg.getBoundingClientRect(); if (!r.height) continue;
      if (prevTop !== null && r.top > prevTop + r.height / 2 && LET.test(s[i]) && i > 0 && LET.test(s[i - 1])) { add('midword', el, 0, { at: s.slice(Math.max(0, i - 12), i) + '|' + s.slice(i, i + 8) }); break; }
      prevTop = r.top;
    }
  }
  return out;
}
module.exports = { layoutLint };
