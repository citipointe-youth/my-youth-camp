# Camp handover build round: spec (10 Dec 2026)

Integration worktree `C:\Users\ThomasPC\wt\camp-handover-int`, branch `camp-handover` at origin/master `c72d605` (`camp-v162`).
Console repo (L4 only): `C:\Users\ThomasPC\OneDrive\Desktop\AIProjects\Project 11.1 - Elvanto Sync Console`, branch from **local `master`** (`13913423` today).

Governing inputs (final, never re-open): `C:\dev\camp-review\handover\RULINGS.md` (all 9 asks = A), `verdict.md` (B1-B12, K1-K15, §5),
`no-owner.md` (5 must-fixes), `DESIGN.md` (anti-goals), `b4-prod-check.md` (B4 is memory-mode only, done).
Every file:line below was re-checked at `c72d605`. Line numbers drift once a lane edits; each lane anchors on the **function name**.

## 0. Hard rules for every lane

- **Nothing touches the check-in tap or the offline queue.** No edit to `checkIn` / `transition` / `presence.ts`, `_doFetch`, `api()`,
  the queue drain, `_sessionNow`, `_windowClosed`, `_rosterView`, `_rosterClock`, `_ciLoadExtra` or the B-17 transient rules.
  Items that come close are flagged **NEAR-QUEUE** below, with the guard that keeps them clear.
- No new controls where deleting or reusing would do. The only new UI is the status panel (ruled, verdict §5) and one Home line (H-?9, ruled).
- No PII: tests, harnesses and screenshots use fictional seed names. Live is read-only (SELECT only) until ship.
- Verify per lane: `npm run typecheck`, `npm test`, `npm run harness` (camp); console: `node --check` on changed files and
  `node scripts/test.js camp` (never `node src/run-camp.js` or any other runner).
- `public/sw.js` `CACHE` is bumped **once**, by L5 at integration (`camp-v163`). No other lane edits that line.
- No migration in this round.
- **Ship order (whole round):** camp ship (all lanes, `camp-v163`) → console release → one line to the **"home server"** session (install, confirm the version,
  press **Update the camp schedule** once, then press **Camp dry run** once (nothing is written) and send back the `events matched: N distinct` line it logs;
  N must be 1, see S17 step 5) → H-?7 live roll-over by P1 with Thomas watching. The HOMESERVER camp task's 2026 EndBoundary has already passed,
  so nothing fires until that press; harmless off-season.
- **Demo seed dates are past** (`src/data/seed.ts:137-138`, `2026-07-01..04`). In memory mode, pre-camp Home shows S7's "Last camp ended…" and the panel shows
  Setup (a) until dates are set. The screenshot run and `practice-camp.md` set future camp dates first (Admin > Camp settings), except for the shots that show those two states.

## 1. Lanes and file ownership

