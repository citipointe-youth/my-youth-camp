# My Youth Camp upgrade round, 6 Dec 2026: build spec

Ruled by Thomas on 6 Dec 2026. Run it with `2026-12-06-camp-round-PROMPT.md`. Every item id is placed in `2026-12-06-camp-round-crosswalk.md`.

## 0. What this round is

- **Base:** camp `origin/master` `5118d1b` = live `camp-v158`. All file:line refs below are against that commit (read-only copy: `C:\dev\camp-e2e`). Line numbers drift once lanes merge: grep the symbol.
- **Scope:** 258 item ids. 235 are built, 23 are out (section 11). 49 asks were answered; 40 on the main board, 9 backlog. All 124 default-IN items stand.
- **Shape:** 5 waves, 9 build lanes plus one gate lane, 77 tasks, 25 reviewers, 2 ships.
  - **Ship A** = wave W0, the harm fixes. Small, ready early, shipped on its own.
  - **Ship B** = everything else.
- **Sources (read-only):**
  - Rulings: `C:\dev\camp-review\RULINGS.md`, snapshot `C:\dev\camp-review\rulings\rulings\*.json`.
  - Items: `C:\dev\camp-review\cut\mockup-data.json`, `cut.json`, `est-asks.json`.
  - Exact screen text, before and after: `C:\dev\camp-review\cut\mockup-screens.md`. Builders copy text from there. This spec does not repeat it.
  - Lens reports with file:line: `C:\dev\camp-review\reports\CK.md`, `PE.md`, `HB.md`, `DR.md`, `HM.md`, `DS.md`, `YS-XW.md`, `EST.md`, `INC.md`.
  - Camp rules: `CLAUDE.md` and `docs/reference/*` in the repo.

### His picks that differ from the recommendation (build these, not the rec)

| ask | pick | what it means |
|---|---|---|
| DS-?6 | A | The first tab and its title are "Home" for every role. The church name moves to the header subline. Admin subline: "All churches". |
| HB-?2 | C | The amount owing shows only to director and admin. A church profile keeps today's words. |
| HM-?2 | C + note | See his note below. |
| PE-?2 | A | The parent number moves up under the medical block. No phone icon on list rows. |
| PE-?4 | A | Leave as is. No follow-up tick, no filter. |
| EST-?4 | A | The accommodation export Summary appendix lists cancelled people by name and church. |
| EST-Q6 | A | Leave as is. No retention policy page. |
| EST-Q17 | D | Leave as is. No key backup task, no session revoke, no shared rate limiter. |

### His notes (build exactly)

- **CK-?5:** "In the prototypes, the notes button is badly sized. There should be almost no border margin and the icon itself be much larger (also don't have it be an emoji, align its icon style to the rest of the app)."
- **HB-?1:** "'Still needed' needs to be pretty minimised as churches aren't tracking that closely. The form enforces them to give the medical details. The important one would be leaders not having blue cards."
- **HM-?2:** "C for the church accounts. The More is only really useful for zone leaders, directors, admins who have more buttons. Church accounts won't have a budget screen or incidents screen at camp."
- **XW-?20:** "Do a double check in the guarding of who gets to see / submit incidents against the ruleset." Done: `C:\dev\camp-review\reports\INC.md`. Nothing High or Medium. Its four small fixes are task W0.6.

## 1. Rules for every lane

Camp rules (from the repo `CLAUDE.md`; they win over anything here):

1. A push to `master` is the prod deploy. No lane pushes. No lane runs `scripts/ship.sh`. No lane edits `ship.sh`.
2. The `checkIn` intent must never gain a refusal. No new 4xx on the check-in tap, on the server or in the SPA.
3. Presence changes only through `presence.ts` `transition`. RBAC only in `src/services/access-control.ts`. A change to the `access-policy.a1.test.ts` snapshot is an access change: name it in the lane report.
4. Migrations are files only in this run. Nobody applies one to prod. Never run `newYear`, `reset` or Reset logs against anything but a memory-mode instance.
5. Verify with `npm run typecheck`, `npm test`, `npm run harness`. Run the harness after every SPA edit.
6. Build lanes do not start a dev server or drive a browser. Only the screenshot tasks (W0 gate, LS) do, on memory-mode demo instances, on ports 4293 to 4295.
7. Colours and sizes are CSS variables in `:root`. No hex literal for a token. Settings writers use `patchSingleton`. Previews stay client-only.

Round rules:

8. **Never touch prod:** not `my-youth-camp.vercel.app`, not Supabase, not Vercel. Never ports 4300, 4310, 4321, 4398, 4399. Leave the review's own instances on 4291, 4292, 4296, 4297, 4298 alone.
9. Stop only your own process, by PID. Never `taskkill /IM node.exe`.
10. Fictional names only in tests, fixtures, screenshots and docs.
11. No new dependency. The font is a static file.
12. `public/sw.js`: only the orchestrator changes the `CACHE` line (once per ship). Task L1.4 may edit the precache list.
13. One file, many lanes: `public/index.html` is cut into regions (section 4). A lane edits only its regions. A change outside them is a commit that starts `shared:` and is named in the lane report.
14. After wave W1, no lane adds an inline `style="..."` colour or a hex literal. The gate counts both (task L1.2 records the numbers).
15. The 11.1 console repo is read-only. This round does not edit it and does not message any HOMESERVER session.
16. Declined items in `C:\dev\camp-review\reports\EST.md` Part 3 (D-1 to D-28) are not re-raised and not built.

## 2. Decisions that cut across lanes

| # | seam | who builds | who uses |
|---|---|---|---|
| S1 | **Contact pair.** One helper draws Call and Msg (direct `tel:` and `sms:` links, never Copy). No number: plain text "No number on file". A masked parent number keeps its audited Reveal; after Reveal the same pair shows. | L1.5 | L3.7, L4.2, L5.5 |
| S2 | **One toast at the bottom**, with room for one action (Undo). Replaces the top pill. | L1.6 | every lane; L3.4 moves the check-in Undo bar onto it |
| S3 | **Status words:** Waiting to send, Sending…, Saved, Not sent. No "Tap to retry". | L3.5 defines | L4.6 (first-aid log not sent) |
| S4 | **Header:** one row, 56 px, Back only off tab roots, title, subline, initials circle, plain "Sign out", a "?" slot. | L1.8 | L2.4 fills the subline (church name, "All churches", "Day 2"); L2.7 fills "?" |
| S5 | **One person screen** with a fixed block order and named slots. | L4.1 | L5.1 (blue card expiry), L5.3 (payment line), L5.5 (Registration card) |
| S6 | **Home lists.** L2 builds Home per role and leaves one named slot for the "Still needed" line. | L2.3, L2.5 | L5.2 |
| S7 | **Pulse to list.** A tap on a pulse bar opens the check-in list grouped by church. The link target is agreed in the L2.0 and L3.0 notes. | L2.3 | L3.7 |
| S8 | **Server first.** L7.3 failed logins, L7.4 notices for first aid and prayer, L7.6 export guard message, L7.7 reset keeps overrides. | L7 (W1) | L6.5, L2.6, L6.3 |
| S9 | **Notice Delete per card** (`canDel(n)`). | W0.6 | L2.6 keeps it |
| S10 | **Import delete confirm:** the body field `confirmDeletes` and the refusal code. | W0.1 note, W0.2 server | W0.3 preview; console note (section 6) |
| S11 | **Tokens.** One block in `:root` with the YS names. Values in `mockup-screens.md` (accent `#6d28d9`, navy `#1e1b4b`, page `#f6f5fb`, zones Yellow `#eab308`, Blue `#2563eb`, Black `#1e1a3a`, Red `#e11d48`). | L1.1 | every lane |
| S12 | **Words.** Lanes use the text in `mockup-screens.md`. L8 owns the final pass and the one-name-per-thing list. Safety wording goes to Thomas before Ship B. | L8 | every lane |

