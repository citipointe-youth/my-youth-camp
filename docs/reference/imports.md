> Moved out of CLAUDE.md on 2026-10-02. Migration numbers, test counts and `camp-vNNN` labels inside dated sections are as of that date — `supabase/migrations/` and `git log` are the source of truth.

# Reference: imports

> Moved out of CLAUDE.md on 2026-10-02. Dated headings may be wrong: trust `git log`.

## Phase C architecture round — 7 Nov 2026

Round folder `src/camp-arch-2026-11-07` (`build/c-*.md`). In-memory tests only; no SQL changed, no migration.

- **Preview = commit through a staging overlay** (I2, `src/services/import-store.ts`). The three importers have no `dryRun` branches: they read and write an `ImportStore` (people `findAll`/`saveMany`/`delete`, churches `findAll`/`save`, overrides `findAll`/`delete`). Each call runs on `stage(real)`, a buffered overlay; a dry run discards it, a commit calls `flush()` (new churches, then one people `saveMany`, then person deletes, then override deletes; not atomic; the dashboard cache is flushed by the container's wrapped repos, the stage itself knows nothing of it). A new church is staged in the preview too, so `church-would-be-created` now comes once per church (was once per row); the commit still says `church-created`. `phantomChurches`/`churchesCreated` and every warning code are unchanged (`import-preview-parity.test.ts`).
- **Field ownership is one table** (I1, `src/services/field-ownership.ts`). `OWNERSHIP` names, per Person field, which importer may write it and how: `write` (non-blank overwrites, blank keeps), `write-blank` (always lands; the importer leaves the key out when the cell says nothing, e.g. a blank School Grade), `seed-only` (lands only when the stored value is null: the Form for `registrationType`, `registrationCost`, `discountCode`, `accommodationKind(+Raw)`, B-16; the stored kind is the raw column). A person created earlier in the same file is exempt from seed-only, so a later duplicate submission still wins. `applyRow(importer, existing, rowValues, {createdThisRun})` replaces the Form update literal and `mergeOwnedFields`; an importer writing a field it does not own throws. Creates are unchanged. No behaviour change (`import-field-rules.characterisation.test.ts`, `field-ownership.test.ts`). The `needsReview` latch is unchanged (PLANNED-IMPROVEMENTS).
- **One matcher that says how it matched** (I3, `person-matching.ts`). `findPersonMatch` returns `matched` (`via: 'exact' | 'exact+phone'`), `no_match` (`not_found` / `ambiguous` + candidates) or `possible` (a fuzzy, edit distance ≤2, single candidate + `distance`). `possible` is never `matched`, so the Ticket import's A-4 orphan + `ticket-possible-match` and the Invoice billing-name tier's `invoice-unmatched` + "possible match" (IA OQ-4) are now the only things a near-miss can do. The two phone rules are one `resolvePool(pool, phone, rule)`: `pool-of-one-wins` (Ticket/Invoice, cross-church) and `phone-must-agree` (the Form's in-church pool, was `pickMatch`). Name normalisation still differs by scope (OQ-57). An orphan from an ambiguous name keeps `unmatched-orphan-created`; its message and `needsReviewReason` now say "N people share or nearly share this name" instead of "No matching person found". The offline sheet's own twin rule (B-4) is unchanged and stays with P1+I4.
- **One Invoice apply step** (I5). Both Invoice passes (single and shared) call `applyShare` (accumulate across invoices, ledger, `multiple-invoices-summed`, owned money fields via I1) then `commit` (`applyRow` + `updatedAt` + touched + updated count) in `invoice-import.service.ts`. The "Still needed" rule is `paymentStanding` in `src/services/payment-standing.ts`, sent on `RegistrantDto` only (see budget-money.md).
- **`POST /import/batch` is preview only** (IA OQ-22). Body `{files:[{type:'form'|'tickets'|'invoices', csvData}], updateExisting?}`, 1-3 files run in the order given over one overlay; returns `{dryRun:true, results:[{type, result} | {type, error}]}`. A file the per-file endpoint would refuse (4xx) is reported as that file's `error` and the next files still preview. Needs `import:run`; never stamps `*ImportedAt`. The SPA preview makes this one call (the old "Matches finalise after the Form import runs first" line is gone: Ticket/Invoice counts are now real); Confirm still makes the three per-file POSTs, Form first. The three per-file endpoints and the 11.1 console are unchanged. Timed (`import-batch-timing.test.ts`, in-memory): 1,425 Form + Ticket + Invoice rows previews in under 1 s on an empty DB and on a populated one (budget asserted at 10 s; Supabase adds one `findAll` per table, since the overlay reads each repo once).

## Phase B architecture round — `camp-v152` — 7 Nov 2026

Round folder `src/camp-arch-2026-11-07` (`build/b-*.md`, `build/phase-b-merge.md`). Tests are in-memory plus vm harnesses; the new Supabase SQL was checked with read-only SELECTs on production (`build/phase-b-merge.md`). No migration.

- **The Form is seed-only for Ticket/Invoice-owned fields** (B-16). On a person that existed before the file, `registrationType`, `registrationCost`, `discountCode`, `accommodationKind` and `accommodationKindRaw` are written only when the stored value is null (stored kind = `accommodationKindRaw` when set). A Form-only re-import no longer overwrites a ticket type, cost, code or kind, so a `confirmed` kind stays correct. For a person created earlier in the same file, a later duplicate submission still wins field by field. A church accommodation override added later is re-applied by the Ticket import, not by a Form-only re-import (IA OQ-6).
- **A church zone edit moves its people's `zone` straight away** (B-15). `updateChurch` re-stamps `churchName` and `zone` on every attached person in one plain `saveMany` when either changed, so zone-leader access follows without waiting for a Form re-import, and presence is never reverted.

## Phase A architecture round — `camp-v151` — 7 Nov 2026

Round folder `src/camp-arch-2026-11-07` (`ITEMS.md`, `RULINGS.md`, `build/*.md`). Tests are in-memory only; the Supabase adapter was checked by reading the code. No migration.

- **Consents are tri-state on a Form re-import** (A-1, `buildConsents` in `import.service.ts`). A blank cell keeps the earlier value and its timestamp; an explicit No revokes; for a new person a blank still means not granted. **A missing consent column is a hard stop**: 400 `Consent column missing from this file: "<names>". Import stopped — check the Elvanto export includes every consent question.`, on dry run and commit, before anything is read or written (`formImportedAt` untouched). The SPA preview then shows no "Confirm & import", only "Nothing was imported. Fix the file in Elvanto, export it again, then choose it again." and Cancel (`scripts/import-preview-harness.js`). The column names are `CONSENT_COLUMNS` in `elvanto-mapping.ts`. If an Elvanto export ever drops or renames a consent column, the 11.1 daily camp job fails loudly; that is intended (ruling Q3).
- **Form delete guard** (W0.2, round 2026-12-06). A Form commit (`dryRun: false`) that would delete `deleteLimit` or more people, where `deleteLimit = max(1, min(20, ceil(campTotal/4)))` and `campTotal` = people in the store before the import, not cancelled, is refused unless the body carries `confirmDeletes` equal to the count. A sent `confirmDeletes` that does not match is refused too, also under the limit (stale preview). Refusal: HTTP 409 `{code: "import-delete-confirm-required", message, details: {deleted, limit, campTotal}}`; thrown before any stage write, so nothing is written and `formImportedAt` is not stamped. Dry run is never refused. The Form result gains `deleteConfirmRequired`, `deleteLimit`, `campTotal` (preview and commit alike). Ticket and invoice files never delete, so are not guarded. The 11.1 console never sends `confirmDeletes`: an over-limit daily import fails and emails, and someone imports by hand in the app (the preview shows the red delete line and the confirm sheet); the console needs no change.
- **Ticket, invoice and payment holders survive the Form absent-delete** (A-Q12). An absent person with any of `ticketNumber`, `invoiceNumber`, a non-empty `invoiceNumbers`, `amountPaid`, `discountAmount`, `feesAmount` or `taxAmount` (`!= null`, so a recorded 0 counts) is not deleted and keeps their overrides. Each gets an `absent-kept-needs-review` warning (severity review, not capped; the message is one short row, "Name · Church", since W0.4: the sentence and the place to act, Data Import > Registration cancels, are the group header in the SPA) and is counted in `retained`; nothing is written to the person. The SPA renders that group collapsed (W0.3: the people who will be deleted open instead, on their own red line, `_deleteListHtml`); `_WARN_OPEN_CODES` is now empty. The preview button names the action ("Import: add 2, update 0", "Import and delete 2 people", red "Delete 33 and import" with a confirm sheet at or over the limit) and the Form commit always sends `confirmDeletes` = the previewed count. Form-owned `registrationCost`/`discountCode` do not protect. So a stale twin holding a ticket or invoice no longer collapses away: it shows as "kept, needs review" and is deleted by hand.
- **A fuzzy Ticket match is never applied** (A-4). A fuzzy (edit distance ≤2) match takes the orphan branch; the orphan's `needsReviewReason` gets ` (possible match: First Last (Church))`, and the row's one warning is `ticket-possible-match` (review), which replaces `unmatched-orphan-created` for that row and tells the admin to fix the name in the Ticket List and import again (Gate A fix-up; no "edit distance" in the text). The SPA Ticket line then points at the spelling warnings instead of "Import the Form file first" when every orphan is a near-miss. A re-run exact-matches the orphan, so there is no second orphan. `findPersonMatch` now says so with a `possible` status (I3).
- **A fuzzy billing-name match is unmatched** (IA OQ-4). The row goes down the critical `invoice-unmatched` path with ` — possible match: <name> (distance N)` and no money is applied. An exact billing-name match is unchanged.
- **Multi-row invoices merge onto this run's result** (A-7): the single-match path reads `touched.get(id)` first, so a later row with a blank total or code keeps the earlier row's values.
- **Two new warning codes**, `absent-kept-needs-review` and `ticket-possible-match`, in `import-warning.ts` and the SPA mirror (add, never rename). The 11.1 console `WARNING_CODES` table does not have them yet and shows a fallback label; that follow-up is in `docs/PLANNED-IMPROVEMENTS.md`.

- **The 11.1 console reads its dates from the app** (handover round, H-?3, S17). The console no longer keeps camp start/end dates: each camp run logs in with the camp login and reads `GET /settings` (`startDate`, `endDate`, `year`), and saves the last read in its own state as the only fallback. The daily import window is `startDate - IMPORT_LEAD_DAYS` to `endDate` (`IMPORT_LEAD_DAYS` = 90 in `public/index.html`, equal to the console's `CAMP_IMPORT_LEAD_DAYS`; keep it under about 120 because the console reads Elvanto's "Upcoming (4 Months)" events view). The Windows task now runs daily all year and the code gate is the window; a rejected camp login always fails loudly. Naming convention (spec section 4 decision 14, `docs/superpowers/specs/2026-12-10-handover-build.md`): form `YOUTH CAMP {year} |`, event `YOUTH CAMP {year} -`, matched case-insensitively as a substring with `{year}` filled from the app; any side form or event puts the camp name after its own words. The app API is unchanged.

## Import warnings are grouped and VISIBLE — `code` is an out-of-repo contract — `camp-v108` — 2026-09-04

Backend + SPA. **No schema or migration change** — next migration is still `0023`.
`npm run typecheck` clean, `npx vitest run` **1059 pass / 64 files** (was 1055/63; **+4**, **+1
file**), `node --check` OK on the SPA body (range **967–9859**, re-derived) and `sw.js`.
`sw.js` `camp-v107`→**`camp-v108`**.

### The screen had been throwing away every warning since the importers were written
All three import services have always returned `warnings: Array<{row, message}>`
(`import.service.ts:38`, `ticket-import.service.ts:42`, `invoice-import.service.ts:53`), and
`_renderImportPreview` rendered **only `r.errors`**. On a real 2026-09-02 run that silently
discarded **117 messages** (25 Form + 15 Ticket + 77 Invoice) — including the row-1 care-column
warning whose entire reason for existing (2026-08-04 (2d)) is to be *"visible in the dry-run
preview before anything is confirmed"*. It never was.

> ⚠️ **THE OWNER'S UPLOAD MACHINE POSTS TO THE API DIRECTLY AND WAS THE ONLY THING SEEING THESE.**
> A script on a separate PC posts the three CSVs to `/import/csv`, `/import/tickets`,
> `/import/invoices` and emails a per-file summary (`created=… errors=… warnings=…`). That is why
> the counts were known while the app showed nothing, and it is why the **response shape is a
> contract with a client that cannot be typechecked from this repo.**

### `ImportWarningCode` — add freely, NEVER rename
New `src/core/types/import-warning.ts`: `ImportWarning {row, message, code}`, the
`ImportWarningCode` union (**27 codes**), and `IMPORT_WARNING_META` (label + severity
`critical`/`review`/`info`) beside it, so adding a code without a label is a **type error**.
Every one of the 22 `warnings.push()` sites across the three services now supplies a `code`.
`message` stays free-text and may be reworded at will — **that is the whole point of the code**,
so nothing has to pattern-match the prose.

- ⚠️ **The three shared-invoice split outcomes get DISTINCT codes**
  (`shared-invoice-split-by-price` / `-residual` / `-equally`). Only `-equally` sets
  `needsReview`. The 2026-08-07 (2nd) entry turns entirely on being able to tell *"the split is
  too sensitive"* apart from *"why is this flagged"*, and until now nothing in the data could.
- **Adding a code is additive and safe for the script** — it reads `.length`. **Renaming one
  silently breaks its grouping**, with no error on either side. There is no test that can catch a
  rename (a test cannot know intent); the comment at the top of the file carries that rule.

### The guard test is source inspection, and it is proven to catch a regression
`src/services/import-warning-codes.test.ts` (4 tests) scrapes the three services: every
`warnings.push({…})` literal must contain a `code:` key, and every emitted code string must have
an `IMPORT_WARNING_META` entry. **Verified by reverting, not asserted:** deleting the `code:` line
from `ticket-import.service.ts`'s unknown-ticket-type warning fails the suite naming
`ticket-import.service.ts:163`.

- ⚠️ **The second scrape must strip `=== '…'` comparison operands first.** The invoice split
  assigns its code through a typed local, and the ternary's `split.method === 'ticket-price'`
  comparisons otherwise read as codes — the first version of this test failed on
  `'ticket-price'`/`'residual'`, which are split METHOD names, not warning codes.
- It also asserts `emitted.size >= 20`, so a regex that silently matches nothing cannot make the
  suite pass vacuously — the same too-weak-fixture failure as the `VAPID_ENV` `'pub'`/`'priv'`
  placeholders.

### SPA — collapsed, grouped by severity, and it must degrade rather than throw
`_warnGroupHtml(r)` + `IMPORT_WARN_LABELS` + `_warnMeta` render a `<details>` per file —
*"⚠ 77 warnings in 4 categories"* — containing one nested `<details>` per code
(*"70 · Matched by billing-contact name only"*), capped at `WARN_ROW_CAP` (25) rows per group.
Groups sort **critical → review → info**, then by count; the block auto-opens only when its worst
severity is `critical`. Wired into both the dry-run preview card and the post-confirm result, and
both now print a warnings count beside the errors count.

- ⚠️ **`IMPORT_WARN_LABELS` is a hand-kept DISPLAY MIRROR of `IMPORT_WARNING_META`, not a rule.**
  `public/index.html` has no build step so it cannot import the real one. An **unknown code
  degrades to a prettified version of the code string** rather than throwing or dropping the
  warning, so adding a server-side code without touching the SPA is safe — it just reads slightly
  worse. A 4th test flags any declared code missing a SPA label, as a nudge, not a correctness gate.
- This is deliberately **not** the fourth-copy-of-a-rule failure: the mirror carries labels and
  severities (presentation), never the decision about *when* a warning fires.

### Two things the numbers revealed, neither a bug
- **Invoice `updated` legitimately exceeds the file's row count** (481 rows → 560 updated). It
  counts distinct **people touched** (the `firstTouch` guard on the `touched` map), and one
  shared-invoice row touches several people — consistent with the measured 44 shared invoices over
  101 people.
- ⚠️ **AN UNMATCHED INVOICE IS INVISIBLE INSIDE THE APP, AND STILL IS.** It never creates a person
  (`Person.churchId` is non-nullable, the export has no church column), so it can carry no
  `needsReview` flag and cannot appear on the Data tab. `_confirmImport` counts it into the
  **"Review N flagged records"** button, which filters on `needsReview` — **so that portion of the
  count leads to a screen that cannot show it.** The same 1 unmatched invoice persisted across
  2026-09-01 and 09-02. It is now at least *named* in the preview (`invoice-unmatched`, severity
  `critical`), but reconciling it still has no in-app destination. Left as-is deliberately — the
  fix is a real screen, not a bigger warning.

## Override search-result buttons — `camp-v107` — 2026-09-04

The **Add** / **Change church** buttons in the three Data Import override cards' search results
were full-width. Cause is the trap already documented above `ovRow`: a bare `.btn` is
`display:block;width:100%`, and inside a `.rowsb` flex row that `width:100%` becomes the item's
**flex-basis**, so the button eats the row and wraps each name/church onto three lines on a phone.
Fix (the same one `ovRow`'s Undo button already carried): `class="btn ghost sm"` +
`style="flex:0 0 auto;min-width:…"` on the button, `style="flex:1;min-width:0"` on the text block.
Applied in `_renderOvSearch`, `_renderIndivSearch`, `_renderCrSearch`.

**Rule: every button placed inside a `.rowsb` must be `.btn … sm` with `flex:0 0 auto` (or carry
an explicit `width:auto`).** Grep `class="btn` near `rowsb` before adding a new one.

## 86 stale "needs review" flags cleared — a DATA operation, no code change — 2026-08-07 (2nd)

Owner: *"the data import review is slightly too sensitive… if it calculates someone's amount from
an invoice and it matches a ticket price that has more than 15 entries, it's good."* **Measured
against prod first, and the premise no longer held: there was nothing left to loosen.** No code
change — no `invoice-split.ts`, no importer, no schema, no `sw.js` bump. One `UPDATE`.

### The flags were RESIDUE, not sensitivity — and the distinction is the whole entry

88 people were flagged. All 86 of the shared-invoice ones already held **correct** per-person
costs — every value exactly $150 or $190, including the mixed `190 + 190 + 150` family on invoice
`022439` that was the $176.67/$176.67/$176.66 case in the 2026-08-04 (4th) section. The camp has
exactly two prices (`Classroom Accommodation` $190 × 201, `EARLY BIRD | Tent Accomodation`
$150 × 113), and of the 86: **0 missing a ticket type, 0 missing a cost, 0 with an odd cost, 86/86
with a `confirmed` `accommodationKind`.**

> ⚠️ **A PRICED TICKET TYPE MEANS BRANCH 1 OF `resolveInvoiceSplit`, WHICH NEVER FLAGS.** So every
> one of those 86 would resolve clean on a re-import — they were the tail of the 2026-08-04 (2b)
> ordering bug, whose money was repaired while `needs_review` was not, exactly as `debug.md` says
> ("no code change rewrites stored data"). Camp-wide check: **44 shared invoices, 101 people, and
> all 44 have every person on a priced type.** There is no flagged split left that the current
> rules would flag.

**The proposed ">15 entries" threshold was therefore NOT built, deliberately.** With a two-price
catalogue where both prices have 100+ holders, it accepts no decomposition the current code
rejects and rejects none it accepts — dead code with a maintenance cost. ⚠️ It also **cannot** be
allowed to silence the one-tent-one-classroom case: both prices there are well-established, so a
popularity rule would accept an arbitrary one of the two assignments, which is the
reconciles-perfectly-but-wrong number that case exists to catch. If a third ticket type ever makes
the catalogue $150/$170/$190, revisit it as a *guard* ("distrust a lone decomposition leaning on a
thin-sample price"), never as "accept more".

### What was actually done
`update people set needs_review=false, needs_review_reason=null, updated_at=now() where
needs_review and needs_review_reason ilike '%split equally%'` → **86 rows.** No money column
touched. The 86 ids were captured before the write.

**2 flags remain and are legitimate, left alone on purpose** — one *Multiple active tickets (2)*
(ticket #31489) and one *Multiple invoices (2) — amounts were summed*. Those are the duplicate
detectors in `ticket-import.service.ts:235` / `invoice-import.service.ts:422`, not the split, and
they are the two rows genuinely worth a human look.

⚠️ **A bulk "mark all as reviewed" button was designed and NOT built** (owner's call, after the
measurement). Scope was to be the currently-filtered rows, gated `import:run` (admin + director),
sending explicit ids rather than a filter spec — *do not* re-implement the Data tab's filter
predicate server-side, that is the fourth-copy-of-a-rule failure. Revisit only if another batch
of flags ever appears; single flags are fine through the existing per-row modal.

### The four things that set the flag (nobody could find this list before)
`ticket-import.service.ts:288` unmatched ticket row → flagged orphan · `:235` 2+ active tickets ·
`invoice-import.service.ts:422` 2+ invoices · `:526` unresolvable shared invoice. **Only the last
is the auto-split** — the other three flag no matter how clean the numbers are, which is why "the
split is too sensitive" and "why is this flagged" are usually different questions.

## 🔴 `GET /import/allocations` had been 500ing for a MONTH + the allocation cards — 2026-08-01

Started as an owner request to collapse the Data Import cards; the follow-up report ("I still can't
see Designated from OTHER, and the screen doesn't update when I confirm an allocation") uncovered
two real defects underneath it. `npm run typecheck` clean, `npx vitest run` **870 pass / 56 files**
(was 866/55; **+4**), `node --check` OK on the SPA body + `sw.js`. `sw.js` `camp-v79`→**`camp-v81`**
(v80 the collapse, v81 the two fixes). **No schema or migration change.**

### 1 — 🔴 A TYPE CAST THAT WAS A LIE 500'd THE ENDPOINT FROM THE DAY IT SHIPPED
`supabase.allocation-override.ts`'s mapper read `createdAt: r['created_at'] as string`. **postgres.js
returns `timestamptz` as a `Date`**, so that cast compiled clean and handed the service a Date;
`listOverrides`' `b.updatedAt.localeCompare(a.updatedAt)` then threw
**`localeCompare is not a function`** on *every* call. Confirmed in the Vercel runtime logs — 11 of
11 calls in a 40-minute window returned **500**, on a feature live since **2026-07-03**.

> ⚠️ **THE SPA HID IT PERFECTLY.** `api('/import/allocations').catch(() => [])` turned a 500 into an
> empty array, so the screen rendered "Church overrides (0)" and — because `cardC` is gated on
> `designated.length` — **no Designated-from-OTHER card at all**. That is indistinguishable from
> "nothing has been allocated yet", which is why nobody reported it for a month. `_loadAllocation`
> now collects failures in `_allocErrs` and `_renderAllocCards` prints them above the cards. **Keep
> the catches** (one dead endpoint must not blank the screen) **but never discard the reason again.**

Fixed with `toISO()` in the mapper, matching what **every other repo in that folder already did**
(`(r['x'] as Date).toISOString()`) — this was the only one that cast instead of converting.
**A timestamp column must be CONVERTED at the mapper, never cast.** The mapper is now exported as
`toAllocationOverride` (the `toIncident`/`toNote` convention) with
`supabase.allocation-override.mapper.test.ts` beside it.

> ⚠️ **The test fixture MUST use real `Date` objects.** A fixture of ISO strings passes against the
> broken mapper and proves nothing — the same too-weak-fixture failure as the `VAPID_ENV`
> `'pub'`/`'priv'` placeholders. **Verified, not assumed:** reverting the mapper makes 2 of the 4
> tests fail with the exact production `TypeError`.

### 2 — Allocating someone didn't update the screen (30s client cache)
`allocatePerson`/`confirmOverride`/`undoOverride` all called `_invalidate('/registrants')`, which
does **not** match the `path.startsWith('/import')` branch — so `/import/unallocated` and
`/import/allocations` were never dropped from the SPA's 30s GET cache, and the `_loadAllocation()`
immediately after re-rendered the **pre-allocation** arrays. The write had genuinely succeeded (the
DB rows were there); only the screen was stale. All three now call `_invalidate('/import/…')`, and
that branch's `Cache.del` list gained `'/import'`.

⚠️ Standing rule this is the second instance of: **a write must invalidate the collection keys the
screen re-reads, and `_invalidate` matches on PREFIX** — passing a path that lands in the wrong
branch fails silently and looks like "the save didn't work".

### 3 — The cards themselves (the original request)
**Unallocated registrants**, **Church overrides** and **Designated from "OTHER"** are now all
`<details>` with **no `open` attribute**, count in the `<summary>`. Item 8 (2026-07-31) collapsed
only the third; this finishes it, so the CSV upload card stops being pushed off the fold.
**Do not add `open` to any of the three.**

**Unallocated registrants**, **Church overrides** and **Designated from "OTHER"** are now all
`<details>` with **no `open` attribute**. The count moved into each `<summary>`, so "is there
anything to do here?" is still answerable without expanding anything, and the CSV upload card —
the screen's actual primary job — stops being pushed off the fold by them. Item 8 (2026-07-31)
collapsed only the third one; this finishes the job. **Do not add `open` to any of the three.**

> ⚠️ **The "Override a church allocation" search input lives INSIDE cardB's `<details>`.** That is
> safe — a closed `<details>` keeps its children in the DOM, and `_renderOvSearch` null-guards
> `#ovSearchResults` — but do not move the search out of the disclosure on the assumption a
> collapsed card is unreachable. Same for the per-person church `<select>` (`#alloc_<id>`) that
> `allocatePerson` reads out of cardA.

**Where these cards live**, since this cost a round trip: **`RENDER.import`** — admin console →
**Data Import** tile, or the pre-camp bottom-nav Data Import tab. **Not** Admin → Settings, **not**
Records & Export.

> **Debugging lesson: the DB said the feature was fine and it was not.** Querying
> `allocation_overrides` over MCP showed 6 healthy rows with `kind='unallocated'`, and reading the
> SPA showed correct render logic — so the first two rounds of diagnosis concluded "this should be
> working". **The MCP SQL tool serialises timestamps to strings, which is exactly the difference
> that was breaking production.** What settled it in one call was
> `get_runtime_logs(query='/import/allocations')`. **Reach for the runtime logs before re-reading
> code that looks correct.**

## Multi-source CSV import (Form / Ticket List / Invoice) — deployed 2026-07-02

Elvanto now exports three separate CSVs instead of one manually-merged file. Full design at
`docs/superpowers/specs/2026-07-02-multi-source-import-design.md`. **Column headers were
corrected against a real sample** (`Sample Data New/` sibling folder, 2026-07-02) after initial
implementation — real Ticket List headers are `Event Occurrence information` (not `Event
Occurrence`) and `Invoice Payment Status` (not `Payment Status`); real Invoice/Billing Contacts
headers are plain `First Name`/`Last Name` (not `Billing First Name`), `Fees Paid` (not `Fees`),
`Total Tax` (not `Tax`). Ticket List also has a `Ticket Status` column not anticipated at design
time — a ticket whose status isn't `Active` (case-insensitive) is now skipped with a warning
rather than treated as confirmed accommodation truth (e.g. a cancelled/refunded ticket). All of
this is covered by `src/services/multi-source-import.integration.test.ts`, which runs sample
files modelled on a real export end-to-end through all three importers in sequence and asserts the
final state — including that the Invoice file's billing contact is often a **parent**, not the
registrant (e.g. an invoice billed to "Robin Thompson" covering attendee "Ivy Thompson"),
which is exactly why invoice-number matching is tier 1 and billing-name matching is only a
fallback. The multi-alias `field(row, ...)` pattern made all of these corrections low-risk,
additive changes — no matching/merge logic needed to change.

- **Three backend services, one shared core.** `src/services/import.service.ts` (existing, Form —
  `POST /import/csv`, unchanged behaviour except the blank-clobber fix below) stays the
  authoritative full-roster import (church-scoped matching, **still deletes anyone absent from the
  file**, except ticket/invoice/payment holders since 2026-11-07). Two new sibling services, mirroring the existing `church-import.service.ts` pattern:
  `src/services/ticket-import.service.ts` (`POST /import/tickets`) and
  `src/services/invoice-import.service.ts` (`POST /import/invoices`) — **neither ever deletes**.
  All three share `src/services/person-matching.ts` (NEW): `findPersonMatch` (cross-church name
  index, exact-then-bounded-Levenshtein-≤2 fuzzy fallback, only auto-matches a single unambiguous
  candidate; since 2026-11-07 Ticket and Invoice never apply a fuzzy match; since I3 it returns `matched`/`no_match`/`possible`) and `mergeOwnedFields` (a field only overwrites if the incoming value is non-blank —
  the same primitive that fixed the Form-import bug below; replaced 2026-11-07 by `applyRow` in `field-ownership.ts`, I1).
- **Field ownership, enforced structurally (not by convention):** Form owns grade/gender/medical/
  dietary. Ticket List owns `accommodationKind` (+ NEW `accommodationKindConfidence:
  'guessed'|'confirmed'|null` — Ticket List always sets `'confirmed'`, unconditional overwrite,
  unless `Church.accommodationOverride` applies, which still wins and is also `'confirmed'`), NEW
  `ticketNumber`, NEW `invoiceNumber`, `paymentStatus` (since 2026-11-04 it keeps `free` and `refunded` as well as `paid`/`deposit`/`unpaid`; `payment_status` is plain text, no migration, existing rows change at the next Ticket import). Invoice owns `registrationCost` (reused as
  "ticket total"), `discountCode` (reused), NEW `discountAmount`/`amountPaid`/`feesAmount`/
  `taxAmount`, and may **guess** `accommodationKind` (`confidence:'guessed'`, never overwrites a
  `'confirmed'` value) by exact-cents-matching the invoice total against a price→type table built
  **dynamically every run** from already-confirmed Ticket-List people this season (requires ≥3
  confirmed samples at that exact price AND a ≥90% kind-majority before trusting it).
- **No confident match → orphan + flag, never silently discarded (Ticket List/Invoice only).**
  Ticket List creates a new `Person` with NEW `needsReview:true` + `needsReviewReason` (no
  `churchId` — verified this makes it invisible to church/zoneLeader RBAC scoping automatically,
  visible only to admin/director). **Invoice never creates a person** — `Person.churchId` is
  non-nullable and the Invoice export has no church field, so an unmatched invoice goes into the
  response's `unmatchedInvoices[]` for manual reconciliation instead of a fabricated record. An
  invoice matching >1 person (shared invoice number) withholds all `$`/accommodation fields for
  everyone in the group (can't attribute a shared total) but still applies a flat `discountCode`.
- **Form-import blank-clobber bug fixed:** `parseGender`/the update-merge branch previously reset
  a matched person's `gender` to `'other'` (and several other fields to blank) whenever the
  current CSV row's cell was empty — a real, live bug on ordinary Form re-imports, unrelated to
  the new sources. Blank cells now preserve the existing value on update; `'other'` remains the
  create-time default only. `zone` is deliberately still unconditional (it's church-derived, not
  CSV-derived — re-importing is how it stays in sync with the church record).
- **SPA:** one upload screen, a file picker that auto-detects Form/Ticket List/Invoice by headers
  (`_detectImportType`/`_IMPORT_SIGNATURES`; the old source selector was removed) reusing the existing dry-run→preview→confirm flow, parameterized by
  endpoint. Data tab (`RENDER.data`) gained a `needsReview` filter + column (`reviewCell`/
  `openReviewModal`/`_markReviewed` — PATCHes `needsReview:false`, no merge tool, manual
  reconciliation only) and an `Accommodation` column with an amber "Guessed" pill only on
  `confidence==='guessed'` (no badge for `'confirmed'`/`null`, matching the app's only-badge-the-
  exceptional-state convention).
- **Migration `017_ticket_invoice_import_fields.sql`** — 8 new nullable `people` columns (+
  `needs_review not null default false`); also fixed a **pre-existing, unrelated** bug where
  `PERSON_UPDATE_COLS` (Supabase `on conflict do update set` list) was missing `elvanto_meta`/
  `medicare_number`/`church_unlisted_note`, so those three fields silently never updated on save.

## Unallocated registrants & church-allocation overrides — implemented 2026-07-03 (branch)

Design: `docs/superpowers/specs/2026-07-03-unallocated-registrants-allocation-design.md`; plan:
`docs/superpowers/plans/2026-07-03-unallocated-registrants-allocation.md`. Backend + SPA + **migration
`020_allocation_overrides.sql`** (⚠ **apply to prod before/with deploy**). `sw.js` `camp-v17`→`camp-v18`.
`npm run typecheck` clean, `npm run test` = **431 pass**.

- **Unallocated sentinel church.** A registrant whose `Attendee's Church` is the exact literal
  `OTHER - please specify below` (or blank) is assigned `churchId = '__unallocated__'`
  (`UNALLOCATED_CHURCH_ID`, `churchName = 'Unallocated'`, `zone = ''`) instead of the old behaviour
  of auto-creating a junk church from that string. Constants + pure helpers live in
  `src/services/church-allocation.ts`. Sentinel people are RBAC-invisible to church/zone logins
  (scoped by churchId; `zone=''` keeps zoneLeaders out) and are excluded from accommodation grouping
  (`accommodation.service.ts` `occupants()` filters the sentinel). They surface as an "Unallocated"
  bucket in budget (informative, low priority).
- **Persistent overrides.** `AllocationOverride` (`src/core/entities/allocation-override.ts`, table
  `allocation_overrides`, repo trio + `container` wiring) records a MANUAL church allocation keyed by
  the person's name(+mobile) identity. The **Form importer** (`import.service.ts`) re-applies them at
  church-resolution time (`matchOverride`, before zone/accommodation are derived), so a manual
  allocation **wins over the CSV on every re-import**, survives the delete-absent sweep (never deleted
  or duplicated), and automatically inherits the assigned church's zone + accommodation override.
  Duplicate name+mobile → skipped with a warning (never mis-assigned). Overrides whose person withdrew
  (absent from a re-import) are pruned. Purged by reset/new-year (`admin.service.ts`).
- **API + RBAC.** New `allocation:manage` capability (**director + admin**). `allocation.service.ts` +
  `allocation.controller.ts`: `GET /import/unallocated`, `GET /import/allocations`,
  `POST /import/allocate {personId,churchId}` (upserts override + moves the person + applies the
  church accommodation override immediately, via the shared `accommodationKindForChurch` helper),
  `DELETE /import/allocations/:id` (reverts to sentinel, or to the form's named church for `override`
  kind). Allocation target = existing churches only.
- **SPA.** `RENDER.import` (Data Import screen) gained two cards below the upload: **"Unallocated
  registrants (N)"** (per-person church dropdown + Confirm) and **"Church overrides / forced
  allocations (N)"** (the tracked list with Undo + a name-search "Override a church allocation" control
  with a confirm modal). `_loadAllocation`/`_renderAllocCards`/`allocatePerson`/`overridePrompt`/
  `confirmOverride`/`undoOverride`; the SPA's `UNALLOCATED_ID` must match the backend constant.