| Lane | Items | Files it owns |
|---|---|---|
| **L1** arrived-people merge + Data Import screen | S1 B1, S2 B2, S4 B4, S9 B9, S12 B12, S13 K1 copy | `public/index.html` regions L1-a..L1-g; `src/repositories/in-memory/in-memory.repositories.ts`; `src/repositories/contract/person.contract.ts`; `scripts/accom-export-harness.js`, `scripts/import-preview-harness.js`, `scripts/l5-harness.js`, `scripts/qa-batch2-harness.js`, `scripts/person-screen-harness.js` (all owned outright: each one that extracts `_blueCardState` gets a fixed `localDateISO` stub; `qa-batch2` also runs `downloadAuditExport`/`downloadCsvExport`, see S9) |
| **L2** roll-over (`newYear`) + Home dates | S5 B5, S6 B6, S7 B7/H-?2 Home, S8 B8, S10 B10 | `src/services/admin.service.ts`; a new `src/services/new-year.handover.test.ts`; `public/index.html` regions L2-a, L2-b; `scripts/l2-nav-harness.js` |
| **L3** status panel + H-?4 + H-?9 + Retry-After | S3 B3/H-?5, S11 B11, S14 K8 copy, S15 H-?9, S16 status panel (H-?4 rows) | `public/index.html` regions L3-a..L3-d; `src/api/http/express-adapter.ts`; `src/api/http/express-adapter.test.ts`; `public/sw.js` **API_RE line only**; new `scripts/status-panel-harness.js` + its entry in `package.json` `harness` |
| **L4** console dates + naming (both repos) | S17 H-?3 | console: `src/my-youth-camp.js`, `src/run-camp.js`, `src/state.js`, `src/schedule.js`, `src/readiness.js`, `src/setup-steps.js`, `src/elvanto.js` (events `nav` only), `src/run-settings.js` (keep old keys accepted), `gui/server.js` (`/api/camp/schedule/register`), `gui/public/camp.js`, `gui/public/copy.js`, `gui/public/setup-move.js`, `src/go-live.js` (delete the dead `camp-dates` branch, 246), `friday-check/gather.js` and `friday-check/checks/sync.js` (SYNC-09 window, R1),
its spike/verify tests (`verify-camp.js`, the new `verify-camp-dates.js`, `verify-go-live.js`, `verify-setup-steps.js`, `verify-setup-move.js`, `verify-schedule.js`, `drive-setup-move.js`,
`friday-check-fixture.js`, `verify-friday-check-client.js`) and docs; camp: `public/index.html` region L4-a, `docs/reference/imports.md` (H-?3 paragraph only). **L4's camp edit branches from integration after L3 has merged** (it reads L3's `IMPORT_LEAD_DAYS`; Camp settings has no harness, so a missing constant would only show as a ReferenceError on screen; the screenshot gate covers that screen). |
| **L5** docs + run-sheet + SW bump | S18 outage card, run-sheet/doc lines for every item | camp `docs/reference/*.md` (except L4's imports.md paragraph), `debug.md`, `CLAUDE.md`, `public/sw.js` **CACHE line only**; outside the repo `C:\dev\camp-review\handover\runsheet-build.js` (republished only after ship, PROMPT step 7) |

### Named regions in `public/index.html` (anchor by function, line at c72d605)

| Region | Function / block | Line(s) |
|---|---|---|
| L1-a | `_invalidate`, the `'/import'` branch only (`Cache.del('/registrants',...)`) | 1134 |
| L1-b | `_blueCardState` + the two `'expiring'` pills | 3730-3734, 3680, 7646 |
| L1-c | `_budLoadRegs`: the `/campers` merge | 5909-5929 |
| L1-d | `RENDER.accom`: the `Promise.all` fetch line | 6556-6557 |
| L1-e | `downloadAuditExport` + `downloadCsvExport` (return value only) | 9077-9090 |
| L1-f | `_loadAllocation` (fetch + `regsAll`) | 10521-10540 |
| L1-g | Import commit success block (`_loadImportStamps(); // refresh ...`) and the phantom-churches `warnbox` | 11484, 11430 |
| L2-a | `_modeReminderHtml` | 3274-3288 |
| L2-b | `doNewYear` catch, the `includes('export')` branch | 9155-9157 |
| L3-a | `_digestCardHtml` + `_renderDirectorDigest` | 3114-3151 |
| L3-b | New block `/* ===== STATUS PANEL (handover H-?4) ===== */` inserted directly **above** `RENDER.admin`, plus one slot at the top of the `paint('admin',...)` template and one call after it | 8296, 8338 |
| L3-c | `switchMode` (the at-camp `changes` string) | 8372-8374 |
| L3-d | `_csGather` (`daySessions` filter) | 10109-10110 |
| L4-a | `adminSettings`: one hint line after the End date row (9181-9182), and the "Lock church logins" help text (9233) | 9181-9182, 9233 |

Regions never overlap. L1-e (9077) and L2-b (9155) are ~70 lines apart in separate functions; L3-c (`switchMode`, 8372-8374) and L3-b are the same lane.

## 2. Items

Each item: **where**, **change**, **copy** (exact user-facing text), **tests** (one per behaviour), **left out**.

### S1. B1: cancel an arrived student (L1; must-fix #1, H-?1 A)
- **Where:** `public/index.html` `_loadAllocation` 10521-10540 (fetch 10527; search `_renderCrSearch` 10798 reads `_allocState.regsAll`); merge pattern at 5917-5929.
- **Change:** extract the Budget's merge into one pure helper placed just above the Budget loader:
  `function _withCampers(regs,campers){const ids=new Set((regs||[]).map(r=>r.id));return [...(regs||[]),...(campers||[]).filter(c=>!ids.has(c.id))];}`
  The Budget loader (5926) uses it unchanged in behaviour. `_loadAllocation` adds `grab(_scoped('/campers'),'Arrived people')` to its `Promise.all`
  and builds **`regsAll` only** from `_withCampers(allRegs,campers)`. `regs` (unallocated / designated / church-override cards) stays exactly as it is.
  No server change: `PATCH /registrants/:id {status:'cancelled'}` already accepts an arrived person (P2 did it by hand).
- **Copy:** none new. The existing card help ("…signed out if at camp…") becomes true.
- **Tests:** `accom-export-harness.js` (already loads `_loadAllocation`): (1) `_withCampers` dedupes by id and keeps the registrant copy; (2) with an arrived
  camper only in `/campers`, `_allocState.regsAll` contains them and `_allocState.regs` does not; (3) a failed `/campers` fetch records an `_allocErrs` line and the card still renders.
- **Known behaviour (run-sheet, L5):** the card reads "Registered" for an arrived student, and **Undo cancel** returns them to `registered` with `atCamp:false`, so they must be signed in to camp again.
- **Left out:** a server `includeArrived` param (H-?1 B, not ruled); undo/refund changes; any check-in screen.

### S2. B2: the Accommodation screen drops arrived people (L1; must-fix #3)
- **Where:** `RENDER.accom` 6556 (`/registrants?includeCancelled=1` only).
- **Change:** add `api(_scoped('/campers'))` to the same `Promise.all`; `window._accomRegs=_withCampers(regs,campers)`. Room/cohort/tent maths already filter
  `status!=='cancelled'` (comment at 6548), so arrived people now count. Remove/Add at camp then writes from the full set.
- **Copy:** none.
- **Tests:** `accom-export-harness.js`: (1) a room holding 8 where 4 have arrived reads 8/8 (fixture: 4 registrants + 4 campers in the same group); (2) a cancelled person still does not count (fixture: a `/registrants` row with `status:'cancelled'`; `/campers` never returns cancelled people and `CamperDto` has no `status`).
- **Left out:** the A3 hard lock (unruled), the under-75 % dead-end (run-sheet), the doc label drift (L5).

### S3. B3: show the throttle wait (L3; H-?5 A) — **NEAR-QUEUE, kept server-side**
- **Where:** `src/api/http/express-adapter.ts:164-169`.
- **Change:** the 429 body uses the same `retryAfter` that sets the `Retry-After` header:
  `const mins=Math.max(1,Math.ceil(retryAfter/60));` message below. **No SPA change**: `doLogin` already shows `e.message`
  (index.html ~2018). This deliberately avoids `_doFetch`/`api()`, which the check-in queue shares (the 429 `transient` rule at 1257 is untouched).
  The console only logs this message as unvetted text (`my-youth-camp.js:95-106`), so nothing there parses it.
- **Copy:** `Too many sign-in attempts. Try again in ${mins} min. A new password won't unlock it sooner.` (code stays `RATE_LIMITED`).
- **Tests:** `express-adapter.test.ts`: after 15 failed logins the 16th returns 429 with a `Retry-After` header and a message containing `Try again in 15 min`;
  `mins` is never 0 (retryAfter 20 s → "1 min"). `loginLimiter` is a module singleton, so each test uses its own unique username.
- **Left out:** admin "clear lock" (H-?5 B, EST-Q17 leave); a "locked until" on Who's ready.

### S4. B4: an individual accommodation override does nothing on the demo (L1; must-fix #3)
- **Where:** `src/repositories/in-memory/in-memory.repositories.ts` `InMemoryPersonRepository` (class at 142); Supabase truth at `supabase.people.ts:144-146` (read) and `:380` (write).
- **Change:** mirror Supabase exactly. On **write** (`save`/`saveMany`, alongside `keepPresence`) store `accommodationKind = p.accommodationKindRaw !== undefined ? p.accommodationKindRaw : p.accommodationKind`
  and drop `accommodationKindRaw` from the stored copy. On **every read** return
  `{...p, accommodationKind: p.accommodationOverride ?? p.accommodationKind ?? null, accommodationKindRaw: p.accommodationKind ?? null}`. The read methods are the inherited
  `findById` and `findAll`, plus `search`, `findByChurch`, `findByZone`, and the return values of `transition`, `transitionMany`, `save` and `saveMany`.
  `transition`/`transitionMany` must store the **raw** value too (Supabase's row-locked path re-reads the stored row; the in-memory one must never store the resolved kind).
  Run the full `npm test`: in-memory service tests may pin the old unresolved kind.
  Prod already behaves this way (`b4-prod-check.md`: 43 overrides, read back as the kind). No prod data change.
- **Copy:** none.
- **Tests:** `person.contract.ts` (runs against the in-memory repo via `in-memory.contract.test.ts`): (1) a person saved with kind `tent` and override `classroom` reads `accommodationKind:'classroom'`, `accommodationKindRaw:'tent'`;
  (2) saving that read-back person again keeps the raw `tent` (the override does not leak into the raw column); (3) clearing the override reads `tent` again.
- **Left out:** any Supabase change.

### S5. B5: New Year deletes incidents (L2; must-fix #2, H-?2 A)
- **Where:** `src/services/admin.service.ts` `newYear` purge `Promise.all` 314-332.
- **Change:** add `incidentRepo.deleteAll(),` with the comment: `// Handover B5: last camp's incident summaries about minors must not cross years. The export guard above has already put them in the audit workbook (EST-Q6).`
- **Copy:** none.
- **Test:** `new-year.handover.test.ts` (memory container): one incident before `newYear`, zero after.
- **Left out:** retention changes (EST-Q6 stands).

### S6. B6: New Year turns both login locks off (L2; must-fix #2)
- **Where:** `newYear` settings patch 361-368.
- **Change:** add `churchLoginLocked: false, zoneLeaderLoginLocked: false,` to the `patchSingleton` object. `churchSessionsValidFrom` is left as is (turning a lock off never clears it; fresh logins are newer).
- **Copy:** none (the existing "Church logins are currently disabled" can no longer appear after a roll-over).
- **Tests:** both locks `true` before → both `false` after; a church temp password from the result logs in (login service in the memory container).
- **Left out:** any change to the lock toggle itself (its help text is L4-a's copy fix, S17).

### S7. B7: Home says "Set next camp's dates" (L2; H-?2 A) — Home line is ruled
- **Where:** `_modeReminderHtml` 3274-3288.
- **Change:** a new first branch, before the existing pre-camp one: `if(CAMP_MODE==='pre-camp'&&end&&today>end)` → admin: a `hrow remind` button to `go('adminSettings')`; director: plain text.
  The roll-over keeps last year's dates (no date shift: H-?2 B not ruled), so this is what Home shows after every roll-over until new dates are saved.
- **Copy:** admin: `Last camp ended ${_dm(end)}. Set next camp's dates` (button). Director: `Last camp ended ${_dm(end)}. An admin sets next camp's dates.`
- **Tests:** `l2-nav-harness.js` (already loads `_modeReminderHtml`): (1) pre-camp, end yesterday, admin → button text and `go('adminSettings')`; (2) director → plain text, no button;
  (3) pre-camp, start in 2 days, end in future → the old "Camp starts … Switch to camp mode" is unchanged; (4) at-camp, end past → the old "Camp finished … Export" is unchanged.
- **Demo note:** the seed dates are past, so memory-mode Home shows this line until dates are set (§0).
- **Left out:** moving dates forward 52 weeks (H-?2 B).

### S8. B8: New Year refused on a camp day (L2; must-fix #2)
- **Where:** `newYear` 302-307; pattern `setMode` 392 and `isCampDay` 74.
- **Change:** after the admin check, read settings once (`const current = await settingsService.get();`, replacing the bare `await settingsService.get()` at 306, moved up) and
  `if (isCampDay(current)) throw new BadRequestError(<copy>);` **before** `assertExported` and before anything writes. Any mode, not just at-camp.
- **Copy (server, shown as the toast by `doNewYear`'s final branch because it contains neither "export" nor "snapshot"):**
  `Camp is running. The roll-over is locked until after the last camp day.`
- **Tests:** dates set to today (Brisbane) → `newYear` rejects with that message; people, incidents, `lastExportedAt` and the lock flags are unchanged afterwards;
  dates ending yesterday → it goes through.
- **Left out:** a client-side disable of the close-out button (the server refusal is the guard; no new control).

### S9. B9: the Data Import screen is stale after a commit; "Last exported" too (L1)
- **Where:** `_invalidate` `'/import'` branch 1134; commit success 11484; `_loadImportStamps` 9760-9765; `downloadAuditExport` 9077 / `downloadCsvExport` 9081-9090; Data screen stamp 9774.
- **Change:** (1) `'/import'` branch adds `'/settings'` to its `Cache.del(...)` (the import stamps live in settings; root cause for every import caller). **NEAR-QUEUE:** edit only that branch; the `/checkin`/`/attendance` branches stay byte-identical.
  (2) In the commit success block add `_loadAllocation();` next to `_loadImportStamps();`. (3) `downloadCsvExport` returns `true` after `_rlSaveBlob`, `false` in the catch;
  `downloadAuditExport` becomes `async`: on `true`, `Cache.del('/settings')` and, if `_navId==='adminData'`, `RENDER.adminData()`.
- **Copy:** none.
- **Tests:** `import-preview-harness.js` (loads `_loadImportStamps`): after a POST to `/import/csv`, the next `/settings` read is a network read (cache miss); commit success calls `_loadAllocation`.
  `checkin-flip-harness.js` / `session-queue-harness.js` / `preview-queue-harness.js` / `round-2026-11-07-harness.js` (all load `_invalidate`) pass unchanged.
  In `qa-batch2-harness.js` (which already runs `downloadAuditExport`/`downloadCsvExport` at 413-450): add stubs for `Cache`, `_navId` and `RENDER` to its context, then
  one case: a successful audit download clears `/settings` from the cache; a failed one does not. Its existing cases must still pass.
- **Left out:** a "refresh" button (Maint: no).

### S10. B10: the stale-export refusal says why (L2; K12)
- **Where:** `doNewYear` catch 9155-9157; server text `admin.service.ts:138-141`.
- **Change:** in the `includes('export')` branch, when `/newer than the last audit export/i.test(e.message)`, toast the stale copy below (error style); otherwise keep the existing Step 1 line.
  The server text stays unchanged (reset shares it, and it names "Records & Export", which is the director's tile, not the admin's; `index.html:11277` handles reset the same way).
- **Copy (stale case):** `There are check-ins, notes, first-aid records or incidents newer than the last audit export. Download the audit workbook again (Step 1 on this page), then roll over again.`
- **Tests:** `l2-nav-harness.js` (add `doNewYear` to its extract list if no harness loads it): stale server message → exactly the copy above; the bare "No audit export since the last wipe" → the old Step 1 line; the S8 camp-day message → shown verbatim by the final branch.
- **Left out:** the same swap in `adminReset` / reset logs (`_exportFirstModal`, 11290/11319): not observed in the rehearsal, not in B10.

### S11. B11: the Check-in status PNG counts an unopened session as missed (L3; K9) — **NEAR-QUEUE, read-only report**
- **Where:** `_csGather` 10109-10110.
- **Change:** keep only sessions that have started. Pure helper above `_csGather`:
  `function _csStarted(s,today,now){if(s.day!==today)return s.day<today;return now>=(s.id.endsWith('~am')?((SETTINGS||{}).checkinWindowAmStart||'06:00'):'12:00');}`
  with `today=localDateISO()`, `now=brisbaneNowTime()`. `'12:00'` is the same PM boundary the roster clock uses. It does **not** call or edit `_sessionNow` / `_windowClosed` / `_rosterClock`.
- **Copy:** when nothing on the chosen day has started: toast `No check-in session has started on that day yet`.
- **Tests:** `status-panel-harness.js` (L3's new harness, which also extracts `_csStarted`): today 10:20 → AM kept, PM dropped; yesterday → both kept; tomorrow → none.
- **Left out:** any change to the roster, the pulse or the tap.

### S12. B12: an expired blue card reads "Expired" (L1; K6)
- **Where:** `_blueCardState` 3730-3734; pills 3680 and 7646.
- **Change:** `_blueCardState` returns `'expired'` when `x<localDateISO()`, else `'expiring'` when `x<end`, else `'ok'`. Both pill sites render `'expired'` with its own text.
  Every other caller tests `!=='ok'` (3622, 3636, 3676, 3707), so an expired card still counts as missing.
- **Copy:** `Expired` (pill `warn`, same class; the word is what differs). The person-screen tooltip `_BLUE_CARD_HELP` is unchanged.
- **Tests:** every harness that extracts `_blueCardState` (`l5-harness.js`, `person-screen-harness.js`, `qa-batch2-harness.js`) stubs `localDateISO` to one fixed day
  (never the real clock; `l5-harness.js:14`'s `2027-03-03` would otherwise flip on 4 Mar 2027). In `l5-harness.js`, relative to that stub: expiry the day before → `'expired'`;
  expiry mid-camp → `'expiring'`; after camp → `'ok'`; not collected → `'none'`. Existing cases in the other two keep their expected labels under the stub.
- **Left out:** the Home/Budget payment count question (K6 Blue: definition, run-sheet line "Budget is the money truth").

### S13. K1: "Create N churches" copy line (L1)
- **Where:** phantom-churches `warnbox`, 11430.
- **Change/copy:** the warnbox sentence becomes
  `${phantoms.length} unrecognised church${phantoms.length===1?'':'es'} in the Form file. Set the zone and username base, then create them. Creating saves the churches and their logins now; the import is the next step.`
  (the existing plural logic is kept).
  (`_NEW_LOGINS_HINT` is shared with 8513 and stays as is.)
- **Test:** `import-preview-harness.js`: the phantom block contains "the import is the next step".
- **Left out:** an over-the-limit preview line (K2: run-sheet only).

### S14. K8: the camp-mode confirm sheet names the deletion (L3)
- **Where:** `switchMode` 8372-8374 (the `newMode==='at-camp'` branch of `changes`). The deletion itself is `setMode` (admin.service ~400-415), unchanged.
- **Copy:** append ` It also deletes all first-aid and prayer records logged before camp.` after `You can't switch back until camp ends.`
- **Test:** `status-panel-harness.js` extracts `switchMode` with a stub `modal`: the at-camp sheet contains "deletes all first-aid and prayer records"; the back-to-before-camp sheet does not.
- **Left out:** a new confirm step or checkbox.

### S15. H-?9: "N churches not arrived yet" on director/admin Home, arrival day only (L3; K9) — ruled Home line, **NEAR-QUEUE, read-only**
- **Where:** `_digestCardHtml` / `_renderDirectorDigest` 3114-3151 (director/admin hero digest).
- **Change:** pure helper `function _churchesNotArrived(roster,regs)`: the set of truthy `churchName` over `regs` with `kind!=='leader'&&status!=='cancelled'` (unallocated people, with no church, are left out), minus every `r.church` in `roster`; returns its size.
  (`/registrants` holds only not-yet-arrived people, so a church listed there with nobody on the roster has not arrived.) In `_renderDirectorDigest`, only when
  `CAMP_MODE==='at-camp'&&_realCampDayNumber()===1`, after the status roster it already fetches, read `api(_scoped('/registrants')).catch(()=>null)`
  (the same cached key as the Home and the Not on site fold, so no new query string; CLAUDE.md "/registrants fetched once") and fill a fifth digest segment
  `<span id="digestNotArrived"></span>` (tap: `gotoTab('checkin')`, where the Not on site fold lists the people). The segment is empty and hidden when the count is 0 or the read fails.
  Same reads the screen already does plus one GET on day 1 only; nothing is written; the tap path is not touched. The planner confirms `RosterEntry.church` is the church **name** (it is how the digest groups today).
- **Copy:** `${n} church${n===1?'':'es'} not arrived yet`
- **Tests:** `status-panel-harness.js`: 3 churches, 1 with someone on the roster, 1 with only a cancelled registrant → 1; leaders ignored; an unallocated person (no `churchName`) is not counted; day 2 → the segment is not filled.
- **Left out:** any change to "N churches complete" or the pulse; leaders' arrival.

### S16. The status panel on the Admin page (L3; verdict §5, H-?4 A) — **never Home**
- **Where:** new block above `RENDER.admin` (8296); a `<div id="statusPanel"></div>` as the first thing in the `paint('admin',...)` template; `_loadStatusPanel()` called right after `paint`.
  Shown to admin and director (the Admin page is their landing page for setup); never on Home, never for other roles, never in a preview (`PREVIEW_MODE||ACCOUNT_PREVIEW` → nothing).
- **Shape:** prototype variant **A, checklist** (`C:\dev\camp-review\handover\proto\index.html`): a header `Camp status` with a pill, then one row per line;
  a row shows dot + name + value, tapping opens "What it means" / "What to do". Rows not `ok` start open. Reuse existing tokens (`--ok`, `--warn`, `--bad`) and the `.pill` style; no new colours.
  Variants B and C are dropped (more UI, same facts).
- **Structure (so it is testable):** `_statusRows(x)` is **pure**: input `{role,mode,today,now,s,ready,unalloc,review,alerts,failed15,notArrived,usersNewest}`,
  where any field that could not be read is `null` and its row is left out. `_statusPanelHtml(rows)` renders. `_loadStatusPanel()` gathers in parallel and swallows each read's failure to `null`:
  `/settings` (cached), `api('/ready',{noCache:true})` (`ok` / `'down'` on throw / `'n/a'` when `db==='n/a'`), `/import/unallocated` (length),
  pre-camp only `_scoped('/registrants?includeCancelled=1')` (needs-review count = `needsReview&&status!=='cancelled'`, matching the Data filter), admin only `/accounts/users` + `/push/devices`
  (both already used by Who's ready; Alerts reuses `_pushReached(devs)` and Failed reuses `_readyState(u,devs).failedTimes`, nothing re-derived), at-camp day 1 only the S15 helper.
  `/import/unallocated` needs `allocation:manage`; if a director's read fails, the row is left out (the `null` rule).
- **Role copy:** for a director, the "What to do" of Imports, Unallocated and Setup reads `Ask an admin to …` + the admin line with its first word lower-cased and the screen path dropped
  (e.g. `Ask an admin to do the 3-file hand import.`, `Ask an admin to set next camp's dates.`), because Data Import and Camp settings are admin screens.
- **Demo note:** seed dates are past, so memory mode shows Setup (a) until dates are set (§0).
- **`/ready` and the service worker:** add `ready` to `API_RE` in `public/sw.js` (line 15) so `/ready` is always network-only. Edit that line only (`CACHE` is L5's).
  `sw-api-re.l710.test.ts` still passes (it only checks router prefixes are covered).
- **Shared constant:** `const IMPORT_LEAD_DAYS=90; // keep equal to the console's CAMP_IMPORT_LEAD_DAYS (src/run-camp.js); must stay under ~120 (Elvanto's 4-month Upcoming view)` (decided, §4).
- **Pill:** worst row wins: `All good` (ok) · `Check` (warn) · `Act now` (bad).

| Row (id) | Shown when | State rule | Value | What it means | What to do |
|---|---|---|---|---|---|
| Imports (`imp`) — H-?4 A | always | **warn** when today is in `[startDate−IMPORT_LEAD_DAYS, endDate]` and Brisbane now ≥ `09:30` and the Form stamp's Brisbane date < today (or no stamp). Else ok. Outside the window: ok. | `Form: ${dtFmt(formImportedAt)}` / `Form: never imported`; when late prefix `Late · ` | ok in window: `Today's import arrived. Nothing to do.` · late: `Today's import has not arrived: the Form stamp is older than today 09:30.` · outside window: `The daily import runs from ${IMPORT_LEAD_DAYS} days before camp to the last camp day.` | late: `Do the 3-file hand import: Admin > Data Import, upload the Form, Ticket List and Invoice exports from Elvanto (Form first).` (run emails go to the owner only, K3 Safe) |
| App healthy (`app`) | always | ok when `/ready` answers; **bad** when it fails | `Database OK` / `Database not answering` / `Demo (no database)` | ok: `The app can reach its database.` · bad: `The app is up but cannot reach its database.` | bad: `Tell leaders to keep tapping and not to sign out: taps wait on their phones. Follow the "Camp is broken" box on the run-sheet.` |
| Alerts (`alr`) | admin only | **warn** at-camp when any church login has alerts off; else ok | `${on} of ${total} church logins` | `How many church logins have a phone that accepted an alert.` | warn: `Admin > Who's ready shows who is off. Then Send test check-in alert (Camp settings). A Notice always reaches them.` |
| Unallocated (`una`) | always | count > 0 → **warn** pre-camp, **bad** at-camp | `${n} people` / `0` | `${n} imported people have no church, so no church can check them in.` | `Admin > Data Import > Unallocated people: pick a church for each.` |
| Needs review (`rev`) | pre-camp | count > 0 → **warn** | `${n} people` / `0` | `The importer flagged ${n} people (two tickets or invoices) for a human look.` | `Weekly, not urgent: Data > Needs review only. Check each in Elvanto, then Mark reviewed.` |
| Failed sign-ins (`sig`) | admin only | any login with a failed sign-in in the last 15 min → **warn** | `${n} logins in the last 15 min` / `0` | `Someone typed a wrong password. After 15 tries a login waits 15 minutes.` | `Tell them: wait the minutes the sign-in screen shows, or switch to mobile data. A new password won't unlock it sooner.` |
| Churches not arrived (`chu`) — H-?9 | at-camp, camp day 1 | count > 0 → **warn** | `${n}` | `${n} church(es) have nobody signed in yet.` | `Check-in > Not on site lists them. Ring the church contacts.` |
| Setup (`set`) | always | **warn**, first match wins: (a) pre-camp and `endDate < today`; (b) pre-camp and `churchLoginLocked`; (c) admin, pre-camp, and `defaultsSavedAt` is null or older than the newest user `createdAt` | (a) `Dates are last year's` (b) `Church logins locked` (c) `Save defaults` / ok: `Dates, logins and defaults OK` | (a) `The camp dates are last camp's.` (b) `Church logins are locked, so every church password fails.` (c) `A login was added after your last Save defaults, so the next roll-over would lose it.` | (a) `Admin > Camp settings: set next camp's dates.` (b) `Admin > Camp settings: turn off Lock church logins.` (c) `Admin > Data Export/Reset > Save defaults.` |

- **Tests (`scripts/status-panel-harness.js`, added to `npm run harness` by L3):** one case per rule cell above: imports ok / late / never / outside window / before 09:30;
  app ok / down / n/a; alerts all-on / one-off at-camp / one-off pre-camp (ok); unallocated 0 / >0 pre-camp warn / >0 at-camp bad; needs review shown pre-camp only;
  failed sign-in inside / outside 15 min; churches-not-arrived day 1 only; setup (a), (b), (c) and ok; a `null` input leaves its row out; director gets no Alerts/Failed rows;
  the pill is the worst row; `_loadStatusPanel` renders nothing in a preview. Screenshot run (gate, memory mode): every state at phone 390, iPad, PC.
- **Left out (verdict §5 rows with no signal, by ruling):** "Console running" (no heartbeat; H-?4 B not ruled), "Offline taps" (**HIGH RISK**, device-only, never on the panel),
  "Who did what" (no log; noted for Thomas), runtime-error alerting (EST-Q12 backlog), a "lastExportedAt" rule (Home's "Camp finished … Export" already covers it), a manual refresh button.

### S17. H-?3: the console reads its dates from the app, names follow a convention (L4; must-fix #5) — both repos
Today: the console keeps `camp.startDate`/`endDate` (the import window, 1 Jul → last camp day in 2026), `formName`, `eventName` in
`%LOCALAPPDATA%\ElvantoSync\config.json` (`src/run-settings.js:185-194`), edited on the **Camp export** card (`gui/public/camp.js:80-114`, labels in `gui/public/copy.js:83-84`),
gated in `src/run-camp.js:706-724` (`isInsideCampWindow` 137) and in Windows by Start/EndBoundary (`src/schedule.js:62-79`, `:473-488`). The dates are also required by
`gui/server.js:1242-1263` (`/api/camp/schedule/register`), `src/setup-steps.js:125-129` (camp setup step), `gui/public/setup-move.js:608-684` (camp-date step), and reported in `src/readiness.js:610-657`.
The app already serves `startDate`, `endDate` and `year` on authenticated `GET /settings`, so **no app API change is needed and the console works against today's app**.
The config dates are **deleted as a setting** (verdict K3 Maint: "dates from the app delete one setting"); the only fallback is the last dates read from the app.

- **Console change:**
  1. `src/my-youth-camp.js`: `async function readSettings(session)` → `api(session,'GET','/settings')`, returns `{startDate,endDate,year}`; exported.
  2. `src/state.js`: `recordCampDates(state,{startDate,endDate,year})` stores them with `readAt`; `lastCampDates(state)` returns them or `null`.
     The lead constant and the date maths live here too (pure, no I/O), so run-camp, readiness and the friday-check share one rule: `CAMP_IMPORT_LEAD_DAYS`, `addDaysISO`,
     and `campImportWindow(saved)` → `{startDate: addDaysISO(saved.startDate, −CAMP_IMPORT_LEAD_DAYS), endDate: saved.endDate}`, or `null` when nothing is saved.
  3. `src/run-camp.js`, **new gate order:** gate b (enabled) → gate d (same-day, moved up, so the 09:10/09:20 tries after a success never log in) → gate c (dates):
     log in with the camp credential (the same `login()`; the session is passed on to `uploadPhase`, so a run logs in once), read the app's settings.
     - **Read OK** with both dates: `recordCampDates`, window = `campImportWindow(app dates)` = `[app.startDate − CAMP_IMPORT_LEAD_DAYS, app.endDate]`, in `src/state.js`:
       `const CAMP_IMPORT_LEAD_DAYS = 90; // keep equal to the camp app's IMPORT_LEAD_DAYS; must stay under ~120: the events screen reads Elvanto's "Upcoming (4 Months)" view`.
     - **Login rejected (`AUTH_REJECTED`, incl. the 429):** always **fail loudly**: throw the login's `SyncError`, so the AUTH_REJECTED email goes out as today, inside or outside any window.
       A bad camp login is never a no-op. (Cost: a dead credential off-season sends the 09:00/09:10/09:20 emails daily until fixed. Intended: silence looks like success, K3 Black.)
     - **Other read failure** (network, 5xx, or the app answers with an empty date): use `lastCampDates`. Inside that saved window → throw (email as today); outside it → no-op with
       `no-op: camp app dates unreadable (<category>); last saved window ${start} to ${end} is not today`.
     - **Very first run, no saved dates:** read OK → save and carry on as above. Login rejected → fail loudly. Any other failure → no-op with
       `no-op: camp app dates have never been read (<category>)`; the readiness row (step 6) shows the warning, so this is visible on the console's own page.
     - Manual runs keep today's "never gated, logged loudly" rule (they still fail loudly on a rejected login).
     - Date maths: pure `addDaysISO(ymd, n)` through `Date.UTC(y, m-1, d, 12)` (run-camp.js avoids timezone maths on purpose; see the `isInsideCampWindow` header).
  4. Naming: `formName` and `eventName` may contain `{year}`, replaced with the app's `year` (if only saved dates are available: the saved `year`). A name without `{year}` is used as-is
     (today's configs keep working). Pure `resolveCampNames(cfg, year)`. The convention is ruled (§4 decision 14).
  5. **Events ambiguity guard** (`src/elvanto.js` events `nav`, ~999): today the events screen takes `.first()` of a case-insensitive substring match, so a side event listed before the camp
     is exported silently. After the existing `waitFor` (never instead of it; debug.md §Q), collect the `href` of every matching link and count the **distinct** hrefs (Elvanto may list one event twice, e.g. a title link and an image link, or once per date),
     and log `events matched: N distinct` on every run (dry runs included); more than one distinct href → throw `SyncError(CATEGORY.SELECTOR_NOT_FOUND,
     'more than one Elvanto event matches the camp event name - rename the side event or make the name longer')`. Same refusal the forms screen already gets from strict mode.
     The check is a pure `assertSingleMatch(hrefs, what)` (takes the href list, dedupes, returns the count it logged) so it is testable offline.
     Never measured on the live list: the ship-order dry run (§0) is that measurement. If it logs N > 1 for the real camp event, stop and fix the guard before camp; do not ship around it.
  6. `src/readiness.js`: reads `lastCampDates`. Saved: ok `registered and enabled - dates from the camp app (${start} to ${end}, read ${dtFmt(readAt)})`.
     Never read: warn `Enabled, but the camp app's dates have not been read yet - check the camp login`. The `!hasWindow` branch ("start/end dates aren't both set") is deleted.
  7. `src/schedule.js`: the camp task loses its Start/EndBoundary (daily 09:00/09:10/09:20 all year) and `register('camp')` takes no window; the code gate is the window.
     `gui/server.js` `/api/camp/schedule/register`: drop the date 400s and pass no window. `src/setup-steps.js` `registerTasks`: drop the `camp-dates` refusal.
     `gui/public/setup-move.js`: drop the camp-date step (608-684). `gui/public/camp.js:215` success note: `Camp task registered: daily 9:00am. Dates come from the camp app.`
  8. GUI (`camp.js`, `copy.js`): delete the two date fields and their validation (`camp.js:82-83`, `:112-114`), and the `campStart`/`campEnd`/`campDates` labels (`copy.js:~525`)
     if nothing else uses them once the setup-move step is gone (grep first). Form/event help gains:
     `Write {year} where the camp year goes; the year comes from the camp app.` `src/run-settings.js` keeps `camp.startDate/endDate` **accepted and ignored**, so old configs validate and a rolled-back console still finds them.
     `src/go-live.js:246`: delete the dead `reg.sub === 'camp-dates'` branch ("Set the camp dates on the Camp card…"); the plain failure text stays.
  9. **friday-check (R1):** `friday-check/gather.js:92` stops reading `cfg.camp.startDate/endDate`. After `state.json` is read (line 95), `ev.campWindow = campImportWindow(lastCampDates(st.value))`
     (from `src/state.js`), or `{startDate:'', endDate:''}` when nothing has been saved or the state can't be read, as today's blank default. `checks/sync.js:194-196` (SYNC-09) is unchanged:
     it already judges camp runs only inside `ev.campWindow`. Without this, the ignored config keys leave the window blank or at stale 2026 dates, and a missed camp import is never flagged (K3).
- **Camp app change (L4-a, branched from integration after L3 merges):** a hint under the End date in Camp settings: `The daily importer reads these dates too. It runs each morning from ${IMPORT_LEAD_DAYS} days before the start date to the last day.`
  (interpolated from L3's constant, not a literal 90); the "Lock church logins" help text says `48 hours` instead of `24 hours` (copy only, K12 P2: "fix when next touched");
  plus the H-?3 paragraph in `docs/reference/imports.md`.
- **Tests (console, a new `spike/verify-camp-dates.js` picked up by `scripts/test.js`; plus the existing `spike/verify-camp.js`):**
  read OK → dates saved and used; window start = app start − 90; `addDaysISO` across a month and a year boundary (`2027-01-15` − 90 = `2026-10-17`);
  login rejected → failure with AUTH_REJECTED, with and without saved dates, inside and outside the window; other read failure inside the saved window → failure (email category);
  outside it → no-op with the log line; never saved + network failure → no-op with the log line; gate d runs before any login (a second scheduled try after a success makes no HTTP call);
  `{year}` substituted, a name without `{year}` unchanged, and `resolveCampNames` output passes through the forms `%2D` encoding unchanged; `assertSingleMatch`: one href → ok; two links with the same href → ok (count 1); two distinct hrefs → SELECTOR_NOT_FOUND; the log line carries the distinct count;
  readiness: saved / never-read rows; registration with blank config dates succeeds (server route and `registerTasks`) and the generated camp task XML has no Start/EndBoundary;
  a manual run outside the window still runs with the WARN; `verify-go-live.js` no longer expects the camp-dates text; `verify-setup-steps.js`, `verify-setup-move.js`,
  `verify-schedule.js`, `drive-setup-move.js` updated for no date step and no window.
  friday-check: `friday-check-fixture.js:116` sources `campWindow` from saved state, not config; `verify-friday-check-client.js:262` is replaced by: saved app dates whose window covers this week → `campWindow`
  holds them (start = saved start − 90) and SYNC-09 counts camp as due; no saved dates → blank window; config `camp.startDate/endDate` set → ignored. Camp: no harness for a static hint (YAGNI); the screenshot run shows it.
- **Ship order:** see §0 (camp, then console, then "home server": install, confirm version, press **Update the camp schedule** once, then **Camp dry run** once and report the `events matched: N distinct` line).
- **Left out:** the console posting run outcomes to the app (H-?4 B); a heartbeat table; Tailscale access for P2 (H-?3 B); this year Thomas still does the console setup remotely (stopgap, ruled).

### S18. The "camp is broken" card (L5; must-fix #4, H-?6 A) — **run-sheet, no app code** (verdict K15)
- **Where:** `C:\dev\camp-review\handover\runsheet-build.js` `BOX` (7 steps already drafted, lines ~103-111); repo `docs/reference/infrastructure-and-safety.md`.
- **Change:** the BOX gets a first line and two edits: `P2 runs this box. Do steps 1-2 before ringing anyone.` · step 1 adds `Admin > Camp status shows "App healthy" when the page loads at all.` ·
  step 7 becomes `Ring the infra owner (Thomas): **[number written in before camp]**. Say what steps 1-2 showed. Never fix the app or the console yourself.`
  `infrastructure-and-safety.md` gets the same 7 steps under "At camp: the app is down", and the panel's App row points to it.
- **Run-sheet lines for every other item (L5, flipped from "(after the fix: …)" to present tense after ship, PROMPT step 7):** cancel an arrived student (S1), rooms count arrived people (S2),
  the minutes on the sign-in screen (S3), Expired (S12), screen refreshes itself (S9), the refusal says why (S10), refused on camp days (S8), Undo cancel on an arrived student needs a sign-in again (S1), the roll-over turns the lock off (S6) and deletes incidents (S5),
  Home says "Set next camp's dates" (S7), the sheet says so (S14), arrival-day "N churches not arrived yet" (S15), dates come from the app (S17), and two new lines:
  pre-camp `Every morning: Admin > Camp status. "Imports" goes amber when today's import is late.`; yearly, for the church's Elvanto admins, the naming rule from §4 decision 14.
  `practice-camp.md` and the screenshot run set future camp dates first (the seed dates are past, §0).
- **Repo docs (L5):** `accommodation.md` (arrived people + memory override), `at-camp-screens.md` (H-?9, B11, cancel arrived), `auth-and-accounts.md` (throttle copy), `infrastructure-and-safety.md`
  (panel, `/ready` network-only, outage steps), `debug.md` symptom lines, `CLAUDE.md` CACHE line `camp-v163`. `public/sw.js` `CACHE = 'camp-v163'` at integration.
- **Tests:** none (docs). Gate: P2 runs the box once as a drill in the pre-camp week (run-sheet step already there).
- **Left out:** P2 status-page access (H-?6 B); any infra handover.

## 3. Cluster coverage (K1-K15)

| Cluster | Decision (verdict) | Where in this round |
|---|---|---|
| K1 | B9 + copy line | S9, S13 |
| K2 | run-sheet only | L5 run-sheet (no code) |
| K3 | automate dates + run-sheet | S17, S16 Imports row, L5 |
| K4 | run-sheet only (H-?8 A) | L5 run-sheet; no code |
| K5 | must-fix B2 + B4 | S2, S4 |
| K6 | B12 | S12 |
| K7 | B3 + run-sheet | S3, S16 Failed row, L5 |
| K8 | copy | S14 |
| K9 | B11 + H-?9; run-sheet offline sentence | S11, S15, L5 (**no queue change**) |
| K10 | must-fix B1 | S1 |
| K11 | run-sheet only | L5; the post-send "Discard?" sheet tidy-up is deferred (verdict: next round) |
| K12 | B10 | S10 |
| K13 | must-fix H-?2 | S5-S8 |
| K14 | run-sheet fallback | L5 |
| K15 | outage card | S18 |

## 4. Routine decisions made here (recorded, not asked)
1. Status panel = prototype variant A (checklist); B and C dropped.
2. B3 fixed server-side only (message built from the same `retryAfter`), so `_doFetch`/`api()`, shared with the check-in queue, are untouched.
3. H-?4 "late" rule = Form stamp only (tickets/invoices ride the same run); amber, not red (verdict §5).
4. Needs-review row pre-camp only (flags are a pre-camp weekly job; at camp `/registrants` no longer holds arrived people, and pulling `/campers` into the panel would cross L1).
5. Alerts row warns at camp only; pre-camp "alerts off" is normal until training.
6. "Console running", "Offline taps", "Who did what" stay off the panel (no signal; offline is HIGH RISK).
7. The console's Windows task drops its date boundaries; the code gate (already "the check that can be tested and trusted", `run-camp.js:21-25`) is the window.
8. B10's swap fixed on the close-out only; reset/log-reset left (not observed).
9. B12 uses the existing `warn` pill with the word "Expired"; no new class.
10. One SW bump (`camp-v163`) at integration, owned by L5.
11. **Import window lead = 90 days** (H-?3/H-?4 implementation constant, coordinator 10 Dec). 2026 ran 1 Jul → late-September camp (~89 days). The ceiling is ~120 days:
    the events screen reads Elvanto's "Upcoming (4 Months)" view (`elvanto.js:983-1003`). Too early a start only costs "form not found" emails to the owner.
12. **No config-date fallback** in the console: the fallback is the last app dates saved in console state; a rejected camp login always fails loudly (S17 step 3).
13. **Events refuse an ambiguous match** (S17 step 5), so the naming convention is a correctness rule backed by a guard, not by luck.
14. **Elvanto naming convention (H-?3): CONFIRMED by Thomas as recommended (10 Dec).** The console matches case-insensitively as a substring, `{year}` filled from the camp app.
    - Form name `YOUTH CAMP {year} |`; event name `YOUTH CAMP {year} -`.
    - Church rule for Elvanto admins: any side form or event puts the camp name **after** its own words (e.g. `Sponsorship Donations - Youth Camp {year}`). L5 adds it as a run-sheet line (S18).
    - Safety with today's matching: forms are strict (two matches fail the run); events take `.first()` today, so S17 step 5 makes them refuse more than one distinct href. A clash stops
      the import and emails the owner; P1's hand import is the fallback and the panel shows "Imports" late.
    - Thomas's setup check (read-only, his stopgap): open `admin/forms/#search:YOUTH%20CAMP%202027%20%7C` and see whether it lists the form (a hyphen ends Elvanto's search term, FX1;
      `|` is untried). If not listed, the form name becomes `YOUTH CAMP {year}` (still strict). The same session runs the one camp dry run (§0) to confirm the events count is 1.

## 5. Open for Thomas
None. The one open item (naming convention) was ruled 10 Dec and is now §4 decision 14.

## 6. Out of scope (whole round)
The check-in tap and the offline queue; any migration; Supabase or Vercel config; H-?7 (the live roll-over is P1's job with Thomas watching, **after** this round's L2 ships); H-?8 (no code);
the I1 latch and A3 lock (unruled); invoice lines on the review sheet; the Messenger job; console email wording (CONSOLE-NOTE follow-ups 1-3, filed); EST-Q12 alerting.