## 3. Waves

| wave | lanes | runs in parallel | why this order |
|---|---|---|---|
| **W0** | W0 harm fixes | alone | Ship A. Smallest safe diff on live code. |
| **W1** | L1 look and shared parts; L7 server and tests | yes: L1 touches `public/`, L7 touches `src/`, `supabase/`, `scripts/` | L1 sweeps the whole SPA file, so nothing else edits it meanwhile. The Fable notes L2.0, L3.0, L4.0 and L8.1 are written during W1 (they edit no code). |
| **W2** | L2 Home and nav; L3 check-in; L4 people | yes, on separate regions | They need L1's helpers and L7's server changes. |
| **W3** | L5 before camp and money; L6 director and admin | yes, on separate regions | L5 fills slots on L4's person screen and L2's Home. L6 shows L7's data. |
| **W4** | L8 words; then LS screenshot run and the round gates | L8 alone | Words and screenshots come last so they see the final screens. |

Merge rule: lanes merge into the round branch one at a time with `--no-ff`, in the order listed. After each merge: typecheck, test, harness. After each wave: local tag `camp-round-w<N>`.

## 4. Lanes

Builder models follow Thomas's rule: **Fable** for design decisions that span the system, **Opus** for high-risk code (queue, money, access, wipes), **Sonnet** for ordinary code and tests, **Haiku** for mechanical sweeps. Each lane is one worktree; its runs go one after another.

### W0. Harm fixes (Ship A)

Files: `src/services/import.service.ts` and its schema and tests, `src/core/types/import-warning.ts` (no code renamed), import preview in `public/index.html` (`_WARN_OPEN_CODES` ~9188, help line ~9279), hero CSS (~3154), `.btn` CSS (~710), notices list (~5023 to 5043), `src/services/incident.service.ts`, `src/services/notification.service.ts`, their tests.

| task | what | items | builder |
|---|---|---|---|
| W0.1 | **Design note for the import delete guard** (one page, `design-W0.md`). Starts from the default in section 6 and settles: the status and error code, which total is "the camp", what happens when the count changes between preview and commit, whether ticket and invoice files can delete (expected: no), where the check sits (before the staged flush, so a refusal writes nothing). | DR-?1 | Fable |
| W0.2 | **Server guard.** A Form commit that would delete 20 or more people, or a quarter of the camp or more, is refused unless the body carries `confirmDeletes` equal to the count. Dry run is never refused. The response only gains fields. Tests: under the limit passes with no confirm; at the limit without confirm is refused and writes nothing; wrong count is refused; right count passes; dry run reports that a confirm is needed. | DR-?1, DR-B1, DR-X1, HB-B1, HB-X4, HB-?4 | Opus |
| W0.3 | **Import preview.** People who will be deleted open on their own red line; "kept" collapses. The button says what it will do ("Import: add 2, update 0"; "Import and delete 2 people"). At or over the limit the button is red ("Delete 33 and import") and opens a confirm sheet that sends `confirmDeletes`. One help line. Text in `mockup-screens.md` (DR-?1). `scripts/import-preview-harness.js` and `import-preview-parity.test.ts` stay green. | DR-?1, DR-B1, DR-Q1, DR-Q3, DR-Q7 | Sonnet |
| W0.4 | **KEPT warning text.** One group header that names the real place, one short row per person. The warning `code` strings do not change. Update the pinned sentence in `import.service.test.ts` (~758). | HB-B2, HB-Q12, DR-Q2, EST-11 | Sonnet |
| W0.5 | **Readable Yellow hero and button font.** Yellow zone hero text reaches 4.5:1 (navy hero with a zone dot, per DS-?4 A; the full hero layout is L2.4). Add `button,input,select,textarea{font:inherit}`. | DS-?4, DS-B1, DS-B2 | Sonnet |
| W0.6 | **Incident and notice access fixes from INC.md.** INC-1: show notice Delete only where the server allows it (`canDel(n)` per card). INC-2 (ruled: keep): a zone leader may still delete any notice for their own zone, a director's included; no server change, pin today's rule with a per-role delete test, and `canDel(n)` matches it. INC-3: the incident alert gets an id derived from the incident, and deleting the incident deletes the alert; one test. INC-4: a non-oversight login cannot edit a `leadersOnly` alert; one test. XW-?20 itself is CSS only (L1.3). | XW-?20, HM-B3, INC-1 to INC-4 | Opus |

Runs: W0.1 (Fable), then W0.2 + W0.6 (Opus), then W0.3 + W0.4 + W0.5 (Sonnet).

Acceptance:
- The five guard tests in W0.2 pass. A refused commit leaves the store unchanged (test reads it back).
- No import warning code is renamed (`import-warning-codes.test.ts` green). The response has no removed or renamed field.
- A zone leader sees Delete only on their own notices; the per-role delete test passes for all six roles.
- Deleting a high-severity incident removes its alert from `/home` and the notices feed (test).
- `access-policy.a1.test.ts` snapshot: unchanged. If it changes, stop and say why.
- Check-in files untouched: the diff has no hunk in the check-in region.
- W0 gate (orchestrator): typecheck, test, harness; then two 390 px screenshots on a memory-mode instance: the import preview with a delete over the limit, and the Yellow zone Home hero.

Not built here: the wider nav, look and words changes. Directors keep `import:run` (DR-?4 not asked).

### L1. Look and shared parts (W1)

Regions: the `<style>` block and `:root`; shared helpers (`toast`, `modal()` ~1561, `_dismissModal` ~1589, `helpTip` ~1629, `_navTo` ~2717, `gotoTab` ~2732, header render, sign-in screen ~1899); the viewport code 2245 to 2670 for one variable only; dead sections ~922 and ~930; `public/sw.js` precache list; `public/fonts/`.

