# Camp Handover Build Round Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship the 18 handover items (S1-S18) so a new camp owner can run the camp: arrived-people fixes, a safe New Year roll-over, an Admin "Camp status" panel, and a console that reads its dates from the app.

**Architecture:** Five lanes on disjoint files and named `public/index.html` regions, each in its own worktree. Camp lanes branch from `camp-handover` (the integration branch) and merge back in a fixed order; the console lane branches from the console's local `master`. Every behaviour gets one failing test first. Pure helpers are extracted so the existing node harnesses can test them without a browser.

**Tech Stack:** TypeScript/Express + vitest (camp server), one-file SPA `public/index.html` tested by `scripts/*-harness.js` (node, function extraction), Node 24 CommonJS console with `spike/verify-*.js` scripts run by `scripts/test.js`.

**Spec:** `C:\Users\ThomasPC\wt\camp-handover-int\docs\superpowers\specs\2026-12-10-handover-build.md` (final; §N below means its sections and S-numbers are its items). Also read first: `C:\dev\camp-review\handover\PROMPT-build.md` (step 3, step 5, Hard rules) and `C:\dev\camp-review\handover\RULINGS.md` (governs; never re-open). Camp repo `CLAUDE.md` is in the integration worktree.

## Global Constraints

- **OUT OF SCOPE, STOP RULE:** nothing touches the check-in tap or the offline queue: no edit to `checkIn` / `transition` / `presence.ts`, `_doFetch`, `api()`, the queue drain, `_sessionNow`, `_windowClosed`, `_rosterView`, `_rosterClock`, `_ciLoadExtra`, the B-17 transient rules, or the `/checkin` / `/attendance` branches of `_invalidate`. If a task seems to need any of these, **stop and report to the orchestrator**; do not work around it. Reviewers check the diff for these names (Lane close task, step "stop-rule grep"). Tasks marked **NEAR-QUEUE** (S3, S9, S11, S15) carry their guard in the task.
- **Stop-rule grep (mechanical, run at every lane close), over non-test source only:** `git diff -U0 <base>..<lane> -- public/index.html src ':(exclude)*.test.ts' ':(exclude)*.contract.ts' | grep -E '^[+-]' | grep -vE '^(\+\+\+|---)' | grep -vE '^[+-]\s*(//|\*|/\*|<!--)' | grep -nE '_doFetch|function api\(|checkIn|transition|presence|queue|_sessionNow|_windowClosed|_rosterView|_rosterClock|_ciLoadExtra'` (header lines and comment-only lines are excluded; test and contract files are excluded because their legitimate lines name `transition`). **A hit is a human look by the lane (the lane says what it is, the reviewer confirms); it is an automatic halt only if it falls inside the body of `transition`, `transitionMany` or `clearPresence`, or in the offline queue / `_doFetch` / `api()` code.** The path-only `+++`/`---` lines never count. (S4 needs no carve-out: see Task L1.2.)
- **The check-in tap must never gain a refusal.**
- No migration. No Supabase/Vercel config. Live systems read-only (SELECT only) until ship. Fictional seed names only; no PII in tests, harnesses, screenshots.
- **Syntax checks: `node --check` only.** Never `require()` or run a console runner (`src/run.js`, `run-digest.js`, `run-camp.js`, `run-messenger.js`, `run-missed.js`, `node src/run-camp.js`). **Never `taskkill /IM`**; stop any server by PID only.
- `public/sw.js`: `CACHE` is bumped once, by L5 (`camp-v163`). L3 edits the `API_RE` line only. Nobody else touches sw.js.
- Camp verify per lane: `npm run typecheck`, `npm test`, `npm run harness`. Console verify: `node --check <file>` per changed file, then `node scripts/test.js <substring> ...` (e.g. `node scripts/test.js verify-camp verify-go-live`) while working, then at lane close the **full** `node scripts/test.js` (the suite is a rule, not a list) and `node scripts/test.js verify-syntax`.
- Anchor on **function names**, not line numbers (they drift once a lane edits). Spec line numbers are for orientation only.
- Copy strings are exact; copy them from the spec verbatim (no rewording, no em dashes added).
- Console branches only from **local `master`**, never `origin/master`. Console worktree sits outside OneDrive and needs a `node_modules` junction.
- Ship order (whole round, not executed here): camp ship (`camp-v163`) -> console release (`release.sh` has no `--help`; unknown flags sign and push; read it first) -> one line to the "home server" session -> H-?7 by P1. Not in Fri 17:30-20:00 or Sun 10:00-12:00. **This plan stops before ship.**
- Subagent caps for this round (`/max`): Opus <=4 live, Sonnet <=6, Haiku <=8, <=10 total; set `model` and `effort` on every Agent call; briefs short, point at files, <=5 lines back.
- Commit messages end with the session's attribution trailers (Co-Authored-By / Claude-Session lines from the session reminder).

## Review Focus

Failure modes the spec implies but no task's tests cover, each pinned to the owning task below as an extra test step:

1. **A person who is both in `/registrants` and `/campers`** (an arrived student re-listed, or a cancelled registrant). Counted once; cancelled stays out. Pinned in Task L1.1 and L1.2.
2. **`newYear` on a day the camp is configured as a single day, at midnight Brisbane** (`startDate == endDate == today`, and "yesterday"). Refused / allowed correctly with Brisbane date, not UTC. Pinned in Task L2.1.
3. **A status panel where every read fails** (offline phone, `/settings` itself failing, 403 for a director on `/import/unallocated`). Renders only the rows it has (with `/settings` failing: the App row alone, `Can't reach the app`), never throws, never blanks the Admin page, and a phone with no signal is never reported as "Database not answering". Pinned in Task L3.5/L3.6.
4. **Console: the app answers `/settings` with 200 but a blank/garbled date**, a camp login that is rejected off-season, or a **missing camp credential**. Rejected login and missing credential always fail loudly; blank date uses the saved window, else no-op with the logged line. Pinned in Task L4.2.
5. **Old console configs** that still hold `camp.startDate/endDate` and names without `{year}`: accepted, ignored, names used as-is; a rolled-back console still reads them. Pinned in Task L4.1 and L4.6.
6. **Console: a literal `{year}` reaching the Elvanto search** (names resolved in the gate but not passed on). Pinned in Task L4.2 (guard + test).
7. **A day-1 director with no open session, or a failed `/status` read** must not read "N churches not arrived" (every church would count). The segment is hidden, not wrong. Pinned in Task L3.4.

---

## Lanes, worktrees, branches, order

Integration: `C:\Users\ThomasPC\wt\camp-handover-int`, branch `camp-handover`. Camp base `c72d605` (`camp-v162`) plus the spec commit.