| task | what | items | builder |
|---|---|---|---|
| L1.0 | **Design note for the look and shared parts** (`design-L1.md`): the token block and names, the toast and its action slot, sheet or dialog by width, the header, the contact pair, the order of the sweep so the app works after each commit. | DS-?5 | Fable |
| L1.1 | **Token block.** One block in `:root` in the YS names with the ruled values. Old names map to new in one commit. Accent `#6d28d9`. | DS-?5, DS-?1, DS-X3, XW-14 | Sonnet |
| L1.2 | **Sweep.** Move the 898 inline styles and 194 colour literals onto classes and tokens, region by region, one commit per region, harness after each. Record the remaining counts in the lane report (rule 14 uses them). | DS-?5, DS-X3, XW-14 | Haiku, checked by the L1 Sonnet run |
| L1.3 | **Flat look.** No gradients; sentence case in CSS (no `text-transform`); pills only for one or two words; visible card and input edges; a dot on notice cards (schedule stripe and red incident edge stay); hover only where a mouse exists; weights 600 and 700, 800 only for a hero number; year badge tint; "· Medical" as red bold text; hint contrast; empty states; tabular digits. | DS-?5, XW-?20, DS-X3, XW-20, DS-Q2, DS-Q4, DS-Q5, DS-Q6, DS-Q7, DS-Q13, XW-15, XW-16, XW-17, XW-19, XW-21 | Sonnet |
| L1.4 | **Font and viewport meta.** Serve Plus Jakarta Sans from `public/fonts/`, precache it, take Google Fonts out of the CSP. `color-scheme: light`, `theme-color #ffffff`. Allow pinch-zoom (remove `maximum-scale=1`); inputs are 16 px so iOS does not zoom on focus. | DS-?2, EST-?10, DS-B6, DS-Q1 | Sonnet |
| L1.5 | **Feel kit and contact pair.** `busy()` on buttons, a "Saved" tick, one error line style. Kept off the check-in tap. Plus seam S1. | XW-1 | Sonnet |
| L1.6 | **One bottom toast and the keyboard variable.** Move the 283 toast call sites to the bottom toast (not the check-in Undo bar: that is L3.4). One CSS variable for keyboard height, set in the existing viewport code; nothing else in lines 2245 to 2670 changes. | GIF-B5, XW-2, XW-28 | Sonnet |
| L1.7 | **Sheets.** Sheet below 600 px, centred dialog from 600 px. Swipe down to close, short motion, none under reduced motion. | XW-7, XW-23 | Sonnet |
| L1.8 | **Header** (seam S4). No mode or role pills. "Sign out" is a 44 px target. | DS-?3, HM-Q6, DS-X1, XW-18 | Sonnet |
| L1.9 | **Navigation plumbing.** No Back on a tab root. Back restores the scroll position. Screens paint from what is already loaded, then refresh ("screen first"). A "last updated" line when data is old. Tappable things are real buttons. | HM-B1, HM-Q12, XW-5, XW-6, XW-8, DS-B5, XW-24 | Sonnet |
| L1.10 | **Sign-in.** "Enter your username and password." "Signing in…" on the button; keep the 150 ms Safari delay. | CAP-B3, XW-4 | Haiku |
| L1.11 | **Remove dead sections** (~922, ~930) after a reader check by grep. | EST-7 | Sonnet |

Runs: L1.0 (Fable); L1.1 (Sonnet); L1.2 (Haiku); L1.3 to L1.9 and L1.11 (Sonnet, two runs if the context passes 150k); L1.10 (Haiku).

Acceptance:
- No behaviour change outside the listed helpers: all tests and all harnesses pass after every commit.
- `grep` finds no `fonts.googleapis.com` or `fonts.gstatic.com` in `public/` or the CSP. The font file is in the SW precache list and `sw-harness.js` passes.
- Hex literals outside the token block and inline colour styles: the counts are recorded and are near zero; each one left has a one-line reason.
- The diff in lines 2245 to 2670 (viewport code) is the keyboard variable only.
- `_queueEntry`, `drainQueue`, `undoCheck`, `_performCheck` bodies are unchanged (script check, section 9).
- No toast call is left on the top pill; the check-in Undo bar still works as before.

Not built: XW-13, XW-25, XW-26, XW-31 (dropped in the cut).

### L7. Server and tests (W1)

Files: `src/**`, `supabase/migrations/`, `scripts/`. No `public/index.html`.

| task | what | items | builder |
|---|---|---|---|
| L7.1 | **Walk test.** One test drives every write route as every role and compares the result with a table in the test. It follows the camp's own rulings (D-5, D-8), not the YS rule. | XW-?38, XW-38 | Sonnet |
| L7.2 | **One text schema.** Trim, refuse whitespace-only, strip direction control characters. Imported names are cleaned, never refused. Start from `account.schema.ts` ~94. | XW-39 | Sonnet |
| L7.3 | **Failed logins.** Record failed logins per account with their own cap, beside `loginHistory` (`auth.service.ts` ~250). Fail-open like the success path. Unknown usernames are not stored. Migration if a column is needed. | EST-?13 | Opus |
| L7.4 | **Notices for first aid and prayer.** They may read camp-wide notices and opt in to push. Never `leadersOnly` alerts, never zone or church notices, never send or delete (`notification.service.ts` ~89, `notification-visibility.ts`). This is an access change: the snapshot changes and is named. | HM-?3 | Opus |
| L7.5 | **Dead tables and columns.** Scheduled and zone notices stay. List every table and column that is always empty, grep every reader, remove only those with none (`amount_paid_override` and `scheduled_for` have readers: they stay). The `leadersOnly` flag stays (open point 3). Code stops reading first; the drop is a separate migration applied after Ship B is live. | EST-?8, EST-6 | Sonnet |
| L7.6 | **Wipe guard.** `newYear`, `reset` and Reset logs need an audit export newer than the latest check-in, note, first-aid record or incident (`admin.service.ts` ~114 to 121). The typed phrase and the export-first rule stay. | DR-?2 | Opus |
| L7.7 | **Full reset keeps manual work.** Full reset saves accommodation overrides, refunds and cancellations to a side table keyed on first name, last name and mobile, and puts them back on re-import (the `allocation_overrides` pattern). New Year starts clean. Migration. | EST Q-7 | Opus |
| L7.8 | **Excluded check-in events.** A flag and a reason on a check-in history row. Flagged rows stay in the table and leave totals and the export. Migration, plus a reviewed SQL file with a dry-run count for the 70 extra "in" events of 28 Sep. Thomas runs it on prod. | EST Q-16 | Sonnet |
| L7.9 | **Name-matching report.** Build the one rule (lowercase, punctuation stripped, within a church) behind a script that runs over the 2026 files and lists every match that would change. Live matching does not change. | EST Q-1 | Sonnet |
| L7.10 | **Small safety nets.** A test that `API_RE` in `sw.js` covers every route in `router.ts`. Save the camp-mode lock SQL and a dry-run restore-presence script under `scripts/`. | EST-8, EST-14 | Sonnet |
| L7.11 | **Backlog entry only** (ruled): add EST-Q12 (preview builds use their own database; one error alert email on the live app; both are Vercel/Supabase settings) to `docs/PLANNED-IMPROVEMENTS.md` for Thomas to look at later. No runbook, no code. | EST Q-12 | Haiku |
| L7.12 | **NIT-3** from `EST.md`. | EST-9 | Sonnet |

Runs: L7.4 + L7.6 + L7.7 + L7.3 (Opus); the rest (Sonnet).

Acceptance:
- The walk test covers every non-GET route in `router.ts` (it fails when a new route has no row).
- `access-policy.a1.test.ts` changes only for L7.4, and `role-floor.test.ts` passes. firstAid and prayer still get 403 on every incident route and never see a `leadersOnly` notice (tests).
- Each wipe is refused with an export older than the newest record, and passes with a newer one (three tests).
- Full reset then re-import of the same file gives the same overrides, refunds and cancellations back (test). New Year gives none back (test).
- Excluded rows do not count in pulse, totals or the export, and are still in the table (test).
- The check-in path (`presence.ts`, `session-roster.ts`, the `checkIn` intent) has no new refusal: `git diff` shows no new throw on that path.
- Every migration has a number in merge order from 0034, is idempotent, and has a one-line rollback note.

Not built: EST-1 to EST-5 and EST-15 (deferred), EST-Q3, EST-Q6, EST-Q11, EST-Q15, EST-Q17 (leave as is).

### L2. Home and nav (W2)

Regions: `navModel` ~2783, `buildTabs` ~2870, the sidebar and More list ~2818, `RENDER.home` and its helpers (~2930 to 3260), `renderOversightPulse` ~3343, the notices screens (~4990 to 5060, send form ~6948), Help and FAQ, the mode-switch sheet ~7889.

| task | what | items | builder |
|---|---|---|---|
| L2.0 | **Design note: nav and Home per role** (`design-L2.md`). The tab table below as one data table in `navModel`; what each role's Home shows before camp and at camp; where every sidebar-only screen is reached from; proof that no role gains a screen (a table of role by screen, before and after). | HM-?7 | Fable |
| L2.1 | **Tabs per role**, from the table below. Data Import folds into Data as a button row. The dollar icon fix. | HM-?7, HM-Q7, HM-X1, DS-B4 | Sonnet |
| L2.2 | **"More" rows** at the foot of Home for sidebar-only screens. Zone leader, director and admin only. Church logins get no More. | HM-B4 | Sonnet |
| L2.3 | **Home at camp.** Church: "Your day" card, a Now / Next line from the schedule, short rows, no More. Zone leader, director, admin: the More menu tiles, then the Now / Next line below them (ruled), then one list card with the pulse first while a check-in window is open; a zone bar opens its church bars; a bar opens the check-in list for that church (S7). "Share a testimony" and "Notes & testimonies". Pulse "Show all" clears saved filters. | HM-?2, CK-B5, CK-Q9, HM-Q2, HM-Q10, DS-X2, CK-Q10, HM-Q5, HM-Q9, EST-9, XW-22 | Sonnet |
| L2.4 | **Hero and titles.** Flat navy hero with a zone dot. "Home" everywhere; church name on the subline; admin "All churches". "Camp finished 4 Jul". No "Hi …". | DS-?4, DS-?6, DS-X2, DS-Q9, HM-B6, HM-B7, DS-B3 | Sonnet |
| L2.5 | **Home before camp and the mode switch.** Reminder rows for admin and director ("Camp starts Thu 1 Jul. Switch to camp mode ›"; "Camp finished 4 Jul. Export, then switch back ›"). No auto switch. Drop the duplicate count card. Preview row at the bottom. Mode-switch sheet words. Leave the named slot for L5.2. | HM-?1, HB-Q4, HM-Q4, HM-Q8, DR-Q9, HM-Q3, DS-Q10, EST Q-5 | Sonnet |
| L2.6 | **Notices.** Urgent notices from the last 24 h show on Home; the rest live on the Notices tab with an unread dot. Check-in tab count drawn. A read-only Notices tab with push opt-in for first aid and prayer (uses L7.4). "No notices yet." Loading is not the empty state. "Discard what you typed?" only while there is unsent text. Keep `canDel(n)` from W0.6. | HM-?3, HM-?4, CAP-B1, HM-B2, HM-B5, CAP-B2 | Sonnet |
| L2.7 | **Help.** A "?" in the header in both modes opens "Help & words". The Help tab goes. Hide an empty FAQ heading. | HM-?5, HM-Q11 | Sonnet |

Tab table (HM-?7 A, with Help moved to the header by HM-?5 B):

| role | before camp | at camp |
|---|---|---|
| Church | Home · My Youth · Notices | Home · Check-in · Students · Notices |
| Zone leader | Home · My Youth · Notices | Home · Check-in · Students · Notices |
| Director | Home · My Youth · Data · Notices | Home · Check-in · Students · Notices |
| Admin | Home · My Youth · Data · Notices · Admin | Home · Students · Notices · Admin (Check-in from the Home pulse) |
| First aid, prayer | Students · Records · Schedule · Notices | same |

Runs: L2.0 (Fable, written in W1); L2.1 to L2.7 (Sonnet).

Acceptance:
- The role-by-screen table in `design-L2.md` matches the built app: a script signs in as each of the eight demo logins in both modes and lists the reachable screens (part of LS). No role reaches a screen it could not reach at `5118d1b`, except first aid and prayer reaching Notices.
- Every screen that was reachable at `5118d1b` is still reachable in at most two taps from Home.
- Church logins at camp: no More, no Budget, no Incidents. Now / Next shows the right session from the demo schedule, for every role; for zone leader, director and admin it sits below the More tiles.
- A notice older than 24 h is not on Home; an unread one sets the dot.
- The efficiency rules hold: `/registrants` once in `RENDER.home`, pulse does not fetch `/campers`, `/notifications` once on at-camp Home.

Not built: HM-X4 "Camp info" screen (HM-?5 B). HM-Q1 no-hero option (DS-?4 A). A church-facing More list. "My Church Hub" as a title.

### L3. Check-in (W2). High risk

Regions: the check-in block ~3670 to 4300 (`_renderDailyCheckin`, `_performCheck` ~4181, the Undo bar ~4208, the offline banner, `_rosterSave` ~3953, `_updateSyncDots` ~3827, the 500 ms guard ~3757) and the `.sync-dot` CSS.

**The queue rule.** This lane changes what the screen shows, not what the queue does. `_queueEntry`, `drainQueue`, `undoCheck` and the session pick are not edited: their bodies are byte-identical at the end (script check). The 500 ms slide-under guard and the 44 px buttons stay. No tap is ever refused. A lane that finds it must change one of those functions stops and asks the IA.

| task | what | items | builder |
|---|---|---|---|
| L3.0 | **Design note for the instant flip** (`design-L3.md`): how a row flips from `_lastRoster` plus the queue with no await, what a failed send looks like afterwards, how Undo and the toast interact, the order of DOM changes so a second tap cannot land on the wrong child, what the harness must prove. | CK-?5 | Fable |
| L3.1 | **List shape.** Search first. One count ("10 to go · 2 not on site"). A finished session reads as past. One footer sentence. Help tip cut. One list card with 1 px dividers (also on My group and first-day sign-in). | CK-Q1, CK-Q3, CK-Q7, CK-Q11, CK-Q12, CK-Q13, XW-11, XW-9 | Sonnet |
| L3.2 | **Notes button.** A 44 px button with almost no inner margin and a much larger icon, drawn in the app's own icon style (`ic()`), not an emoji. | CK-?2, XW-12 | Sonnet |
| L3.3 | **Instant flip.** The row turns green with a tick and "Checked in" for 250 ms, then folds over 180 ms. Reduced motion: removed at once. Reads `_lastRoster` and the queue; does not wait for the three reads. | CK-?5, CK-B2, CK-X2, DS-Q12 | Opus |
| L3.4 | **Undo on the toast.** The Undo bar moves onto the bottom toast (S2), in a fixed slot above the nav, with the list padded so it never covers a row. "Undone: Zoe Tran" for 2 s. The keyboard closes after a tap from search (uses the keyboard variable). | CK-B1, CK-Q2, CK-Q6, XW-10 | Opus |
| L3.5 | **Offline and waiting.** Listen for `offline` and `online`. One banner: "No signal. List saved 9:25 am. 3 check-ins waiting to send." No layout jump. "3 check-ins sent." A "Waiting to send" clock on queued rows in the Done fold (reads the queue, never writes). The saved offline list keeps gender. Status words S3. | GIF-B1, GIF-B2, CK-Q4, CK-Q5, CK-Q14, CK-X4, XW-3, CK-B4 | Opus |
| L3.6 | **Not on site.** A fold with Sign in for each person (hidden offline). "2 not on site" opens it. An empty search names the filter that hides people. | CK-?1, CK-B3, CK-Q8, CK-X1, XW-32 | Sonnet |
| L3.7 | **By church** for director and zone leader: the list grouped by church with Call and Msg for each church leader (S1). | CK-?3, CK-X3 | Sonnet |
| L3.8 | **Preview circles** do something sensible in preview (a note that taps are off), not nothing. | CAP-B6 | Sonnet |