| Lane | Repo | Branch | Worktree | Branch from | Depends on |
|---|---|---|---|---|---|
| L1 | camp | `hv-l1` | `C:\Users\ThomasPC\wt\camp-hv-l1` | `camp-handover` | none |
| L2 | camp | `hv-l2` | `C:\Users\ThomasPC\wt\camp-hv-l2` | `camp-handover` | none |
| L3 | camp | `hv-l3` | `C:\Users\ThomasPC\wt\camp-hv-l3` | `camp-handover` | none |
| L4 console | console | `hv-l4-console` | `C:\Users\ThomasPC\wt\console-hv-l4` | local console `master` | none (works against today's app) |
| L4 camp | camp | `hv-l4-camp` | `C:\Users\ThomasPC\wt\camp-hv-l4` | `camp-handover` **after L3 is merged** | L3 (reads `IMPORT_LEAD_DAYS`) |
| L5 | camp | `hv-l5` | `C:\Users\ThomasPC\wt\camp-hv-l5` | `camp-handover` after L1-L4 are merged | L1-L4 (docs describe what shipped) |

**Waves:** Wave 1 = L1, L2, L3, L4 console, in parallel (disjoint files/regions; within the caps, reviewers launch as each lane finishes). Wave 2 = L4 camp (after L3 merged). Wave 3 = L5. Then the post-merge gates, then SHIP-READY.md.

**Merge order into `camp-handover`** (`git merge --no-ff hv-lN`, run in the integration worktree, each after its lane review passes and `npm run typecheck && npm test && npm run harness` is green on the merged result): L1 -> L2 -> L3 -> L4 camp -> L5. The console branch `hv-l4-console` merges into local console `master` (fast-forward) after its review; **nothing is pushed or released here**.

Expected textual conflicts: none in `index.html` (regions are disjoint); `public/sw.js` is the only shared file (L3 `API_RE` line, L5 `CACHE` line) and merges cleanly unless the lines are adjacent: if git reports a conflict, keep both edits by hand. `package.json` `harness` entry: only L3 edits it.

## Task 0: Worktree setup (orchestrator)

- [ ] **Step 1: Verify the base.** In `C:\Users\ThomasPC\wt\camp-handover-int`: `git status --short` (empty), `git branch --show-current` (`camp-handover`).
- [ ] **Step 2: `npm ci` in the integration worktree** (it has no `node_modules`; every merge re-run, L5.3, G.1 and G.2 need it). Expected: exits 0.
- [ ] **Step 3: Create camp worktrees for wave 1** from `camp-handover`:
  `git worktree add C:\Users\ThomasPC\wt\camp-hv-l1 -b hv-l1 camp-handover` (same for `hv-l2`, `hv-l3`), then `npm ci` in each. **Every camp worktree gets `npm ci` on creation**, including `camp-hv-l4` (Task L4.8) and `camp-hv-l5` (Task L5.1).
- [ ] **Step 4: Create the console worktree** from LOCAL master: in the console repo, `git worktree add C:\Users\ThomasPC\wt\console-hv-l4 -b hv-l4-console master`. Its `node_modules` is a junction to the main console's (`cmd /c mklink /J <wt>\node_modules <console>\node_modules`; console `CLAUDE.md` says so); if the junction is not possible, `npm ci` there instead.
- [ ] **Step 5: Baseline.** Camp (integration worktree): `npm run typecheck`, `npm test`, `npm run harness`; record counts. Console (`console-hv-l4`): the **full** `node scripts/test.js` once (the suite is a rule, not a list; this is the known-green comparison for Task L4.9). A red baseline stops the round.

---

# Lane L1: arrived-people merge + Data Import screen (Sonnet, standard review)

Worktree `camp-hv-l1`, branch `hv-l1`. Owns: `public/index.html` regions L1-a..L1-g, `src/repositories/in-memory/in-memory.repositories.ts`, `src/repositories/contract/person.contract.ts`, harnesses `accom-export-harness.js`, `import-preview-harness.js`, `l5-harness.js`, `qa-batch2-harness.js`, `person-screen-harness.js`.

Run one harness: `node scripts/<name>-harness.js` (exit 0 = pass). Run one vitest file: `npx vitest run <path>`.

### Task L1.1: Cancel an arrived student; Accommodation counts arrived people (S1, S2)

**Files:**
- Modify: `public/index.html` regions L1-c (`_budLoadRegs` `/campers` merge), L1-d (`RENDER.accom` `Promise.all`), L1-f (`_loadAllocation`)
- Test: `scripts/accom-export-harness.js` (already loads `_loadAllocation`; extend its extract list with `_withCampers` and `RENDER.accom`'s fetch path if it is not extractable, read the file first)

**Interfaces:**
- Produces: `function _withCampers(regs, campers)` (pure; placed just above the Budget loader): returns `[...(regs||[]), ...(campers||[]).filter(c=>!ids.has(c.id))]` where `ids` = ids of `regs`. Used by `_budLoadRegs` (behaviour unchanged), `_loadAllocation` (`regsAll` only), `RENDER.accom` (`window._accomRegs`).

- [ ] **Step 1: Write failing tests** in `accom-export-harness.js`, one per behaviour: (1) `_withCampers` dedupes by id and keeps the registrant copy; (2) arrived camper only in `/campers` appears in `_allocState.regsAll` and not in `_allocState.regs`; (3) a failed `/campers` fetch adds an `_allocErrs` line (label `'Arrived people'`) and the card still renders; (4) the pure room-count function the screen uses, run over `_withCampers(regs,campers)` output: a room holding 8 where 4 are registrants and 4 are campers reads 8/8; (5) the same function: a `/registrants` row with `status:'cancelled'` does not count (`/campers` never returns cancelled people); (6) Review Focus 1: an id present in both lists is counted once; (7) **source-text assertion, as the harness's §11 already does for `RENDER.accom`** (it is async and needs `api()` and the DOM, so it cannot be run in the harness): the `RENDER.accom` source calls `_scoped('/campers')` and `_withCampers(`. Do not improvise a DOM harness.
- [ ] **Step 2: Run** `node scripts/accom-export-harness.js`. Expected: new cases FAIL (`_withCampers` not defined / counts 4/8).
- [ ] **Step 3: Implement** `_withCampers`; make `_budLoadRegs` use it; in `_loadAllocation` add `grab(_scoped('/campers'),'Arrived people')` to its `Promise.all` and build `regsAll` from `_withCampers(allRegs,campers)` (leave `regs` untouched); in `RENDER.accom` add `api(_scoped('/campers'))` to its `Promise.all` and set `window._accomRegs=_withCampers(regs,campers)`. No server change.
- [ ] **Step 4: Run** `node scripts/accom-export-harness.js`. Expected: PASS, all prior cases still pass.
- [ ] **Step 5: Commit** `fix(camp): cancel card and Accommodation include arrived people (B1, B2)`.

### Task L1.2: In-memory person repo resolves the accommodation override on read (S4)

**Deviation from spec S4 (coordinator ruling, 10 Dec):** the in-memory `transition`, `transitionMany` and `clearPresence` are **not edited**. They are the presence write path next to check-in (stop rule). The override is resolved on the in-memory **read path only**, as Supabase does on read (`supabase.people.ts` read: `override ?? kind`). The spec's "return values of transition/transitionMany are resolved" is dropped; those return the stored (raw) object as today.

**Files:**
- Modify: `src/repositories/in-memory/in-memory.repositories.ts` (`InMemoryPersonRepository`: a private read mapper plus `save`/`saveMany` write mapping only)
- Test: `src/repositories/contract/person.contract.ts` (runs for in-memory via `in-memory.contract.test.ts`)

**Interfaces:**
- Produces: private `_view(p)` = `{...p, accommodationKind: p.accommodationOverride ?? p.accommodationKind ?? null, accommodationKindRaw: p.accommodationKind ?? null}`, applied to the results of the read methods `findById`, `findAll`, `search`, `findByChurch`, `findByZone` (and `save`/`saveMany` return values). `save`/`saveMany` store `accommodationKind = p.accommodationKindRaw !== undefined ? p.accommodationKindRaw : p.accommodationKind` and drop `accommodationKindRaw` from the stored copy (so saving a read-back person never writes the resolved kind into the raw column).

- [ ] **Step 1: Read first.** Read `transition`/`transitionMany` in the in-memory repo. If either calls a public read method (`findById`, etc.) and stores its result, the resolved kind would leak into the stored raw column: **stop and report** (do not edit `transition`); the fix then needs a ruling.
- [ ] **Step 2: Write failing contract tests:** (1) a person saved with kind `tent` and override `classroom` reads `accommodationKind:'classroom'`, `accommodationKindRaw:'tent'`; (2) saving that read-back person again keeps the raw `tent`; (3) clearing the override reads `tent` again; (4) after a presence `transition` on a person with an override, a read still gives `classroom` / raw `tent` (no leak through the untouched path); (5) the existing presence and check-in contract cases pass unchanged.
- [ ] **Step 3: Run** `npx vitest run src/repositories/in-memory/in-memory.contract.test.ts`. Expected: FAIL on (1).
- [ ] **Step 4: Implement** `_view` and the `save`/`saveMany` mapping. `git diff -U0` must show **no hunk** inside `transition`, `transitionMany` or `clearPresence`.
- [ ] **Step 5: Run** the same file, then full `npm test` (service tests may pin the old unresolved kind; update only assertions that encode the old bug and say so in the commit message). Expected: PASS.
- [ ] **Step 6: Commit** `fix(camp): in-memory person repo resolves accommodation override on read like Supabase (B4)`.

### Task L1.3: Expired blue card reads "Expired" (S12)

**Files:**
- Modify: `public/index.html` region L1-b (`_blueCardState` and the two `'expiring'` pills)
- Test: `scripts/l5-harness.js`, `scripts/person-screen-harness.js`, `scripts/qa-batch2-harness.js`

**Interfaces:**
- Produces: `_blueCardState(...)` returns `'expired'` when expiry `< localDateISO()`, else `'expiring'` when `< end`, else `'ok'`; `'none'` unchanged. Pill text `Expired`, class `warn`. Every other caller tests `!=='ok'`, so an expired card still counts as missing (do not edit those callers).

- [ ] **Step 1: Stub the clock.** In all three harnesses that extract `_blueCardState`, stub `localDateISO` to one fixed day (never the real clock; `l5-harness.js` currently relies on `2027-03-03`). Run all three; they must still pass before any change (proves the stub is neutral).
- [ ] **Step 2: Write failing tests** in `l5-harness.js` relative to the stub: expiry the day before -> `'expired'`; expiry mid-camp -> `'expiring'`; after camp -> `'ok'`; not collected -> `'none'`. In the other two, existing cases keep their expected labels. Add a source-text assertion that both pill render sites (the two former `'expiring'` pills) render the text `Expired` for `'expired'`.
- [ ] **Step 3: Run** `node scripts/l5-harness.js`. Expected: FAIL (`'expired'` case).
- [ ] **Step 4: Implement** the state and render `'expired'` in both pill sites with its own text.
- [ ] **Step 5: Run** `node scripts/l5-harness.js && node scripts/person-screen-harness.js && node scripts/qa-batch2-harness.js`. Expected: PASS.
- [ ] **Step 6: Commit** `fix(camp): expired blue card reads Expired (B12)`.

### Task L1.4: Data Import screen refreshes after a commit; K1 copy (S9, S13)

**Files:**
- Modify: `public/index.html` regions L1-a (`_invalidate` `'/import'` branch only), L1-e (`downloadAuditExport`, `downloadCsvExport`), L1-g (import commit success block, phantom-churches `warnbox`)
- Test: `scripts/import-preview-harness.js`, `scripts/qa-batch2-harness.js`; unchanged-must-pass: `checkin-flip-harness.js`, `session-queue-harness.js`, `preview-queue-harness.js`, `round-2026-11-07-harness.js`

**Interfaces:**
- Produces: `_invalidate('/import...')` also does `Cache.del('/settings')`; `downloadCsvExport()` returns `true` after `_rlSaveBlob`, `false` in its catch; `downloadAuditExport` is `async`: on `true` -> `Cache.del('/settings')` and, if `_navId==='adminData'`, `RENDER.adminData()`. Commit success calls `_loadAllocation();` beside `_loadImportStamps();`.
- **NEAR-QUEUE guard:** edit the `'/import'` branch only; the `/checkin` and `/attendance` branches stay byte-identical (`git diff` must show no hunk touching them).

- [ ] **Step 1: Write failing tests:** `import-preview-harness.js`: (1) after a POST to `/import/csv` the next `/settings` read is a network read (cache miss); (2) commit success calls `_loadAllocation`; (3) the phantom block text contains `the import is the next step` and keeps the plural logic (1 church -> `1 unrecognised church in the Form file`, 2 -> `2 unrecognised churches`). `qa-batch2-harness.js`: add stubs for `Cache`, `_navId`, `RENDER` to its context, then (4) a successful audit download clears `/settings`; (5) a failed one does not. Existing cases still pass.
- [ ] **Step 2: Run** `node scripts/import-preview-harness.js && node scripts/qa-batch2-harness.js`. Expected: new cases FAIL.
- [ ] **Step 3: Implement** the three changes and the copy: `${phantoms.length} unrecognised church${phantoms.length===1?'':'es'} in the Form file. Set the zone and username base, then create them. Creating saves the churches and their logins now; the import is the next step.` Leave `_NEW_LOGINS_HINT` alone.
- [ ] **Step 4: Run** the two harnesses above plus the four unchanged ones. Expected: PASS.
- [ ] **Step 5: Commit** `fix(camp): Data Import and Last exported refresh after commit; phantom-church copy (B9, K1)`.

### Task L1.5: Lane close (L1)

- [ ] **Step 1: Verify:** in `camp-hv-l1`: `npm run typecheck && npm test && npm run harness`. Expected: all green.
- [ ] **Step 2: Stop-rule grep** (Global Constraints form; base `camp-handover`, lane `hv-l1`; over `public/index.html` and `src/`, non-test, non-comment lines): any hit is listed for the reviewer. Also `git diff --stat camp-handover..hv-l1` shows `presence.ts` untouched and `git diff -U0` shows no hunk inside `transition`, `transitionMany` or `clearPresence` of the in-memory repo (that one is an automatic halt).
- [ ] **Step 3: Review** (see matrix): one combined reviewer (code + robustness + `/ponytail-review` on `git diff camp-handover..hv-l1`), Sonnet, standard. Fix findings via a fresh Sonnet fixer if the lane context is near 190k.
- [ ] **Step 4: Merge** into `camp-handover` (`git merge --no-ff hv-l1`) in the integration worktree; re-run step 1 there.

---

# Lane L2: roll-over (`newYear`) + Home dates (Opus, deep review)

Worktree `camp-hv-l2`, branch `hv-l2`. Owns: `src/services/admin.service.ts`, new `src/services/new-year.handover.test.ts`, `public/index.html` regions L2-a (`_modeReminderHtml`), L2-b (`doNewYear` catch), `scripts/l2-nav-harness.js`. **Irreversible wipe and minors' incidents: deep review on Opus.**

Server test: `npx vitest run src/services/new-year.handover.test.ts` (memory container via `buildMemoryContainer()`; model on an existing `newYear` test: find with `grep -rln "newYear" src --include=*.test.ts`). Harness: `node scripts/l2-nav-harness.js`.

### Task L2.1: `newYear` refused on a camp day, before anything is written (S8)

**Files:**
- Create: `src/services/new-year.handover.test.ts`
- Modify: `src/services/admin.service.ts` (`newYear`; pattern is `setMode` and `isCampDay`)

**Interfaces:**
- Produces: in `newYear`, after the admin check: `const current = await settingsService.get(); if (isCampDay(current)) throw new BadRequestError('Camp is running. The roll-over is locked until after the last camp day.');` before `assertExported` and before any write. The old bare `await settingsService.get()` further down is replaced by this single read. Any mode, not only at-camp.

- [ ] **Step 1: Write failing tests** (admin actor, seeded people, a saved audit export so `assertExported` would pass, defaults snapshot saved): (1) dates set to today (Brisbane) -> rejects with exactly that message; (2) after the refusal, people, incidents, `lastExportedAt` and both lock flags are unchanged; (3) dates ending yesterday -> goes through; (4) Review Focus 2, using `vi.useFakeTimers()` / `vi.setSystemTime(...)` (`isCampDay(s, at = new Date())` reads the real clock): at `2026-12-09T14:30:00Z` (= 00:30 Brisbane on the 10th, the case that separates UTC from Brisbane) `startDate == endDate == '2026-12-10'` is refused and `endDate == '2026-12-09'` is allowed. **Every fixture also sets `checkInDays`** (`isCampDay` spans `startDate`, `endDate` and each `checkInDays` entry, so a seeded future `checkInDays` would keep an "ended yesterday" fixture a camp day). Restore real timers in `afterEach`.
- [ ] **Step 2: Run** `npx vitest run src/services/new-year.handover.test.ts`. Expected: FAIL (roll-over succeeds on a camp day).
- [ ] **Step 3: Implement** the guard as specified.
- [ ] **Step 4: Run** the file, then `npx vitest run src/services` for existing `newYear` tests. Expected: PASS (adjust only tests whose fixtures used a camp-day date, state so in the commit).
- [ ] **Step 5: Commit** `fix(camp): New Year refused on a camp day (B8)`.

### Task L2.2: `newYear` deletes incidents and turns both logins locks off (S5, S6)

**Files:**
- Modify: `src/services/admin.service.ts` (`newYear` purge `Promise.all` and the `patchSingleton` settings patch)
- Test: `src/services/new-year.handover.test.ts`

**Interfaces:**
- Produces: purge list gains `incidentRepo.deleteAll(),` with the comment `// Handover B5: last camp's incident summaries about minors must not cross years. The export guard above has already put them in the audit workbook (EST-Q6).`; the settings patch gains `churchLoginLocked: false, zoneLeaderLoginLocked: false,`. `churchSessionsValidFrom` is not touched.

- [ ] **Step 1: Write failing tests:** (1) one incident before `newYear` -> zero after; (2) both locks `true` before -> both `false` after; (3) a church temp password returned by the result logs in through the memory container's login service; (4) `churchSessionsValidFrom` is unchanged by the roll-over.
- [ ] **Step 2: Run** the file. Expected: FAIL on (1) and (2).
- [ ] **Step 3: Implement** both additions exactly as above.
- [ ] **Step 4: Run** the file and `npx vitest run src/services`. Expected: PASS.
- [ ] **Step 5: Commit** `fix(camp): New Year deletes incidents and clears login locks (B5, B6)`.

### Task L2.3: Home says "Set next camp's dates" after a roll-over (S7)

**Files:**
- Modify: `public/index.html` region L2-a (`_modeReminderHtml`)
- Test: `scripts/l2-nav-harness.js` (already loads `_modeReminderHtml`)

**Interfaces:**
- Produces: new first branch `if(CAMP_MODE==='pre-camp'&&end&&today>end)`: admin -> a `hrow remind` button with text `Last camp ended ${_dm(end)}. Set next camp's dates` calling `go('adminSettings')`; director -> plain text `Last camp ended ${_dm(end)}. An admin sets next camp's dates.` No date shifting.

- [ ] **Step 1: Write failing tests:** (1) pre-camp, end yesterday, admin -> that button text and `go('adminSettings')`; (2) director -> plain text, no button; (3) pre-camp, start in 2 days, end in future -> old `Camp starts ... Switch to camp mode` unchanged; (4) at-camp, end past -> old `Camp finished ... Export` unchanged.
- [ ] **Step 2: Run** `node scripts/l2-nav-harness.js`. Expected: (1), (2) FAIL.
- [ ] **Step 3: Implement** the branch as specified.
- [ ] **Step 4: Run** the harness. Expected: PASS.
- [ ] **Step 5: Commit** `feat(camp): Home asks admin to set next camp's dates after roll-over (B7)`.

### Task L2.4: Stale-export refusal says why (S10)

**Files:**
- Modify: `public/index.html` region L2-b (`doNewYear` catch, the `includes('export')` branch)
- Test: `scripts/l2-nav-harness.js` (add `doNewYear` to its extract list if no harness loads it)

**Interfaces:**
- Produces: in that branch, when `/newer than the last audit export/i.test(e.message)` toast (error style) `There are check-ins, notes, first-aid records or incidents newer than the last audit export. Download the audit workbook again (Step 1 on this page), then roll over again.`; otherwise the existing Step 1 line. Server text unchanged.

- [ ] **Step 1: Write failing tests:** (1) stale server message -> exactly the copy above; (2) bare `No audit export since the last wipe` -> the old Step 1 line; (3) the S8 message `Camp is running. The roll-over is locked until after the last camp day.` is shown verbatim by the final branch (contains neither "export" nor "snapshot").
- [ ] **Step 2: Run** `node scripts/l2-nav-harness.js`. Expected: (1) FAIL.
- [ ] **Step 3: Implement** as specified. Do not touch `adminReset` or the reset-log modals.
- [ ] **Step 4: Run** the harness. Expected: PASS.
- [ ] **Step 5: Commit** `fix(camp): roll-over stale-export refusal names the cause (B10)`.

### Task L2.5: Lane close (L2)

- [ ] **Step 1: Verify:** `npm run typecheck && npm test && npm run harness` in `camp-hv-l2`. Expected: green.
- [ ] **Step 2: Stop-rule grep** (Global Constraints form; base `camp-handover`, lane `hv-l2`); also confirm `git diff --stat` touches only the L2 files listed above.
- [ ] **Step 3: Review:** one combined reviewer (code + robustness + `/ponytail-review`), **Opus, deep**. Brief must name: irreversible wipe ordering (guard before any write), incident deletion, lock flags, Brisbane date handling.
- [ ] **Step 4: Merge** `hv-l2` into `camp-handover`; rerun step 1 there.

---

# Lane L3: status panel + H-?4 + H-?9 + Retry-After (Sonnet, standard review)

Worktree `camp-hv-l3`, branch `hv-l3`. Owns: `public/index.html` regions L3-a (`_digestCardHtml`, `_renderDirectorDigest`), L3-b (new `STATUS PANEL` block above `RENDER.admin`, one slot in the `paint('admin',...)` template, one call after it), L3-c (`switchMode` at-camp `changes` string), L3-d (`_csGather`); `src/api/http/express-adapter.ts` + `.test.ts`; `public/sw.js` **`API_RE` line only**; new `scripts/status-panel-harness.js` plus its entry in `package.json` `harness`.

### Task L3.1: Login throttle shows the wait (S3) — NEAR-QUEUE, server-side only

**Files:**
- Modify: `src/api/http/express-adapter.ts` (the 429 body near the login limiter)
- Test: `src/api/http/express-adapter.test.ts`

**Interfaces:**
- Produces: `const mins=Math.max(1,Math.ceil(retryAfter/60));` and the 429 message `Too many sign-in attempts. Try again in ${mins} min. A new password won't unlock it sooner.` (code stays `RATE_LIMITED`; same `retryAfter` as the header). **No SPA change; `_doFetch`/`api()` untouched.**

- [ ] **Step 1: Write failing tests** (each uses its own unique username: `loginLimiter` is a module singleton): (1) after 15 failed logins the 16th returns 429, a `Retry-After` header, and a message containing `Try again in 15 min`; (2) `retryAfter` 20 s yields `Try again in 1 min` (never 0).
- [ ] **Step 2: Run** `npx vitest run src/api/http/express-adapter.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** as specified.
- [ ] **Step 4: Run** the file. Expected: PASS.
- [ ] **Step 5: Commit** `fix(camp): sign-in throttle message shows the wait (B3)`.

### Task L3.2: Check-in status PNG ignores an unopened session (S11) — NEAR-QUEUE, read-only

**Files:**
- Modify: `public/index.html` region L3-d (`_csGather`)
- Create: `scripts/status-panel-harness.js` (extracts `_csStarted`; later tasks extend it)
- Modify: `package.json` (`harness` script: append `&& node scripts/status-panel-harness.js`)

**Interfaces:**
- Produces: `function _csStarted(s,today,now){if(s.day!==today)return s.day<today;return now>=(s.id.endsWith('~am')?((SETTINGS||{}).checkinWindowAmStart||'06:00'):((SETTINGS||{}).checkinWindowPmStart||'12:00'));}` (the PM setting exists and defaults to `'12:00'`, so a changed window is honoured) placed above `_csGather`; `_csGather` filters `daySessions` with it using `localDateISO()` and `brisbaneNowTime()`; when nothing has started on the chosen day, toast `No check-in session has started on that day yet`. **Do not call or edit `_sessionNow` / `_windowClosed` / `_rosterClock`.**

- [ ] **Step 1: Create the harness** modelled on `scripts/l2-nav-harness.js` (function extraction by name, no browser) with failing tests: (1) today 10:20 -> AM kept, PM dropped; (2) yesterday -> both kept; (3) tomorrow -> none; (4) `checkinWindowPmStart` set to `'13:00'` -> a PM session at 12:30 today is dropped.
- [ ] **Step 2: Run** `node scripts/status-panel-harness.js`. Expected: FAIL (`_csStarted` not defined).
- [ ] **Step 3: Implement** the helper, wire `_csGather`, add the harness to `package.json`.
- [ ] **Step 4: Run** `node scripts/status-panel-harness.js`. Expected: PASS.
- [ ] **Step 5: Commit** `fix(camp): Check-in status PNG skips sessions not yet started (B11)`.

### Task L3.3: Camp-mode confirm sheet names the deletion (S14)

**Files:**
- Modify: `public/index.html` region L3-c (`switchMode`)
- Test: `scripts/status-panel-harness.js` (extracts `switchMode` with a stub `modal`)

**Interfaces:**
- Produces: the `newMode==='at-camp'` `changes` string appends ` It also deletes all first-aid and prayer records logged before camp.` after `You can't switch back until camp ends.` No other change.

- [ ] **Step 1: Write failing tests:** (1) the at-camp sheet contains `deletes all first-aid and prayer records`; (2) the back-to-before-camp sheet does not.
- [ ] **Step 2: Run** `node scripts/status-panel-harness.js`. Expected: (1) FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `fix(camp): camp-mode confirm names the pre-camp record deletion (K8)`.

### Task L3.4: "N churches not arrived yet" on arrival day (S15, H-?9) — NEAR-QUEUE, read-only

**Files:**
- Modify: `public/index.html` region L3-a (`_digestCardHtml`, `_renderDirectorDigest`)
- Test: `scripts/status-panel-harness.js`

**Interfaces:**
- Produces: `function _churchesNotArrived(roster,regs)` -> number: set of truthy `churchName` over `regs` with `kind!=='leader'&&status!=='cancelled'`, minus every `r.church` in `roster`; size returned. In `_renderDirectorDigest`, only when `CAMP_MODE==='at-camp'&&_realCampDayNumber()===1`, after the status roster it already reads, call `api(_scoped('/registrants')).catch(()=>null)` (same cached key as Home; no new query string) and fill a fifth digest segment `<span id="digestNotArrived"></span>` with `${n} church${n===1?'':'es'} not arrived yet`; tap `gotoTab('checkin')`; empty and hidden when `n` is 0 or the read fails. **`n` is computed only when the roster was actually read** (the digest reads it only `if(session)`; with no open session, e.g. day 1 before the PM session opens, or a failed `/status`, `roster` is empty and every church would count as "not arrived"): in those cases the segment is **hidden, not wrong**. Read-only; the tap path is untouched. Confirm `RosterEntry.church` is the church **name** by reading the digest's existing grouping before writing the test fixtures.

- [ ] **Step 1: Write failing tests:** 3 churches, 1 with someone on the roster, 1 with only a cancelled registrant -> `1`; leaders ignored; an unallocated person (no `churchName`) is not counted; day 2 -> the segment is not filled; failed `/registrants` read -> segment empty, no throw; **day 1 with no current session -> segment empty (Review Focus 7)**; day 1 with a failed `/status` read -> segment empty; source-text check that `_digestCardHtml` contains `id="digestNotArrived"` and the segment taps `gotoTab('checkin')`.
- [ ] **Step 2: Run** `node scripts/status-panel-harness.js`. Expected: FAIL.
- [ ] **Step 3: Implement** helper and wiring.
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(camp): arrival-day line for churches not arrived yet (H-?9)`.

### Task L3.5: Status rows, pure (S16 logic)

**Files:**
- Modify: `public/index.html` region L3-b (new block `/* ===== STATUS PANEL (handover H-?4) ===== */` directly above `RENDER.admin`)
- Test: `scripts/status-panel-harness.js`

**Interfaces:**
- Produces: `const IMPORT_LEAD_DAYS=90; // keep equal to the console's CAMP_IMPORT_LEAD_DAYS (src/state.js); must stay under ~120 (Elvanto's 4-month Upcoming view)` (L4 camp reads it; keep this exact name). `function _statusRows(x)` -> `Array<{id,name,state:'ok'|'warn'|'bad',value,means,todo}>` (pure; no `api`, no DOM), input `x={role,mode,today,now,s,ready,unalloc,review,alerts,failed15,notArrived,usersNewest}` where any field that could not be read is `null` and its row is omitted. Row ids, show-when, state rules and the exact `value`/`means`/`todo` copy are the spec's §S16 table (copy verbatim; `Late · ` prefix on Imports when late; Setup is first-match-wins (a),(b),(c)). Director gets `Ask an admin to ...` + the admin line with its first word lower-cased and the screen path dropped for Imports, Unallocated and Setup. `function _statusPill(rows)` -> `'All good' | 'Check' | 'Act now'` (worst row wins). Imports rule uses `IMPORT_LEAD_DAYS`, Brisbane `now >= '09:30'` and the Form stamp's Brisbane date, taken with `localDateISO(stampIso)` (Brisbane-anchored; `_clockTz` defaults to `Australia/Brisbane`; never `toISOString().slice(0,10)`). App row input `x.ready` is one of `'ok' | 'down' | 'unknown' | 'n/a'`: `'down'` (red, "Database not answering") **only** when the server answered non-2xx; `'unknown'` is a **warn** row `Can't reach the app` (means: `This phone could not reach the app. It may be this phone's signal, not the app.`; to do: `Check the phone's signal or switch to mobile data, then reload. If other phones fail too, follow the "Camp is broken" box on the run-sheet.`), never "down".

- [ ] **Step 1: Write failing tests**, one per cell of the spec's rule table: imports ok / late / never / outside window / before 09:30 / **a Form stamp late on the previous UTC day that is today in Brisbane counts as arrived**; app ok / down / unknown (`Can't reach the app`, warn, pill `Check`, never "Database not answering") / `n/a`; alerts all-on / one-off at-camp (warn) / one-off pre-camp (ok); unallocated 0 / >0 pre-camp warn / >0 at-camp bad; needs review shown pre-camp only; failed sign-ins inside / outside 15 min; churches-not-arrived day 1 only; setup (a), (b), (c) and ok; a `null` input leaves its row out (Review Focus 3); director gets no Alerts/Failed rows and gets the `Ask an admin to ...` wording; pill = worst row.
- [ ] **Step 2: Run** `node scripts/status-panel-harness.js`. Expected: FAIL (`_statusRows` not defined).
- [ ] **Step 3: Implement** `_statusRows`, `_statusPill`, `IMPORT_LEAD_DAYS` in the new block.
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(camp): status panel rules (H-?4)`.

### Task L3.6: Status panel render, load and wiring on Admin (S16 UI)

**Files:**
- Modify: `public/index.html` region L3-b (`_statusPanelHtml`, `_loadStatusPanel`, one `<div id="statusPanel"></div>` as the first element of the `paint('admin',...)` template, one `_loadStatusPanel()` call right after `paint`); `public/sw.js` `API_RE` line only (add `ready` to the alternation)
- Test: `scripts/status-panel-harness.js`

**Interfaces:**
- Consumes: `_statusRows`, `_statusPill` (Task L3.5); existing `_pushReached(devs)`, `_readyState(u,devs).failedTimes`, `_churchesNotArrived` (Task L3.4), `dtFmt`.
- Produces: `function _statusPanelHtml(rows)` (variant A checklist from `C:\dev\camp-review\handover\proto\index.html`: header `Camp status` + pill, a row per line, tap opens What it means / What to do, rows not `ok` start open; existing tokens `--ok --warn --bad` and `.pill`, no new colours, no new controls); `async function _loadStatusPanel()` gathers in parallel and turns each read failure into `null`: `/settings` (cached), `api('/ready',{noCache:true})` mapped to `x.ready`: `'ok'`; `'n/a'` when `db==='n/a'`; `'down'` **only when the thrown error carries a 5xx `status`** (the server answered); any failure with no response (offline, timeout, `transient` without a status) -> `'unknown'`, never `'down'`; `/import/unallocated` (length), pre-camp only `_scoped('/registrants?includeCancelled=1')` (needs-review count = `needsReview&&status!=='cancelled'`), admin only `/accounts/users` + `/push/devices`, at-camp day 1 only the S15 data. **Alerts input:** join per user as `RENDER.whosReady` does (`by=(dev&&dev.byUser)||{}`; a church login is "on" when `_pushReached(by[u.id])` is true; `total` = church logins in `/accounts/users`); do not re-derive. Shown to admin and director on the Admin page only; renders nothing when `PREVIEW_MODE||ACCOUNT_PREVIEW`, for other roles, or on Home.

- [ ] **Step 1: Write failing tests:** (1) `_statusPanelHtml` renders the header, pill, one row per input, `not ok` rows open; (2) `_loadStatusPanel` renders nothing in a preview and nothing for another role; (3) with every read rejecting with no status (offline), it renders the App row as `Can't reach the app` and nothing else, does not throw, and never says "Database not answering"; with `/settings` alone failing it renders the App row only; a `/ready` rejection carrying `status:503` -> `'down'` (Review Focus 3); (3b) the Alerts join: 2 church logins, 1 with a reached device -> `1 of 2 church logins`; (4) a director whose `/import/unallocated` read rejects gets no Unallocated row; (5) `ready` is matched by `API_RE` in `public/sw.js` (extract the regex text; test `/ready` matches).
- [ ] **Step 2: Run** `node scripts/status-panel-harness.js`. Expected: FAIL.
- [ ] **Step 3: Implement** the three functions and wiring; edit only the `API_RE` line in sw.js.
- [ ] **Step 4: Run** `node scripts/status-panel-harness.js && npx vitest run src/api/http/sw-api-re.l710.test.ts` (use `git ls-files | grep sw-api-re` for the real path). Expected: PASS. Flag layout for the screenshot gate; do not start a dev server or drive a browser here.
- [ ] **Step 5: Commit** `feat(camp): Camp status panel on Admin (H-?4, K9)`.

### Task L3.7: Lane close (L3)

- [ ] **Step 1: Verify:** `npm run typecheck && npm test && npm run harness` in `camp-hv-l3`. Expected: green (harness count +1).
- [ ] **Step 2: Stop-rule grep** (Global Constraints form; base `camp-handover`, lane `hv-l3`), plus confirm the `sw.js` diff is the `API_RE` line only and `_csGather`'s edit does not mention `_sessionNow`/`_windowClosed`/`_rosterClock`.
- [ ] **Step 3: Review:** one combined reviewer (code + robustness + `/ponytail-review`), Sonnet, standard.
- [ ] **Step 4: Merge** `hv-l3` into `camp-handover`; rerun step 1 there. **Only now** create the L4 camp worktree (Task L4.8).

---

# Lane L4: console dates + naming, both repos (Sonnet, deep review)

Console worktree `C:\Users\ThomasPC\wt\console-hv-l4` (branch `hv-l4-console` from local `master`), camp worktree `camp-hv-l4` (branch `hv-l4-camp`, created from `camp-handover` after L3 merges). Console owns: `src/my-youth-camp.js`, `src/run-camp.js`, `src/state.js`, new `src/camp-gate.js` (not in the spec's list), `src/schedule.js`, `src/readiness.js`, `src/setup-steps.js`, `src/elvanto.js` (events `nav` and `assertNoUnresolvedYear` only), `src/run-settings.js`, `gui/server.js` (`/api/camp/schedule/register`), `gui/public/camp.js`, `gui/public/copy.js`, `gui/public/setup-move.js`, `src/go-live.js`, `friday-check/gather.js`, `friday-check/checks/sync.js`, their spike tests, and docs (`debug.md`, `docs/areas/jobs-digest.md`, `docs/areas/config-site.md` lines on camp dates).

**Console conventions:** read `spike/CLAUDE.md` first. Every new spike redirects `LOCALAPPDATA` to a temp dir before the first `require` (copy the header of `spike/verify-camp.js`), sets `ELVANTO_SYNC_NO_SMTP=1`, uses fictional data only. A new `spike/verify-*.js` is picked up by `scripts/test.js` automatically. Run one: `node scripts/test.js verify-camp-dates`.

**Runner rule, and what was found.** New tests never `require` `src/run-camp.js`: the gate decision lives in a new pure module `src/camp-gate.js` with injected dependencies (the one addition to the spec's file list; it stays inside L4's area; ruled by the coordinator). `src/run-camp.js` **does** have a `require.main === module` guard (checked at 10 Dec: it wraps `refuseIfLiveElsewhere`, the watchdog and `main()`; the top level only defines functions and constants), so the **existing** `spike/verify-camp.js` require (§8, §12, §13) has no side effects and stays exactly as it is. **Do not move `isInsideCampWindow` and do not retarget `verify-camp.js` §8** (coordinator ruling). The gate has its own small window comparison; `isInsideCampWindow` stays exported and untouched (it becomes unused by the gate; leave it, a later round can delete it). The suite itself spawns runners as child processes under a sentinel `LOCALAPPDATA` with `ELVANTO_SYNC_NO_SMTP=1` (`verify-section-missing.js`, `verify-module-off-2_8.js`); that is existing suite behaviour, run only through `scripts/test.js`, never by hand.

**State key (named, so fixtures can write it literally):** saved dates live in `state.json` under **`campDates`**: `{ startDate, endDate, year, readAt }`. Recorders follow the existing re-read pattern (`withShape(load())` then `saveMerged`, like `recordCampDryRunPass`): `run-camp.js` holds a stale `s` for the whole run, and a stale copy must never erase saved dates.

### Task L4.1: Pure date maths, names and saved dates in `state.js` (S17 steps 2, 4)

**Files:**
- Modify: `src/state.js`
- Create: `spike/verify-camp-dates.js`

**Interfaces:**
- Produces (all exported from `src/state.js`): `const CAMP_IMPORT_LEAD_DAYS = 90; // keep equal to the camp app's IMPORT_LEAD_DAYS; must stay under ~120: the events screen reads Elvanto's "Upcoming (4 Months)" view`; `addDaysISO(ymd: string, n: number): string` (through `Date.UTC(y, m-1, d, 12)`, no timezone maths); `recordCampDates({startDate, endDate, year}): void` (re-reads state itself, stores `campDates` with `readAt`; takes no stale state argument); `lastCampDates(state): {startDate,endDate,year,readAt}|null`; `campImportWindow(saved): {startDate,endDate}|null` = `{startDate: addDaysISO(saved.startDate, -CAMP_IMPORT_LEAD_DAYS), endDate: saved.endDate}`, `null` for nothing saved **or a malformed date**; `resolveCampNames(cfg, year): {formName, eventName}` replacing `{year}`; a name without `{year}` is returned as-is; `withCampNames(settings, year)` (see Task L4.2). **`saveMerged` pass-through:** add `campDates` to the block that already carries `resumable` (same few lines), so a stale object saved by a long-running run cannot write an older `campDates` over a newer read.

- [ ] **Step 1: Write failing tests** in `spike/verify-camp-dates.js` §1: **`saveMerged` called with a stale object (older `campDates`, or none) keeps the newer `campDates` on disk;** `addDaysISO('2027-01-15', -90) === '2026-10-17'` (month and year boundary); a leap-day case (`addDaysISO('2028-03-01', -90)`) and a forward year boundary (`addDaysISO('2026-12-20', 30) === '2027-01-19'`); window start = saved start - 90, end = saved end; `campImportWindow(null) === null` and `campImportWindow({startDate:'garbage',endDate:'2027-01-01'}) === null`; record then `lastCampDates` round-trips and returns `null` before any record; **a recorder holding a stale state object cannot erase saved dates, and an unrelated recorder (`recordCampDryRunPass`) preserves them**; `{year}` replaced in both names; a name without `{year}` unchanged (Review Focus 5); `resolveCampNames` output (`YOUTH CAMP 2027 |`) survives the forms `%2D` encoding path unchanged (call the same encoder `elvanto.js` uses; find it by grep).
- [ ] **Step 2: Run** `node scripts/test.js verify-camp-dates`. Expected: FAIL.
- [ ] **Step 3: Implement** in `state.js` (extend its existing load/save; keep the state file backward compatible).
- [ ] **Step 4: Run** `node --check src/state.js && node scripts/test.js verify-camp-dates`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(console): camp date maths, saved dates and {year} names (H-?3)`.

### Task L4.2: Camp gate reads dates from the app; resolved names reach Elvanto (S17 steps 3, 4)

**Files:**
- Create: `src/camp-gate.js`
- Modify: `src/my-youth-camp.js` (add exported `async function readSettings(session)` -> `{startDate,endDate,year}` via `api(session,'GET','/settings')`), `src/run-camp.js` (wire the gate and the names), `src/elvanto.js` (`assertNoUnresolvedYear` only, called from `runCampExport` and `runFormExport`; the events `nav` is Task L4.3), `spike/verify-camp-dates.js`
- Unchanged on purpose: `isInsideCampWindow`, `spike/verify-camp.js` §8.

**Interfaces:**
- Consumes: Task L4.1 exports; `login()` and `SyncError`/`CATEGORY`; `state.scheduledSucceededToday`; `configStore.isPlaceholder`.
- Produces in `src/camp-gate.js` (this file holds `decideCampGate` only): `async function decideCampGate({trigger, settings, today, s, loginCamp, readSettings, recordDates, lastDates}) -> {action:'run'|'noop', note?, year?, error?:SyncError, warn?}` (all I/O injected; `loginCamp()` does the credential read **and** the login; the gate's login is only to read the dates, so **no `session` is returned** and `uploadPhase` logs in as it does today: a run makes two camp logins, harmless and left as is).
- Produces in `src/state.js` (Task L4.1, next to `resolveCampNames`, so `camp-gate.js` stays decision-only): `withCampNames(settings, year) -> settings` = `{...settings, camp:{...settings.camp, ...resolveCampNames(settings.camp, year)}}` (returns a new object; never mutates `settings`).
- Produces in `src/elvanto.js`: exported `assertNoUnresolvedYear(scope: string): void`: throws `SyncError(CATEGORY.INTERNAL, 'camp name still contains {year}: the year was not resolved')` when the scope string contains a literal `{year}`.
- **Gate order in `main()`:** b (enabled) -> d (same-day, scheduled only: a second try after a success makes no login) -> **Elvanto-placeholder gate (`configStore.isPlaceholder`, moved up from its current position, and a placeholder camp URL counts too; keeps `verify-section-missing.js` hitting `config-gate` first)** -> c (dates). Everything after gate c is unchanged.
- **Gate c decision table** (all rows: manual runs are never gated, but still fail loudly where marked):

| Situation | Scheduled | Manual |
|---|---|---|
| Camp credential missing/unreadable | `error` (`SyncError` INTERNAL, no Elvanto session opened), inside or outside any window | same (`error`) |
| Login rejected (`AUTH_REJECTED`, incl. 429) | `error` = the login's `SyncError`, inside or outside any window, with or without saved dates | same (`error`) |
| **Any other login failure** (network, 5xx at login) | takes the "Other read failure" rows below | same |
| Read OK with both dates | `recordDates`; window = `campImportWindow(app dates)`; inside -> `run`; outside -> `noop` `no-op: outside the camp import window (start to end)` | `run`, `warn` when outside |
| Other read failure (network, 5xx, blank/garbled date) with saved dates | inside the saved window -> `error` (email as today); outside -> `noop` `no-op: camp app dates unreadable (<category>); last saved window ${start} to ${end} is not today` | `run` with `warn` |
| Other read failure, nothing saved | `noop` `no-op: camp app dates have never been read (<category>)` | `run` with `warn` |

- **Names wired all the way to the search.** After gate c, `run-camp.js` does `settings = withCampNames(settings, year)` (year = the app's, else the saved one) **before** `exportPhase(settings)` and `uploadPhase`, so `src/elvanto.js` `runCampExport` (which reads `settings.camp?.[screen.scopedBy]`) and every `runFormExport` caller receive the substituted names. Grep `formName`/`eventName` for any other reader (e.g. the GUI `camp.js`, the readiness/preview code) and say in the commit which were checked.

- [ ] **Step 1: Write failing tests** in `spike/verify-camp-dates.js` §2 with injected stubs (no network, no runner require): every row of the table above (read OK inside and outside; login rejected with and without saved dates, inside and outside; credential missing -> `error` INTERNAL and `login`/`readSettings` never called after it; other failure inside saved window -> `error`; outside -> the exact `no-op` note; never saved + network failure -> the `never been read` note; a 200 with a blank date -> treated as unreadable; **a stubbed `loginCamp` that throws a NETWORK error -> the "other read failure" row, not `error` when outside the saved window**); gate d: a second scheduled try after a success makes **zero** `loginCamp` calls; a manual run outside the window -> `run` with `warn`; a manual run with a rejected login -> `error`. **Names:** (`withCampNames` is imported from `src/state.js`) `resolveCampNames(undefined, 2027)` and `withCampNames({}, 2027)` do not throw (manual run with the `camp` section missing); `assertNoUnresolvedYear(undefined)` does not throw (the existing "is not set" guard owns that case); `withCampNames` output has no `{year}` in `camp.formName`/`camp.eventName`; `assertNoUnresolvedYear('YOUTH CAMP {year} |')` throws; `assertNoUnresolvedYear(withCampNames(...).camp.formName)` does not (this is the test that fails if a literal `{year}` ever reaches the search); source-text assertion that `run-camp.js` calls `withCampNames(` before `exportPhase(` and that `runCampExport` calls `assertNoUnresolvedYear`.
- [ ] **Step 2: Run** `node scripts/test.js verify-camp-dates`. Expected: FAIL (`src/camp-gate.js` missing).
- [ ] **Step 3: Implement** `camp-gate.js`, `readSettings`, `assertNoUnresolvedYear`, and the `run-camp.js` wiring (read the file first; the placeholder gate moves up, nothing else after gate c changes).
- [ ] **Step 4: Run** `node --check src/camp-gate.js && node --check src/run-camp.js && node --check src/my-youth-camp.js && node --check src/elvanto.js && node scripts/test.js verify-camp verify-camp-dates verify-section-missing verify-module-off`. Expected: PASS, with `verify-camp.js` unmodified. The `run-camp.js` wiring cannot be executed by us; it is covered by the source-text assertions, `node --check`, the suite's spawned `verify-section-missing`, and the reviewer.
- [ ] **Step 5: Commit** `feat(console): camp import window and names come from the app (H-?3)`.

### Task L4.3: Events refuse an ambiguous match (S17 step 5)

**Files:**
- Modify: `src/elvanto.js` (events `nav` only, after the existing `waitFor`, never instead of it)
- Test: `spike/verify-camp-dates.js`

**Interfaces:**
- Produces: exported pure `assertSingleMatch(hrefs: string[], what: string): number` (dedupes, returns the distinct count; throws `SyncError(CATEGORY.SELECTOR_NOT_FOUND, 'more than one Elvanto event matches the camp event name - rename the side event or make the name longer')` when more than one distinct href). The `nav` collects the `href` of every matching link, calls it, and logs `events matched: N distinct` on every run (dry runs included).
- **Timing (debug.md §Q: a count read right after `.first().waitFor()` is a snapshot):** the all-links read happens after the view that actually holds the event has settled. `waitFor` today covers only the first (upcoming) attempt; when the event is not there, the code goes to `#v:past` and straight to `click` with no wait. Add a `waitFor` on the first matching link in the past view too, and a short settle (network idle or a bounded wait, never an open-ended sleep) before collecting hrefs. The unit test cannot prove this: **the live dry run in the ship order is the only real check.**

- [ ] **Step 1: Write failing tests:** one href -> returns 1; two links with the same href -> returns 1; two distinct hrefs -> throws `SELECTOR_NOT_FOUND`; the returned count is the number the log line carries (test the formatter or the returned value); source-text assertion that the past-view branch contains a `waitFor` before the href collection.
- [ ] **Step 2: Run** `node scripts/test.js verify-camp-dates`. Expected: FAIL.
- [ ] **Step 3: Implement** and wire into the events `nav`.
- [ ] **Step 4: Run** `node --check src/elvanto.js && node scripts/test.js verify-camp-dates verify-camp`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(console): refuse an ambiguous Elvanto event match (H-?3)`.

### Task L4.4: Readiness reads the saved app dates (S17 step 6)

**Files:**
- Modify: `src/readiness.js` (camp row; delete the `!hasWindow` branch)
- Test: `spike/verify-camp-dates.js`, and every existing spike that pinned the old text (`grep -l "start/end dates" spike/*.js`; `verify-readiness.js` has a camp fixture)

**Interfaces:**
- Produces: saved dates -> ok `registered and enabled - dates from the camp app (${start} to ${end}, read ${dtFmt(readAt)})`; never read -> warn `Enabled, but the camp app's dates have not been read yet - check the camp login`.

- [ ] **Step 1: Write failing tests** for both rows (feed `readiness` a state with and without `campDates`); update the pinned text in `verify-readiness.js` only where it encodes the removed branch.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `node --check src/readiness.js && node scripts/test.js verify-camp-dates verify-readiness`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(console): camp readiness shows the app-sourced dates (H-?3)`.

### Task L4.5: Task Scheduler and setup lose the date window (S17 step 7)

**Files:**
- Modify: `src/schedule.js` (camp task: no Start/EndBoundary, daily 09:00/09:10/09:20 all year; `register('camp')` takes no window), `gui/server.js` (`/api/camp/schedule/register`: drop the date 400s, pass no window), `src/setup-steps.js` (`registerTasks`: drop the `camp-dates` refusal), `gui/public/setup-move.js` (drop the camp-date step), `src/go-live.js` (delete the dead `reg.sub === 'camp-dates'` branch; the plain failure text stays), `gui/public/camp.js` success note
- Test: `spike/verify-camp-dates.js`, `spike/verify-camp.js`, `spike/verify-schedule.js`, `spike/verify-messenger-schedule.js` (its §7 calls `buildRegisterScript('camp',{window})`), `spike/verify-setup-steps.js` (line ~142 `seen = new Set(['camp-dates'])`), `spike/verify-setup-move.js`, `spike/verify-go-live.js`, `spike/drive-setup-move.js`

**Interfaces:**
- Produces: camp registration succeeds with blank config dates; generated camp task XML has no `StartBoundary`/`EndBoundary`; camp-task success note `Camp task registered: daily 9:00am. Dates come from the camp app.`

- [ ] **Step 1: Write failing tests / update the pinned ones:** registration with blank dates succeeds (server route and `registerTasks`); generated camp task XML has no Start/EndBoundary; update the date-related expectations in the seven spikes listed (read each first; change only date-related expectations).
- [ ] **Step 2: Run** `node scripts/test.js verify-camp verify-schedule verify-messenger-schedule verify-setup verify-go-live`. Expected: FAIL on the new/changed expectations. (`drive-setup-move.js` drives real Chromium: run it once at lane close.)
- [ ] **Step 3: Implement** the removals listed.
- [ ] **Step 4: Run** the same set plus `node --check` on every changed `.js`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(console): camp task runs all year; the code gate is the window (H-?3)`.

### Task L4.6: Camp card loses its date fields; run-settings stays compatible (S17 step 8)

**Files:**
- Modify: `gui/public/camp.js` (delete the two date fields and their validation), `gui/public/copy.js` (delete `campStart`/`campEnd`/`campDates` only if `grep -rn "campStart\|campEnd\|campDates" gui src spike` shows nothing else uses them once Task L4.5 is done; add to the Form/event help: `Write {year} where the camp year goes; the year comes from the camp app.`), `src/run-settings.js` (`camp.startDate/endDate` stay **accepted and ignored**)
- Test: `spike/verify-camp-dates.js`, `spike/verify-camp.js`; `spike/drive-console.js` if it executes `camp.js`

**Interfaces:**
- Produces: a config holding old `camp.startDate/endDate` still validates, is saved unchanged, and does not influence the gate; a name without `{year}` is used as-is.

- [ ] **Step 0: Drop the `camp.endDate before camp.startDate` check** in `src/run-settings.js` `validate()` (the fields are gone from the card, so an old inverted pair would fail every save with an error about a field the operator cannot see); keep the string-type checks.
- [ ] **Step 1: Write failing tests:** config with old date keys validates and round-trips, **including an old config with `endDate` before `startDate`**; the gate ignores them (feed `decideCampGate` a config with dates and no saved dates: result is the never-read note, not a window); the camp card source no longer contains the date inputs (assert on `gui/public/camp.js` text via `fs.readFileSync`, not by running it); the help string is present in `copy.js`.
- [ ] **Step 2: Run** `node scripts/test.js verify-camp-dates verify-camp`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `node --check` on the changed files, `node scripts/test.js verify-camp-dates verify-camp verify-config`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(console): remove camp date fields; old config keys still accepted (H-?3)`.

### Task L4.7: Friday check reads the saved window (S17 step 9, R1)

**Files:**
- Modify: `friday-check/gather.js` (stop reading `cfg.camp.startDate/endDate`; after `state.json` is read, `ev.campWindow = campImportWindow(lastCampDates(st.value))`, or `{startDate:'', endDate:''}` when nothing saved or state unreadable); `friday-check/checks/sync.js` SYNC-09 unchanged
- Test: `spike/friday-check-fixture.js` (writes the literal `campDates` key into `state.json` for `campWindow`, not config), `spike/verify-friday-check-client.js` (replace the old `campWindow` case), `spike/verify-friday-check-sync.js`

**Interfaces:**
- Consumes: `campImportWindow`, `lastCampDates` from `src/state.js` (Task L4.1; friday-check is a separate program: read `friday-check/CLAUDE.md` for its import rules first).

- [ ] **Step 1: Write failing tests:** saved app dates (`campDates`) whose window covers this week -> `campWindow` holds them (start = saved start - 90) and SYNC-09 counts camp as due; no saved dates -> blank window; config `camp.startDate/endDate` set -> ignored.
- [ ] **Step 2: Run** `node scripts/test.js verify-friday-check`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `node --check friday-check/gather.js && node scripts/test.js verify-friday-check`. Expected: PASS (read the summary; "0 jobs" means the filter matched nothing).
- [ ] **Step 5: Commit** `fix(console): Friday check judges camp imports by the app's dates (H-?3, R1)`.

### Task L4.8: Camp app: import-dates hint, help text, imports.md (S17 camp part)

**Precondition:** L3 is merged into `camp-handover`. Create the worktree: `git worktree add C:\Users\ThomasPC\wt\camp-hv-l4 -b hv-l4-camp camp-handover` (`npm ci` on creation). Confirm `grep -n "const IMPORT_LEAD_DAYS" public/index.html` finds it; if not, stop (L3 is not merged).

**Files:**
- Modify: `public/index.html` region L4-a (`adminSettings`: one hint line after the End date row; the "Lock church logins" help text), `docs/reference/imports.md` (H-?3 paragraph only)

**Interfaces:**
- Consumes: `IMPORT_LEAD_DAYS` (Task L3.5).
- Produces: hint `The daily importer reads these dates too. It runs each morning from ${IMPORT_LEAD_DAYS} days before the start date to the last day.` (interpolated, never a literal 90); the lock help text says `48 hours` where it said `24 hours` (copy only).

- [ ] **Step 1: Add a source-text check** (no harness exists for this screen; YAGNI beyond this): extend `scripts/status-panel-harness.js` with one assertion that the `adminSettings` source text contains `${IMPORT_LEAD_DAYS}` and `48 hours` and not `24 hours` in the lock help. Run `node scripts/status-panel-harness.js`. Expected: FAIL.
- [ ] **Step 2: Implement** both copy edits and the imports.md paragraph (console reads dates from `/settings`; import window = start - `IMPORT_LEAD_DAYS` to the last day; naming convention pointer to §4 decision 14 of the spec).
- [ ] **Step 3: Run** `node scripts/status-panel-harness.js && npm run typecheck && npm test && npm run harness`. Expected: PASS. The hint's look is checked by the screenshot gate.
- [ ] **Step 4: Commit** `docs(camp): Camp settings explains the daily importer window (H-?3)`.

### Task L4.9: Lane close (L4, both repos)

- [ ] **Step 1: Verify console** in `console-hv-l4`: the **full** `node scripts/test.js` (the suite is a rule, not a list; compare with the Task 0 baseline: the same scripts pass, plus `verify-camp-dates`). It must include and pass `verify-section-missing` (spawns the runner under a sentinel; expects `config-gate`), `verify-module-off-*`, `verify-live-write-stop`, `verify-remote-access`, `verify-readiness`, `verify-messenger-schedule`, `verify-config-*`, `verify-setup-steps`, `verify-go-live`, `verify-friday-check-*` and `drive-setup-move`. Then `node scripts/test.js verify-syntax`. **Never run any `src/run*.js` by hand.**
- [ ] **Step 2: Verify camp** in `camp-hv-l4`: `npm run typecheck && npm test && npm run harness`.
- [ ] **Step 3: Review:** one combined reviewer (code + robustness + `/ponytail-review`) reading **both** diffs (`git diff master..hv-l4-console` in the console, `git diff camp-handover..hv-l4-camp` in camp), Sonnet, deep. Brief must name: rejected login and missing credential always fail loudly, gate order (placeholder gate before gate c), resolved names reach `runCampExport`, `campDates` survives stale recorders, old configs, SYNC-09 coverage, no runner require added.
- [ ] **Step 4: Merge:** camp `hv-l4-camp` into `camp-handover` (integration worktree, rerun verify); console `hv-l4-console` fast-forwarded into the console's local `master`. **No push, no release.**

---

# Lane L5: docs, run-sheet, SW bump (Sonnet, standard review)

Worktree `camp-hv-l5`, branch `hv-l5`, created from `camp-handover` after L1-L4 are merged (`git worktree add C:\Users\ThomasPC\wt\camp-hv-l5 -b hv-l5 camp-handover`, then `npm ci`). Owns camp `docs/reference/*.md` (except L4's `imports.md` paragraph), `debug.md`, `CLAUDE.md`, `public/sw.js` **`CACHE` line only**; outside the repo `C:\dev\camp-review\handover\runsheet-build.js` (edited now, republished only after ship, PROMPT step 7). No code, no tests.

### Task L5.1: Reference docs, debug.md, CLAUDE.md, SW bump

**Files:**
- Modify: `docs/reference/accommodation.md` (arrived people count; memory override now resolves), `at-camp-screens.md` (H-?9 line, B11, cancel an arrived student; Undo cancel returns them to `registered` with `atCamp:false`, so they must be signed in again), `auth-and-accounts.md` (throttle copy), `infrastructure-and-safety.md` (status panel, `/ready` network-only in the SW, and the 7-step "At camp: the app is down" steps with the panel's App row pointing to them), `debug.md` (symptom lines for each item), `CLAUDE.md` (`CACHE` line -> **camp-v163**, note the round), `public/sw.js` (`const CACHE = 'camp-v163'` only)

- [ ] **Step 1: Confirm L1-L4 are merged** (`git log --oneline camp-handover` shows all four merges) and read each reference doc's relevant section before editing.
- [ ] **Step 2: Edit the docs** per the spec's S18 "Repo docs" list; copy strings come from the spec, not paraphrase.
- [ ] **Step 2b: Add one line** to `docs/reference/imports.md`-adjacent notes in `infrastructure-and-safety.md` (not the imports.md paragraph, which is L4's): the Camp settings importer hint is accurate only after the console release and the "Update the camp schedule" press.
- [ ] **Step 3: Bump `CACHE`** in `public/sw.js` (that line only) and `CLAUDE.md`'s latest-label line.
- [ ] **Step 4: Verify:** `npm run typecheck && npm test && npm run harness`; `bash scripts/ship.sh --dry-run camp-handover` from the integration worktree **after** merge in L5.3 (the dry run checks the SW bump and tests; never run it without `--dry-run`).
- [ ] **Step 5: Commit** `docs(camp): handover round docs and camp-v163`.

### Task L5.2: Run-sheet build script and practice-camp (outside the repo)

**Files:**
- Modify: `C:\dev\camp-review\handover\runsheet-build.js` (`BOX`: first line `P2 runs this box. Do steps 1-2 before ringing anyone.`; step 1 adds `Admin > Camp status shows "App healthy" when the page loads at all.`; step 7 becomes `Ring the infra owner (Thomas): **[number written in before camp]**. Say what steps 1-2 showed. Never fix the app or the console yourself.`; one present-tense line per item in the spec's S18 list, each still marked "(after the fix: ...)" until ship; two new lines: pre-camp `Every morning: Admin > Camp status. "Imports" goes amber when today's import is late.` and the yearly naming rule from spec §4 decision 14 for the church's Elvanto admins); `C:\dev\camp-review\handover\practice-camp.md` (set future camp dates first, because the seed dates are past)

- [ ] **Step 1: Edit** both files. `node --check C:\dev\camp-review\handover\runsheet-build.js`. Do **not** run the build script and do **not** republish the artifact (after ship only).
- [ ] **Step 2: Commit** nothing (outside the repo); record both paths in SHIP-READY.md.

### Task L5.3: Lane close (L5)

- [ ] **Step 1: Review:** one combined reviewer (docs vs spec, copy exactness, `CACHE` line is the only sw.js change from L5, `/ponytail-review` on the diff), Sonnet, standard.
- [ ] **Step 2: Merge** `hv-l5` into `camp-handover`; run `npm run typecheck && npm test && npm run harness` and `bash scripts/ship.sh --dry-run camp-handover`. Expected: green; dry run reports a fast-forward and the SW bump.

---

# Post-merge gates (run once, after the final merge)

### Task G.1: Gates on the integrated branch

All run in `C:\Users\ThomasPC\wt\camp-handover-int` (camp) or the console worktree for L4's console diff. Memory mode only; fictional names; set future camp dates first (Admin > Camp settings), except for the shots that show the "Last camp ended" Home line and Setup (a).

- [ ] **Step 1: `/code-review high`** on `git diff c72d605..camp-handover` (1 reviewer). Fix real findings via a fresh Sonnet fixer; re-run the lane verify commands.
- [ ] **Step 2: Thermonuclear review** (Sonnet, high) on the whole round, plus a second one on the **L2 diff on Opus** (2 reviewers).
- [ ] **Step 3: `/ponytail-review`** on the changed files across both repos (1 reviewer). Apply deletions only if safe; rerun verify.
- [ ] **Step 4: One screenshot run:** `node scripts/screenshot-run.js` (its own memory-mode instances, ports 4293/4294; never prod or the demo ports) at phone 390, iPad and PC. Capture the status panel in every state (all good; late import; app down/demo; alerts off at camp; unallocated pre-camp and at camp; needs review; failed sign-ins; churches not arrived; Setup a/b/c), the roll-over flow (camp-day refusal, stale-export refusal, success), Home "Last camp ended...", the cancel card with an arrived student, Accommodation 8/8, Expired pill, Camp settings hint, the camp-mode confirm sheet. Read `layout-lint.json`: lint must pass. Stop servers by PID only.
- [ ] **Step 5: Impeccable** on the changed UI (status panel, Admin page, Home line, Camp settings) (1 reviewer).
- [ ] **Step 6: PII scan** over both diffs, the harnesses and the screenshots (names, phones, emails, tenant URLs; fixtures use `0400 ...`, `@example.*`) (1 reviewer, Haiku or Sonnet).
- [ ] **Step 7: Verification before completion:** rerun `npm run typecheck && npm test && npm run harness` in the integration worktree and the console test commands from L4.9 step 1; record exact counts.

### Task G.2: SHIP-READY.md (final task)

**Files:**
- Create: `C:\Users\ThomasPC\wt\camp-handover-int\SHIP-READY.md` (do not commit it unless Thomas asks; list it in the report)

- [ ] **Step 1: Write SHIP-READY.md** with these sections: what changed (S1-S18 by lane, one line each, with branch/merge commits); test counts (camp vitest, harness count, console `scripts/test.js` result) before and after; the gates and their outcomes (including every "Ruling:" line and every deferred minor); rollback points (camp: `c72d605`/`camp-v162` revert commit + new SW label; console: the previous release tag, `release.sh --rollback vGOOD`); migration order (**none**); ship order from the spec §0 (camp ship `camp-v163` -> console release (read `release.sh` first) -> one line to the "home server" session: install, confirm the version, press **Update the camp schedule** once, then **Camp dry run** once and send back the `events matched: N distinct` line; N must be 1, if N>1 stop and fix the guard before camp -> H-?7 live roll-over by P1 with Thomas watching); ship windows (not Fri 17:30-20:00, Sun 10:00-12:00); post-ship duties (PROMPT step 7: flip run-sheet "(after the fix: ...)" marks, republish run-sheet `ERXX4EEtQ2uVZkav1ui6Gw` after reading it, update memory); the open note for Thomas (check `admin/forms/#search:YOUTH%20CAMP%202027%20%7C`; fallback form name `YOUTH CAMP {year}`); owner-visible behaviour changes (a rejected camp login or missing camp credential now emails daily off-season until fixed; **a machine with `camp.enabled` and a placeholder Elvanto/camp URL used to no-op silently outside the window and now fails loudly (exit 1, FAILED email) at every scheduled fire**; a run now makes two camp logins (gate and upload), harmless; **a manual camp dry run now also needs the camp login to work first** (it affects the dry-run unlock path, `recordCampDryRunPass`); the card reads "Registered" for an arrived student; Undo cancel needs a fresh sign-in; the in-memory `transition` return value still shows the unresolved accommodation kind (S4 deviation); the Camp status App row reads "Can't reach the app" on a phone with no signal); cross-repo constants: **"90 == 90 verified by hand at ship"** (`IMPORT_LEAD_DAYS` in `public/index.html` vs `CAMP_IMPORT_LEAD_DAYS` in the console `src/state.js`; nothing checks it); the Camp settings hint ("runs each morning from 90 days before the start date") is true only after the console release and the "Update the camp schedule" press, so for a short window after the camp ship it describes behaviour that is not live yet (accepted); **console rollback caveat:** a rolled-back console rereads `config.json` dates (stale 2026) and the task now has no boundaries, so the camp import would no-op until dates are typed into the old Camp card (also the reason `camp.startDate/endDate` stay accepted).
- [ ] **Step 2: Stop.** Report SHIP-READY.md to the orchestrator; **do not ship**.

---

## Review matrix (total reviewers: 11)

| Lane / gate | Reviewer (one each) | Model, depth | Includes |
|---|---|---|---|
| L1 | combined | Sonnet, standard | code + robustness + `/ponytail-review` on the lane diff |
| L2 | combined | **Opus, deep** (irreversible wipe, minors' incidents) | same |
| L3 | combined | Sonnet, standard | same |
| L4 (both repos) | combined | Sonnet, **deep** (cross-app) | same, reads both diffs |
| L5 | combined | Sonnet, standard | same (docs vs spec) |
| Gate: `/code-review high` | 1 | Sonnet | whole round |
| Gate: thermonuclear | 2 | Sonnet high (whole round) + **Opus** (L2 diff) | |
| Gate: `/ponytail-review` on changed files | 1 | Sonnet | across both repos |
| Gate: Impeccable | 1 | Sonnet | changed UI only |
| Gate: PII scan | 1 | Haiku/Sonnet | diffs, harnesses, screenshots |
| Gate: screenshot run | 0 (a run, not a reviewer) | | read by the orchestrator |

5 lane reviewers + 6 gate reviewers = **11**. About 1 per 2-3 content tasks (31 content tasks); no per-task reviewers. `/ponytail-review` on each lane diff runs inside that lane's combined reviewer (user rule: one combined reviewer per lane), so it adds no agent.

## Task and lane summary

L1: 5 tasks (4 content + close). L2: 5 (4 + close). L3: 7 (6 + close). L4: 9 (7 console + 1 camp + close). L5: 3 (2 + close). Plus Task 0 (setup) and Tasks G.1/G.2 (gates, SHIP-READY.md).

## Self-review notes (spec coverage)

S1, S2 -> L1.1; S4 -> L1.2; S12 -> L1.3; S9, S13 -> L1.4; S8 -> L2.1; S5, S6 -> L2.2; S7 -> L2.3; S10 -> L2.4; S3 -> L3.1; S11 -> L3.2; S14 -> L3.3; S15 -> L3.4; S16 -> L3.5/L3.6; S17 -> L4.1-L4.8; S18 -> L5.1/L5.2. Cluster table K1-K15 is covered through those items plus L5 run-sheet lines. No lane touches the check-in tap or the offline queue; the NEAR-QUEUE items (S3, S9, S11, S15) each carry their guard, and every lane close greps its diff for the protected names.