Runs: L3.0 (Fable, written in W1); L3.1 + L3.2 (Sonnet); L3.3 + L3.4 + L3.5 (Opus); L3.6 + L3.7 + L3.8 (Sonnet).

Acceptance:
- The function-body check passes for `_queueEntry`, `drainQueue`, `undoCheck` and the session pick.
- `session-queue-harness.js` and `preview-queue-harness.js` pass unchanged. New harness cases: a tap with the network down flips the row and queues one entry; a 5xx leaves the entry queued; Undo before send removes it; two fast taps on neighbouring rows check in the two right children.
- No new `fetch` or `await` sits between the tap and the row flip.
- The server `checkIn` path has no diff.
- Throttled phone run (LS): Slow 3G and offline at 390 px, 20 taps in a row, every child lands, nothing is dropped, the Undo toast covers no row.
- Still owed after this round and named in SHIP-READY: the burst load test of check-in (runbook step 8), and a look on a real phone.

Not built: CK-?4 (offline list stays church-only). XW-31 (no carried filter).

### L4. People (W2)

Regions: `openCamper` ~7256 to 7300, the pre-camp profile ~3615 to 3640, first-aid screens ~4430 to 4700, prayer screens ~4747 to 4810, the note sheet ~4292.

| task | what | items | builder |
|---|---|---|---|
| L4.0 | **Design note: one person screen** (`design-L4.md`). The fixed order (name, medical, contact, consents, the role's action, notes, attendance); a table of role by block that says shown, hidden or masked, taken from what the four screens show today; the named slots for L5; one Students list for first aid and prayer. Server scoping does not change. | PE-?6 | Fable |
| L4.1 | **Build the one screen.** A name strip, not the 340 px hero. Paint at once from the row, then fill. | PE-?6, PE-X1, PE-Q2, PE-Q12 | Opus |
| L4.2 | **Blocks.** Parent or guardian number up under medical (masked with Reveal where it is today; after Reveal: Call and Msg, no repeat toast). "No number on file". Sleeping line ("Sleeping: Classroom · Victory rooms C4, C5"; "room to be confirmed"). Consents on one row with a hint. "Tap to show. Each look is logged." Category names, not codes. No duplicate fields. "Sign out of camp" as an outline button; not on the prayer view. No "cancelled" hint on a search row. | PE-?2, PE-?3, PE-Q1, PE-X3, PE-B2, PE-B4, PE-B6, PE-B7, PE-Q3, PE-Q4, PE-Q5, DS-Q3, EST-9, XW-30 | Opus |
| L4.3 | **Retire the four old screens.** Every opener routes to the one screen. Delete the old renderers. | PE-?6 | Opus |
| L4.4 | **One Students list** for first aid and prayer. Keep the "On site only" tick; "1 more not on site · Show". No literal "&amp;". No in-page Back. | PE-?6, PE-?5, HM-X3, PE-B3, PE-B1, PE-Q6, EST-9 | Sonnet |
| L4.5 | **Notes.** "Save note" and a "Saved" toast; Review only for sensitive notes. A saved note shows at once. Prayer count fixed. Lavender "Prayer" tag. Notes as a feed. Ctrl or Cmd + Enter saves. | PE-?1, PE-B5, GIF-B3, PE-Q10, PE-Q11, XW-27 | Sonnet |
| L4.6 | **First-aid form.** One-line strip. Errors under the field. A failed save keeps the typed text on the phone: "Not sent. Kept on this phone." with a Send button, and "1 log not sent · Open" on the list. No auto retry. After a save, scroll to the new log. | EST-?9, GIF-B4, PE-Q7, PE-Q8 | Sonnet |
| L4.7 | **One word per thing** on people screens, from the L8.1 list. | PE-Q9 | Haiku |

Runs: L4.0 (Fable, written in W1); L4.1 + L4.2 + L4.3 (Opus); L4.4 + L4.5 + L4.6 (Sonnet); L4.7 (Haiku, after L8.1 exists; else it moves into L8.2).

Acceptance:
- The role-by-block table is a test fixture: a harness renders the screen for each role from one demo person and checks every block is shown, hidden or masked as the table says. Prayer: no consents, no parent number. First aid and church: parent number masked until Reveal. Money: director and admin only.
- No API call is added that a role could not make before. The server tests (`person.dto.test.ts`, `note.service.test.ts`, `role-floor.test.ts`) pass unchanged.
- The kept first-aid text survives a reload and is sent only on a tap. It is cleared after a good send and on sign-out.
- The four old renderers are gone (grep).
- LS takes one screenshot of the person screen per role.

Not built: PE-?4 follow-up tick. PE-X2 contact sheet from a row. Any alert on a sensitive note (D-14).

### L5. Before camp and money (W3)

Regions: My Youth (~3480 to 3640), Budget (~10354), accommodation screens (~6795 to 6860), Data "All records", the L4 person-screen slots, the L2 Home slot. Server: `budget.ts` read paths, the accommodation export, person patch for "Mark reviewed".

**The money rule.** Display and guards only. No change to how any amount is worked out. Budget totals and the parity test are untouched. Amounts come from the server's `paymentStanding`.

| task | what | items | builder |
|---|---|---|---|
| L5.1 | **My Youth rows.** "Needs: payment, consent". Blue card expiry shown; red "Expires before camp" counts as needing a blue card. "No leaders registered yet". | HB-?3, HB-Q7, HB-B6, HB-Q1 | Sonnet |
| L5.2 | **"Still needed", kept small.** One quiet line on Home and one filter on My Youth. It leads with leaders who have no valid blue card. Payment next. Medical and consent counts last, or dropped when zero. Fold the My Youth stats card. | HB-?1, HB-Q2, HB-X1, HB-Q5, HM-?6 | Sonnet |
| L5.3 | **Payment states.** The SPA reads the six states from the server. Director and admin see "Payment: $120 owing" on the person screen. A church login sees today's words, no amount. | HB-?2, HB-Q3, EST-10 | Opus |
| L5.4 | **Who owes.** Budget hero "Still owed $1,240 · 9 people", with the count explained. Church cards "$360 owed" open the names. "Amount unknown (no price on record)" is listed and never summed. Data "All records" gains "Payment owing" and "Cancelled" filters, with export. | HB-?6, HB-X2, HB-Q8, HB-Q9 | Opus |
| L5.5 | **Registration card** on the director and admin person screen: status, Cancel or Undo cancel, Record refund, Change where they sleep. Refund confirm, with a red warning when the refund is more than was paid (a flag, not a block). A way to clear a paid override and a refund. Data Import cards stay for bulk. | HB-?5, HB-X3, HB-B3, EST-13, HB-Q10 | Opus |
| L5.6 | **Blue card Undo and leader contacts.** One row with Undo. The leader contacts card shows what is set. | HB-B4, HB-B7, HB-Q6, HB-Q13 | Sonnet |
| L5.7 | **Accommodation words.** Empty states, Tent City wording, statuses in the director's words, plurals, "No church", the By ministry key. | HB-B5, HB-B8, CAP-B4, CAP-B5, HB-Q11, DS-Q8 | Haiku |
| L5.8 | **Mark reviewed.** Per person and a bulk clear in Data. An import never clears a review flag. | EST-?2 | Sonnet |
| L5.9 | **Accommodation export.** The Summary appendix lists cancelled people by name and church. | EST-?4 | Sonnet |
| L5.10 | **Three small test gaps** from `EST.md` (EST-12). | EST-12 | Sonnet |

Runs: L5.3 + L5.4 + L5.5 (Opus); L5.1, L5.2, L5.6, L5.8, L5.9, L5.10 (Sonnet); L5.7 (Haiku).

Acceptance:
- Budget totals for the demo seed are the same before and after (the parity test and `budget-xlsx-harness.js` pass unchanged).
- "Still owed" equals the sum of the listed people; unknown amounts are listed apart and not in the sum (test on the pure function).
- A church login never receives or shows an amount: the DTO test passes unchanged and the screen has no "$" for that role (harness).
- A refund larger than the amount paid shows the red warning and still saves after confirm.
- The Still needed line is one line, and with no missing blue cards it does not lead with consent counts.
- `accom-export-harness.js` passes with the new appendix.

Not built: amounts for church logins (HB-?2 C). A church API block on overrides, cancel, refund or money (D-8).

### L6. Director and admin (W3)

Regions: Accounts (~8034 to 8300, ~10933 to 10956), Data Export and Reset (~10755 to 10806), Setup Wizard, Settings (`saveSettings` ~9007 to 9040), admin help (~8681, ~8786), Login activity. Server: `account.schema.ts` ~77, `account.service.ts` ~437 to 466, `settings.service.ts` ~162.

| task | what | items | builder |
|---|---|---|---|
| L6.1 | **Creating church logins.** The phantom-church form drops Password and labels Username as the base. After create, the two real logins show once in a sheet with one Send button each (share sheet, no Copy). | DR-B2, DR-B3, DR-Q8 | Opus |
| L6.2 | **Account rows.** Delete sits inside Edit. No clipped buttons. "All login passwords" becomes a collapsed card "Start of season: new passwords for everyone". Accounts help in one line. | DR-B6, DR-Q5, DS-Q11, XW-35 | Sonnet |
| L6.3 | **Data Export and Reset.** A Danger zone only here. A filled "Download audit workbook"; plain "Save defaults" and "Start close-out". The typed phrase and export-first rule do not change. Reset copy matches L7.6 and L7.7. Cut the two long sentences. Delete dead `adminNewYear` and the `adminRecords` redirect. | DR-?3, DR-Q4, DR-B4, DR-B5, XW-37, EST Q-14 | Sonnet |
| L6.4 | **Setup Wizard.** Titles and order fixed. Steps 9 to 11 are the three close-out steps. | DR-?3, DR-B7, DR-Q6 | Sonnet |
| L6.5 | **"Who's ready".** One list: each login, last sign-in, failed sign-ins (from L7.3), push on or off. Replaces the two counts. | DR-?5, DR-X3, DR-B9, EST Q-14 | Sonnet |
| L6.6 | **Settings.** A save from a stale tab is refused: "Settings changed on another device. Reload." (compare `updatedAt`). No dev history in help. | DR-B8, XW-36 | Sonnet |
| L6.7 | **Three console errors**: the director's 403 on `GET /accounts/users`, the 404 on `GET /notes/camper/:id`, the `frame-ancestors` meta. Fix by not making the call, not by loosening the server. | CAP-B7 | Sonnet |

Runs: L6.1 (Opus); the rest (Sonnet).

Acceptance:
- Creating a church makes the `b-` and `g-` logins and shows each password once; no password is in the DOM or a log after the sheet closes (harness).
- A stale settings save is refused with HTTP 409 and nothing is written (test); a fresh one saves.
- Each wipe button still needs the typed phrase and a fresh export; `session-teardown-harness.js` and `login-activity-harness.js` pass.
- The director's Home makes no request that returns 403 (harness reads the request log of a memory instance).
- `adminNewYear` and the `adminRecords` redirect are gone (grep).

Not built: DR-X2 "Camp year" page (DR-?3 B). DR-?4 (directors keep import).

### L8. Words (W4, alone)

Regions: strings anywhere in `public/index.html`, and server messages that reach the screen.

| task | what | items | builder |
|---|---|---|---|
| L8.1 | **Word list** (`WORDS.md`): one name per thing and per screen, the banned phrases ("the camp server", "Back office"), sentence case, no em dashes. And `SAFETY-WORDS.md`: every changed string about medical, consent, first aid, sign-out, incidents, masking or mode switch, old next to new, for Thomas. Written in W1 so lanes can use it. | XW-33 | Fable |
| L8.2 | **Apply it.** The 36 help tips, 113 hint lines, 113 em dashes, title case in strings, renamed labels. Strings only: no logic, no ids, no warning codes. | XW-16, XW-29, XW-33, XW-34 | Haiku |
| L8.3 | **Independent read.** A reviewer who has not seen the lanes reads every changed string in context and checks it against `WORDS.md`. | XW-33 | Sonnet (this is reviewer R17) |

Acceptance:
- Every string in `SAFETY-WORDS.md` is either unchanged in meaning or flagged for Thomas. None ships without his look (it is a line in SHIP-READY).
- `grep` finds no banned phrase and no em dash in user-facing strings.
- All harnesses pass (several pin strings: update the pin only where the string was meant to change).
- `IMPORT_WARN_LABELS` keys and every warning `code` are unchanged.

### LS. Screenshot gate (W4)

| task | what | items | builder |
|---|---|---|---|
| LS.1 | **The script and the rule.** A Playwright script (Playwright from `C:/dev/e2e-console/node_modules/playwright`; start from the capture scripts in `C:\dev\camp-review\scripts` and `CAPTURE.md`) that starts memory-mode instances of the round branch on ports 4293 (Hub) and 4294 (Portal), signs in as each demo login, and takes each main screen at 390, 820, 1180 and 1366 px. Lives in `scripts/screenshot-run.js`. Edit the camp `CLAUDE.md` rule: build lanes still do not drive a browser; the screenshot run does, on memory-mode instances only. | XW-?40, XW-40 | Sonnet |
| LS.2 | **Run it** on the final branch. A walker reads the shots and lists clipped text, overlaps, unreadable contrast, and any block a role should not see. Includes the reachable-screens list (L2), the person screen per role (L4), and the throttled check-in run (L3). | XW-?40 | Sonnet |

## 5. Migrations

Files only. Numbers are given in merge order, starting at **0034**. Thomas applies them to prod before Ship B is pushed, and sets each history label to `'00NN'`.

| order | task | what | when on prod |
|---|---|---|---|
| 1 | L7.3 | Failed-login history on the account (a column beside `login_history`). | Before Ship B |
| 2 | L7.7 | Side table for Full reset (overrides, refunds, cancellations; keyed on name keys and mobile key). | Before Ship B |
| 3 | L7.8 | Excluded flag and reason on check-in history rows. | Before Ship B |
| 4 | L7.8 | Data step, not a migration: `scripts/` SQL that marks the 70 events of 28 Sep, with a dry-run count first. | After Ship B, by Thomas |
| 5 | L7.5 | Drop of tables and columns with no reader. | **After** Ship B is live and checked (the code stops reading first) |

Not expected to need one: W0 (the alert id is a value, not a column), HB-?3 (`blueCardExpiry` is stored), EST-?2 (`needsReview` is stored), XW-36 (`updatedAt` exists), L7.4 (access rule only). If a lane finds it needs one, it says so in its report and the orchestrator numbers it.

## 6. The 11.1 console and the import delete guard (DR-?1)

What the console does today: the daily job (task `ElvantoSyncCamp`, 9:00, 9:10, 9:20) posts the Form, ticket and invoice files to `POST /import/{csv,tickets,invoices}` with `{csvData, updateExisting, dryRun}`. Any non-2xx from the camp app already becomes a `SyncError` of category `UPLOAD_REJECTED`: the run fails and the failure email goes out. The app's message text goes to the local log only.

Default design (W0.1 confirms or adjusts it; W0.2 builds it):

- Only a Form commit (`dryRun: false`) is checked.
- Limit: the import would delete **20 or more people, or a quarter of the camp or more** (people in the store before the import, not counting cancelled).
- Over the limit, the commit is refused unless the body has `confirmDeletes` equal to the delete count. Refusal: HTTP 409, `{code: "import-delete-confirm-required", message, deleted, limit}`. Nothing is written.
- The dry-run response gains `deleteConfirmRequired`. Nothing is renamed or removed. No warning code changes.
- If the count changed since the preview, the commit is refused again with the new count and the app shows the sheet again.

What this means for the console:

- **The console needs no change to stay safe.** It never sends `confirmDeletes`, so a daily import that would mass-delete is refused, the run fails, and the email goes out. Small withdrawals under the limit import as today.
- On such a day a director or admin imports that day's file by hand in the app: preview, read the red list, confirm.
- **Who tells whom.** The run writes `CONSOLE-NOTE.md` (the code, an example refusal body, what the 9:00 job does on a refusal, and the follow-ups below). It does not edit the console repo and does not message HOMESERVER. Thomas's shipping session sends one line to the session **"home server 2"** (the console work) before Ship A is pushed, and files the follow-ups in the console backlog.
- Console follow-ups, not in this round: a vetted email line for the new code ("My Youth Camp refused the import because it would delete N people. Import by hand."); whether the ticket and invoice files still post after a refused Form (recommend: stop the camp run at the refusal); the warning codes missing from `WARNING_CODES` in `src/run-camp.js`.
- HB-B2 changes a warning's message text only. Its `code` is unchanged, so the console is not affected.

## 7. Risk register

| # | risk | where | guard |
|---|---|---|---|
| 1 | **The check-in queue.** A display change breaks the tap, drops a queued check-in or checks in the wrong child. At camp this is 1,500 taps in an hour. | L3 (and L1.6 near it) | Display only. Four functions byte-identical (script). No refusal on `checkIn`. Queue harnesses plus four new cases. Opus builds, Opus deep review. Throttled run at 390 px. Named in SHIP-READY for a real-phone look. The burst load test is still owed. |
| 2 | The import guard refuses the daily import and nobody notices, or fails to refuse a mass delete. | W0.2 | Five tests. The refusal writes nothing. The console already emails on non-2xx. Console owner told before Ship A (section 6). |
| 3 | A role sees more than before on the new person screen, nav or More list. | L4, L2 | Role-by-block and role-by-screen tables written first (Fable), used as test fixtures. Server scoping untouched. Opus review on both. One screenshot per role. |
| 4 | Moving 283 toasts and changing sheets breaks a confirm or hides an error. | L1.6, L1.7 | Mechanical change, harness after each region, Sonnet deep review on the diff, screenshot run. |
| 5 | The viewport code (2245 to 2670) is fragile on iOS. | L1.6 | One variable only; the diff in that range is checked. Phone look named in SHIP-READY. |
| 6 | Pinch-zoom or the self-hosted font changes layout on iOS, or the font is missing offline. | L1.4 | Font in the precache list, `sw-harness.js`, screenshot run with the network off. Phone look. |
| 7 | Money shown wrong or to the wrong login. | L5 | Display only, server `paymentStanding`, parity test unchanged, Opus deep review. Church gets no amount. |
| 8 | First aid and prayer gain notices (an access change). | L7.4, L2.6 | Camp-wide only, never `leadersOnly`, snapshot change named, Opus review, tests for both roles. |
| 9 | A wipe-path change loses data or blocks a wipe that should run. | L7.6, L7.7 | Tests on memory mode only. Opus build and review. The typed phrase and export-first rule stay. |
| 10 | A dropped column or table had a reader. | L7.5 | Grep every reader. Code first, drop later, as its own step after Ship B. |
| 11 | The `leadersOnly` flag is removed as "leaders-only scope" and incident alerts reach church logins. | L7.5 | The flag stays (open point 3). `notification-visibility.test.ts` unchanged. |
| 12 | Three lanes edit one 11,776-line file at once. | W2, W3 | Regions per lane, `shared:` commits, serial merges, harness after each merge. L1 and L8 run alone. |
| 13 | A word change softens a safety message, or renames a label leaders know. | L8, DS-Q5, PE-Q9, XW-29 | `SAFETY-WORDS.md` to Thomas before Ship B. Independent reader. |
| 14 | The stale-settings refusal blocks a real save at camp. | L6.6 | Compare on `updatedAt` only; the message says what to do; test both ways. |
| 15 | The round changes a camp rule (a browser may be driven for screenshots). | LS.1 | The rule edit is narrow and written in `CLAUDE.md` before ship. |
| 16 | Ship A and Ship B drift apart. | ship | Ship A's tip is an ancestor of the round branch. One SW label each. |

## 8. Builders and review matrix

Builders: 6 Fable notes (W0.1, L1.0, L2.0, L3.0, L4.0, L8.1), Opus on W0.2, W0.6, L3.3 to L3.5, L4.1 to L4.3, L5.3 to L5.5, L6.1, L7.3, L7.4, L7.6, L7.7; Haiku on L1.2, L1.10, L4.7, L5.7, L8.2; Sonnet on the rest. One fixer per lane.

Each lane gets one combined reviewer (code, robustness, and the ponytail ladder on the lane diff). High-risk lanes get a second, Opus, on the risk alone.

| # | lane | reviewer | depth, model | looks at |
|---|---|---|---|---|
| R1 | W0 | combined | deep, Opus | Import guard, INC fixes: access and PII |
| R2 | W0 | design read | Fable | The guard against the console contract and `design-W0.md` |
| R3 | L1 | combined | deep, Sonnet | Tokens and sweep: nothing but looks changed |
| R4 | L1 | shared parts | deep, Sonnet | Toast, sheets, keyboard variable, header, nav plumbing |
| R5 | L7 | combined + access | deep, Opus | L7.1 to L7.4, walk test, text schema |
| R6 | L7 | wipes and migrations | deep, Opus | L7.5 to L7.8, each migration |
| R7 | L2 | combined | deep, Sonnet | Home and nav, whole-app UI |
| R8 | L2 | role leak | deep, Opus | Role-by-screen table against the code; notices for first aid and prayer |
| R9 | L3 | queue | deep, Opus | L3.3 to L3.5 and the queue rule |
| R10 | L3 | combined | standard, Sonnet | The rest of L3 |
| R11 | L4 | PII per role | deep, Opus | Role-by-block table against the code; masking; kept text on the phone |
| R12 | L4 | combined | standard, Sonnet | The rest of L4 |
| R13 | L5 | money | deep, Opus | L5.3 to L5.5: amounts, refunds, who sees them |
| R14 | L5 | combined | standard, Sonnet | The rest of L5 |
| R15 | L6 | accounts | deep, Opus | L6.1, L6.3, L6.5: logins, passwords, danger zone |
| R16 | L6 | combined | standard, Sonnet | The rest of L6 |
| R17 | L8 | words | standard, Sonnet | Task L8.3 |
| R18 | round | seam review | `/code-review high` | The whole diff, lane seams S1 to S12 |
| R19 | round | thermonuclear pass | Opus | Code quality; added abstraction must pass the ponytail ladder |
| R20 | round | ponytail | Sonnet | Changed files only |
| R21 | round | Impeccable | Sonnet | The UI, from the screenshots |
| R22 | round | PII scan | Opus | Diff, fixtures, screenshots, docs: no real names, numbers or secrets |
| R23 to R25 | round | assessors | Sonnet | Every IN id in the crosswalk marked landed, partial or missing, with evidence |

**Total: 25 reviewers for 77 tasks, about 1 per 3.** That is lighter than the max-mode guide of 1 per 2: a good share of the tasks are words, CSS and empty states, which the screenshot run checks better than a reader. The Opus reviewers sit on the queue, access, PII, money and wipes.

## 9. Gates

After every lane merge: `npm run typecheck`, `npm test`, `npm run harness`.

Script checks (the orchestrator runs them; they are short `git show` and `grep` commands, written once in the run folder):
- **Queue functions:** the bodies of `_queueEntry`, `drainQueue`, `undoCheck` and the session pick at the tip equal those at `5118d1b`.
- **Viewport range:** the diff of the viewport code is the keyboard variable only.
- **Look counts:** hex literals outside the token block and inline colour styles do not rise after W1.
- **Codes:** every import warning code at `5118d1b` still exists.
- **Access:** the `access-policy.a1.test.ts` snapshot diff is exactly the L7.4 change.
- **No prod:** no file names the prod host or a Supabase ref outside docs that already had them.

Once, after the final merge (W4): R18 seam review; R19 thermonuclear pass; R20 ponytail on changed files; LS.2 screenshot run at 390, 820, 1180, 1366; R21 Impeccable; R22 PII scan; R23 to R25 validation by item id; then verification-before-completion. One fixer round after the gates; anything left is listed in SHIP-READY, not hidden.

## 10. Ship plan

Nothing in the run ships. The run stops with `SHIP-READY.md`. Thomas ships with `bash scripts/ship.sh [--dry-run] <branch>` from a worktree that has the branch checked out.

**Ship A = W0.** Branch `camp-ship-a` at tag `camp-round-w0`. SW label **camp-v159**. No migration. Flagged mid-run as "Ship A ready"; the run carries on.
- Before the push: docs commit (below, the W0 part); the one line to "home server 2" (section 6); a look at the two W0 screenshots.
- Push after that day's 9:20 console import, so the first guarded import is the next morning's.
- Rollback: master allows no force push. Roll back with a revert commit and a new SW label.

**Ship B = the rest.** Branch `camp-round` at tag `camp-round-w4`. SW label **camp-v160**. It contains Ship A, so it works whether or not A went first.
- Before the push, in this order: Thomas reads `SAFETY-WORDS.md`; migrations 1 to 3 applied to prod and labelled; docs commit; phone look at the list below on a preview or straight after deploy; then ship.
- After the push: confirm `/sw.js` shows `camp-v160`; run the L7.8 data step (dry-run count first); later, the L7.5 drop; (EST-Q12 ops checks are in the backlog, not this round).
- Phone look list: bottom toast and Undo (XW-2), Back restores scroll (XW-6), keyboard after a check-in tap (CK-Q2, XW-28), status bar and theme colour (DS-Q1), the font offline (DS-B6), the instant flip (CK-?5), pinch-zoom (EST-?10).

**Docs before ship** (committed on the ship branch before `ship.sh`): camp `CLAUDE.md` (latest SW label, the screenshot-run rule, migration range, round pointer); `docs/reference/imports.md` (delete guard, `confirmDeletes`); `auth-and-accounts.md` (INC fixes, notices for first aid and prayer, failed logins); `at-camp-screens.md` (tabs per role, one person screen, check-in); `notifications-push.md`; `budget-money.md` (who owes); `infrastructure-and-safety.md` (wipe guard, reset side table, excluded events); `spa-platform-lessons.md` (toast, keyboard variable, font); `docs/PLANNED-IMPROVEMENTS.md` (section 11 as declined or deferred); `DEBUG.md`; `docs/PROGRAM-LOG.md`.

**Ship windows:** never Fri 17:30 to 20:00 or Sun 10:00 to 12:00.

## 11. Out

Left as is by his pick: PE-?4 (no follow-up tick), EST-Q3, EST-Q6, EST-Q11, EST-Q15 (not now), EST-Q17.

Out because of the option he picked: PE-X2 (contact sheet and phone icon on rows), HM-X4 ("Camp info" screen), HM-Q1 (no hero), DR-X2 ("Camp year" page), HM-X2 (a Still needed card), amounts for church logins, "My Church Hub" as a title, a More list for church logins.

Dropped in the cut: XW-13, XW-25 (its 44 px Sign out target ships in L1.8), XW-26, XW-31.

Deferred by earlier rulings: EST-1 to EST-5 (ARCH Q2), EST-15 (B-13).

Not asked, stays as today: CK-?4 (offline list for church logins only), DR-?4 (directors keep import).

Declined before this round and still declined: D-1 to D-28 in `EST.md` Part 3.

## 12. Open points for Thomas

All six ruled by Thomas on 6 Dec 2026. Build them as written.

1. **INC-2: RULED keep.** A zone leader may delete any notice for their own zone, a director's included. W0.6 pins it with a test; no server change.
2. **Now / Next: RULED all roles.** For zone leader, director and admin it sits below the More menu tiles (L2.3).
3. **EST-?8 B says "remove the leaders-only scope".** The only leaders-only thing in the code is the flag that hides incident alerts from church, first aid and prayer logins. **RULED keep the flag**; L7.5 removes only tables and columns that nothing reads.
4. **EST-Q12 is settings, not code**: the preview-database check and the error alert email are done in Vercel and Supabase. **RULED backlog**: L7.11 only adds an entry to `docs/PLANNED-IMPROVEMENTS.md`.
5. **RULED limit 20 or a quarter.** After Ship A, a daily console import that would delete 20 or more people, or a quarter of the camp or more, is refused and the failure email goes out; someone then imports that file by hand in the app. The console owner is told first (section 6).
6. **Three default-IN items you may want to amend**: DS-Q5 (the red medical pill becomes red bold "· Medical" text), PE-Q9 and XW-29 (renamed labels). RULED: build all three; every old to new word goes in `SAFETY-WORDS.md` and Thomas approves or reverts before Ship B.
