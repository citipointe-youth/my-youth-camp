# Planned Improvements

Running log of designed-but-not-yet-built features and open topics to revisit. Each dated
section below is either (a) an approved design ready to turn into an implementation plan, or
(b) a topic flagged for a future brainstorming session — not yet scoped, don't build from these
without going through clarifying questions first.

---

## 2026-12-07 — First-aid resend can duplicate a log (IA-19, backlog, needs a server change)

A first-aid log that failed to send is kept on the phone and sent only on a tap. If the first post reached the server and only the reply was lost, Send makes a second log. Fix: a client id on the note so a resend cannot make a second log; needs a server change (`POST /notes` has no duplicate check). Until then the first aider adds an amendment to the extra log; nothing is deleted.

## 2026-12-06 — EST-Q12 settings checks for Thomas (backlog, no code)

Ruled 6 Dec 2026: backlog only. Both are Vercel and Supabase settings, not code. Look at them when there is time.

- **Preview builds use their own database.** Confirm a Vercel preview deployment does not share the production `DATABASE_URL` (the env vars were never checked: the 4 Nov review got a 403). If it does, give Preview its own Supabase project or branch, or no database.
- **One error alert email on the live app.** Today there is no alerting. Set up one email for runtime errors on production (a Vercel alert or a log drain), so a failing check-in tap is noticed during camp.

---

## 2026-11-09 status of the 7 Nov round (docs tidy)

The architecture round is fully shipped: Phase A `camp-v151` (6e44f59), Phase B `camp-v152` (faf06d1), Phase C C1-C16 `camp-v153` to `camp-v157` (C16 937738b), final patch `camp-v158` (be3e29c, rollback 937738b). The Phase A and B "Deferred" sections below are historical except the items listed here as still OPEN.

Still OPEN (from `camp-arch-2026-11-07/REPORT.md`):
- Left out by ruling: S5 (split index.html), D5 (atomic wipe/restore; Reset logs is not atomic), A5 (one audited-reveal module), P5 (delete `departed`), A4 (route floors as data, 104 routes).
- Optional DDL: drop `zones`/`groups` tables and `people.group_id` (0 rows). I3 name normalisation, I1 `needsReview` latch, A3 lock vs PATCH: all need a ruling.
- Tom's checks: first real check-in after Phase B saved (most important); phone checks for A, B, C1/C11, C15 and the camp-v158 items; load-test check-in bursts before next camp; fresh export before the next Reset logs (~8,300 rows); watch the deleteAll cascade at New Year (CR-P2).
- Known nits: pulse "Show all" clears saved filters; no "cancelled" hint on search row for a student cancelled after arrival; prayer profile shows "Sign out of camp"; NIT-1 banner reset duplicated, NIT-2 prayer phone masked then nulled, NIT-3 CR-M1 labels every refusal "cancelled"; 70 extra 'in' events from 28 Sep inflate export totals; payment standing has 6 states but the SPA reads only "owing"; 3-file import body not measured against Vercel 4.5 MB.
- CLOSED: console `WARNING_CODES` for `absent-kept-needs-review` / `ticket-possible-match` (done 7 Nov); SettingsService intents (D4); B-1 race (P3+D2).

---

## 2026-11-07 — Deferred from the camp architecture round (Phase B, `camp-v152`) — OPEN

Source: `src/camp-arch-2026-11-07/build/b-*.md`. None is a defect in what shipped.

- **SettingsService intents** (`stampExport`, `stampImport`, `clearTempPasswords`). B-7 converted the writers in place; moving them behind service intents lands with D4 (controllers lose their raw repos).
- **(Closed by P3+D2, 7 Nov:** check-in rows now come one per locked `transition`, and `save` writes history only on INSERT.) **The B-5 guard is per statement, not per row.** The SQL compares each new check-in row against stored rows only, so two new same-type rows for one person+session in a single save would both insert (the in-memory mirror would keep one). No writer does that today (`checkIn` adds one row per save). Fix if a batch writer ever appends several: insert the rows one by one, or dedupe in `appendHistories`.
- **(Closed by P3+D2:** neither adapter writes history on an update save.) In-memory sign-out history replaced on save.
- **The B-13 download timeout covers headers only**, not a stalled body (same as JSON calls).
- **The B-1 sign-vs-sign race** — closed by P3+D2 (row lock in `transition`), see below.

## 2026-11-07 — Deferred from the camp architecture round (Phase A, `camp-v151`) — OPEN

Source: `src/camp-arch-2026-11-07` (`ITEMS.md`, `RULINGS.md`, `IMPACT-SUMMARY.md`, `impact/*.md`).
None of these is a defect in what shipped. Phases B and C of the round are planned separately.

### Left out by ruling Q2
- **S5 — split `public/index.html`.** An asset/version seam: classic `<script src>` files loaded
  with `?v=camp-vNNN`, the service worker cache-first, and the harness extractors updated.
- **D5 — atomic wipe and restore.** `AdminService` touches 17 repositories with no transaction, so
  a failure mid-wipe leaves a partial state.
- **A5 — one audited-reveal module.** Medicare reveals live in the controller, contact reveals in
  the service.
- **P5 — delete the `departed` lifecycle state.** Nothing writes it; about 6 readers.
- **A4 — route floors as data.** Does not fall out of A1 cheaply (`impact/A1.md`): all 104 route
  entries in `router.ts` would need a `floor`, plus a check in `express-adapter.ts`, and about 20
  routes need any-of or "no permission" semantics. `role-floor.test.ts` stays the guard.

### Known residuals
- **(Closed by P3+D2, 7 Nov: every presence write is decided under `select … for update` in `IPersonRepository.transition`; cancel too, gate B M3.)** **B-1 sign-vs-sign race.** B-1 stops PATCH, import and check-in from reverting a sign-out, but two
  presence writers from stale reads still race: last commit wins on `atCamp`/`lifecycle` (both
  history rows are kept). It needs two leaders acting on one child within about 50 ms. Fix if ever
  seen: `select ... for update` and recompute in the Supabase sign path.
- **I3 — name normalisation is not unified.** Form matches lowercase within the church and needs the
  phone to agree; Ticket/Invoice match punctuation-stripped across churches, where a pool of one
  wins ("O'Brien" and "OBrien" differ). Unifying changes live matching, so it needs a ruling.
- **I1 — the `needsReview` latch.** No importer ever clears `needsReview`. Clearing it on import
  would drop the 21 current review flags, so I1 stays a pure refactor.
- **A3 — the accommodation lock does not cover PATCH.** `accommodationLocked` does not block
  `accommodationKind`/`accommodationLabel`/`accommodationOverride` edited through
  `PATCH /registrants`. Adding it would block a director's Data Import override while locked
  (`assertNotLocked` lets only admin through). Unruled; recommend leave.
- **`absent-kept-needs-review` warnings are not capped** (`absent-will-delete` caps at 50). A wrong
  Form export against the full DB could list hundreds. Add a cap if it gets noisy.

### Optional DDL
- **Drop the `zones` and `groups` tables and `people.group_id`.** 0 rows each and 0 people with a
  `group_id` (production read, 7 Nov). P3+D2 deletes the repositories but leaves the tables;
  dropping them is a migration and was kept out (`IMPACT-SUMMARY.md` §5).

### Follow-up outside this repo
- **11.1 console `WARNING_CODES`** (`run-camp.js`, about lines 403-440): add
  `absent-kept-needs-review` ("Absent from file — KEPT, needs review (ticket/invoice/payment on
  record)") and `ticket-possible-match` ("Possible match — not applied, orphan created"), both
  severity review. Until then the console shows a prettified fallback label.

## 2026-09-04 — Follow-ups from individual overrides / cancels / refunds (`0022`) — OPEN

The feature shipped and is live (see CLAUDE.md's 2026-09-03 section; `0022` applied and
reconciled, deployed as `cbbab80`). These are the things deliberately **not** done, kept here
because they are candidates for next year's version. Nothing below is a defect in what shipped.

### Two decisions the owner still has to make

| # | Decision | Why it was left open |
|---|---|---|
| 1 | **Should a `church` login be able to set overrides / cancel / refund via the API?** | `person.service.update` requires only `registrant:write`, which `church` holds, so the API accepts these four fields (`accommodationOverride`, `amountPaidOverride`, `refundAmount`, `status`) from a church account even though no UI offers them. It is **consistent with the existing convention** — `amountPaid`, `needsReview` and `ticketNumber` behave the same way — so tightening it is a deliberate change to an established pattern that could break live church workflows, not an obvious fix. But it is new reach over *money*. Options: gate the four behind `budget:manage`/`admin:manage` for non-owner-scoped actors, or accept the convention explicitly. **No task-level review ever asked this; it surfaced only at the whole-branch pass.** |
| 2 | **Sign off (or don't) on names in the accommodation export.** | Cancelled people now appear by full name + church in a Summary appendix of a sheet that was previously pure aggregate counts. That shape was forced: un-filtering the allocation sheets would have moved live room/cohort/tent counts. Correct, but a first for that export and privacy-adjacent. |

### Known ceilings worth revisiting

- **`reset()` and `newYear()` will delete every override, refund and cancellation.** Both call
  `personRepo.deleteAll()` unconditionally (`admin.service.ts:127,254`). The Form-import sweep
  guard protects these five columns against a re-import, but **not** against the rollover — which
  is precisely the operation that runs between camps. If next year's rollover is expected to
  preserve any of this, the upgrade path is the `allocation_overrides` side-table pattern keyed on
  `firstNameKey`/`lastNameKey`/`mobileKey` (`src/core/entities/allocation-override.ts:12-18`),
  which survives a hard delete by construction. There is a `ponytail:` note at the guard saying so.
- **No way to reverse a cancel, or clear an override, from the UI.** The service supports
  un-cancelling (the `unCancelling` branch and its test exist) and the API accepts `null` for all
  three override fields — only the UI omits both. Per the spec, blank means "keep existing". An
  admin who cancels the wrong person currently needs a direct `PATCH`. A reverse action on the
  cancels/refunds card is the obvious small addition.
- **The two budget implementations must stay in lockstep by hand, forever.**
  `src/services/budget.ts` is dead server-side; the SPA mirror in `public/index.html` is what
  actually runs. They have already drifted once historically. Any change to person-value maths has
  to be made twice, and only review catches a divergence.

### Tooling / test debt

- **`scripts/budget-xlsx-harness.js` is broken** by unrelated signature drift from 2026-08-05
  (`_personValue` gained a `,tag` parameter). Pre-existing and unrelated to this work, but it has
  now blocked byte-level verification of export changes twice running. Worth 20 minutes.
- **The SPA has no fetch-mocking harness at all.** The Critical bug found in this branch's final
  review — the accommodation export's appendix silently always empty, because `RENDER.accom` never
  passed `includeCancelled=1` — was invisible to `scripts/accom-export-harness.js` *by
  construction*, since that harness injects fixture rows straight into the export function and
  never exercises the real fetch. The current guard is a static source-regex assertion. Any harness
  that could exercise a real fetch path would close a whole class of gap.
- Small gaps, each cheap when the file is next open: `person.dto.test.ts` never asserts
  `cancelledAt` on output; no test pins that re-submitting an unchanged `refundAmount` doesn't
  re-stamp `refundedAt`; `registrant.controller.test.ts` (new) covers the two numeric validation
  branches but not `accommodationOverride`'s enum branch.

## 2026-07-31 — Owner answers to web-push §12 q9–12 (ANSWERED — record of record)

The last four open questions on web push. All organisational; none blocked the build. With these
answered **nothing gates rollout to real leaders**, and the tick + check-in warning went live the
same day (see CLAUDE.md's 2026-07-31 section).

| # | Question | Owner's answer |
|---|---|---|
| 9 | Posture on Apple/Google/Mozilla receiving push **metadata** (endpoint, timing, size — never camper data)? | **Accepted.** Proceed in this form. |
| 10 | Is any account holder under 18? | **No.** Every login holder is a trusted leader who has been through compliance training. |
| 11 | Who owns and publishes the privacy notice? | **The youth team**, as part of updating the compliance data. |
| 12 | Who delivers the iOS "Add to Home Screen" comms, and when? | **At the pre-camp training day**, ahead of camp. |

### What still matters despite these being answered

- **⚠ Q10 is a statement about TODAY's accounts, not a permanent property.** If a login is ever
  issued to someone under 18, that device registration becomes a minor's personal data and the
  org's consent posture for minors applies. Re-ask then; do not treat this row as settled forever.
- **Q12's answer avoids a specific trap, and that is why the timing matters.** Installing to the
  Home Screen puts the app in a **separate storage partition**, so the leader is logged out and must
  sign in again — with a randomised `Word.###` password from the distributed CSV, plus an initials
  re-prompt. Doing that at a training day is supported; doing it mid-camp is the failure the
  question was raised about. **If the training day slips, this cost comes back.**
- **iOS still gives no notification permission prompt until the app is installed to the Home
  Screen.** The design names this as the single biggest adoption risk to the whole feature. The
  answer to q12 is a plan to mitigate it, not a removal of it: **assume alerts reach roughly the
  fraction of leaders who actually complete the install, and keep nothing safety-critical dependent
  on a push alone.** The in-app notice remains the guaranteed channel.

## 2026-07-30 — Owner decisions on the notification/incident review (ANSWERED — record of record)

Seven questions were put to the owner before any dependent code was written. These are their
answers **and the reasoning**, so a future session doesn't re-litigate them or quietly build
something that was declined.

| # | Question | Owner's answer |
|---|---|---|
| 1 | Incidents workflow: review state, server-side acknowledgement, `occurredAt`, alert expiry? | **`occurredAt` (optional) and 12-hour alert expiry ONLY.** Review state and server-side acknowledgement **declined**. |
| 2 | Should a zone leader see other zones' incidents? | **Keep camp-wide.** Confirmed intended, not an oversight. |
| 3 | Soft-delete incidents? | **No — hard delete stays.** |
| 4 | Should a zone leader be able to file against another zone? | **Keep allowed.** The existing test pinning this (`incident.service.test.ts:51`) stands. Zone was still constrained to the four `ZONE_NAMES` so a typo can't mis-file a record. |
| 5 | Is web push actually shipping, or is the in-app notice the whole feature? | **Web push IS shipping for this camp.** Phases 4–6 built and deployed 2026-07-30, inert until the VAPID keys are set. |
| 6 | The four organisational questions in the web-push design §12 | **ANSWERED 2026-07-31** — see the 2026-07-31 section below. Nothing organisational gates rollout now. |
| 7 | Turn the tick on this session? | **No** — the owner is doing the Supabase/Vercel configuration themselves. See `docs/archive/DEPLOY-NEXT-STEPS-2026-07-30.md`. |

### ⚠ Declined — do NOT build these without asking again

Each was designed and costed during the review and each was consciously turned down. They are
recorded here because "nobody thought of it" and "the owner said no" look identical six months later.

- **Incident review state** (`reviewedAt`/`reviewedBy`/outcome note). The gap is real and was
  explained: low-severity incidents are meant for an end-of-day review, but an incident carries no
  state, so a director re-reads the same undifferentiated list every evening with no record of what
  has been actioned. Declined anyway.
- **Server-side acknowledgement of high-severity alerts.** "Got it" still writes only to
  `localStorage['cp_dismissed_notices']` on one device: there is **no server record that the
  director ever saw a safeguarding alert**, the same person on a second device sees it again, and
  the audit workbook has no acknowledgement column. Declined.
- **Zone-scoping `incident.list()`.** Every `zoneLeader` reads every zone's incident summaries,
  including ones naming minors they have no relationship to. This remains the one place the app
  departs from the `canAccessPerson`/`canAccessChurch` discipline it applies everywhere else, on its
  most sensitive record type — **by explicit decision**, not by accident.
- **Soft-delete incidents.** An append-only safeguarding record can be hard-deleted by admin or
  director with nothing recording that it existed, and the workbook export silently loses it.
- **QA round 2026-11-03/04 (declined or ruled leave):** per-request check so deleted or demoted accounts lose access before 48 h; any alert or "tell X now" prompt for a sensitive note; single-church notices; queueing failed live check-ins (banner only; reversed 7 Nov as B-17, camp-v152); phone extensions and "or" numbers; changing director/admin delete of an arrived child, prayer's plain parent numbers, or church cancel via the API.

### Still open

- ~~**Web-push design §12's four organisational questions are UNANSWERED**~~ → **ANSWERED
  2026-07-31, see the section below.** Rollout is no longer gated on anything organisational.
- ~~**Incidents are still unreachable pre-camp**~~ (item 4.7) → **PUT TO THE OWNER 2026-07-31 and
  CLOSED: leave exactly as-is.** They confirmed Incidents *should not* be reachable pre-camp, which
  is already the live behaviour (the pre-camp home card was removed 2026-07-20). **No hard mode
  gate was added, deliberately** — one was built on 2026-07-17 and reverted the same day because it
  stranded already-logged records, and prod currently holds **6 incidents, 3 high-severity, all
  logged pre-camp** against a September camp. So the screen still renders if reached, keeping those
  reviewable and deletable. Don't "finish the job" by gating it.
- ~~**Migration history drift**~~ → **FIXED 2026-07-31.** All six rows reconciled; the history table
  now reads exactly `0001`–`0019` with no gaps. See CLAUDE.md's 2026-07-31 section for the method
  and the reversal mapping. ⚠ Stays clean only if the reconcile step follows every future
  `apply_migration` — it has been skipped six times.

---

## 2026-07-20 — Discount codes: classify as "paid in full" (BUILT, THEN SUPERSEDED — CLOSED)

> **Status correction, 2026-07-29.** This design was BUILT (migration `0015`, `applyDiscountOverrides`,
> the `budget:manage` capability, `PATCH /settings/discount-overrides`) and shipped to prod on
> 2026-07-27 — the "not yet planned/implemented" line at the bottom of this section was stale from
> the moment it shipped. It has since been **superseded** by the 2026-07-29 ticket-classification
> rework: a per-code dollar amount became a per-code TAG (`inperson` / `sponsor` / `discount`), and
> migration `0017` carried every existing override key across as `'inperson'`. `settings.discount_code_overrides`
> still exists in the DB and still round-trips, but nothing reads it. Design:
> `docs/superpowers/specs/2026-07-29-seven-item-batch-design.md`. Kept below for history only —
> **do not build from it.**

### Original design (historical)



**Problem:** Some registrants show `registrationCost: 0` on their ticket because a discount code
was used to represent a manual EFTPOS/cash payment made at registration time (not a real
sponsorship). Today the Budget & Costings total ignores this — the money was actually collected,
but the app buckets these registrants as "Sponsored $0" and the grand total undercounts what's
actually available.

**Goal:** Let an admin/director mark a discount code as "paid in full" so the registrants who
used it (and whose ticket currently shows $0/unrecorded) count toward the budget total at the
right dollar value — either auto-filled when the value is inferable, or typed in manually when
it isn't.

### Decisions (confirmed via clarifying questions)

| Question | Decision |
|---|---|
| Classify per discount code or per registrant? | **Per discount code** (global — applies to everyone who used that code) |
| Where does the "known" value come from? | **Dataset's "Full" price** — the highest recorded positive `registrationCost` in scope |
| Flat amount per code, or per-registrant amount? | **One flat amount per code** |
| Who can edit it? | **Admin + Director** (both already see Budget & Costings) |
| Re-bucket into a normal cost category, or a separate lump-sum add-on? | **Re-bucket** — becomes a normal category row (e.g. "Full — $180"), flows through existing budget/CSV logic unchanged |
| Apply to every registrant with that code, or only $0/null ones? | **Only $0/null** — never overwrite a genuinely-recorded nonzero cost |

### Design

1. **Storage.** New JSONB column `discount_code_overrides` on the `settings` table, default
   `{}` — `Record<string, number>` mapping discount code → override dollar amount. Mirrors the
   existing `last_temp_passwords` JSONB-array pattern already on `CampSettings`; no new table.
2. **One field, two use cases.** The "toggle" (known value) and "manual entry" (unknown value)
   collapse into a single editable amount field per code:
   - Clicking "Mark paid in full" pre-fills the field with the dataset's `fullAmount` (one click,
     no typing) when a `fullAmount` exists.
   - If there's nothing to pre-fill, or the admin wants a different figure, they type the amount
     directly — same field.
   - Clearing the field removes the override (code reverts to normal behavior).
3. **Budget calculation (`src/services/budget.ts`).** New pure function
   `applyDiscountOverrides(people, overrides)` runs before `computeBudget`: for each person whose
   `discountCode` matches an override key **and** whose `registrationCost` is `null`/`0`, returns
   a copy with `registrationCost` set to the override amount. Untouched for anyone with a real
   nonzero cost already recorded. Output flows through the existing `computeBudget` unchanged —
   category bucketing, per-church totals, grand total, and CSV export all pick it up for free.
4. **API & permissions.** Settings writes currently require the `admin:manage` capability, which
   director doesn't hold. Add a new narrowly-scoped capability `budget:manage` (granted to
   `admin` and `director`, same pattern as `export:compliance`) and a dedicated
   `SettingsService.updateDiscountCodeOverrides` method — don't widen general settings-editing to
   director.
5. **UI.** Inline editable amount field added to each row of the existing "Discount codes" card
   on the Budget & Costings screen — no new screen. SPA mirror (`computeDiscountSummaryClient`)
   gets the same `applyDiscountOverrides` logic ported to JS.
6. **Tests.** Unit tests in `budget.test.ts` for `applyDiscountOverrides` (only overrides
   $0/null, ignores nonzero, feeds correctly into `computeBudget`'s grand-total invariant), plus a
   settings-service test for the new `budget:manage` permission gate.

**Status:** design approved, not yet planned/implemented. Next step when picked up: write an
implementation plan (superpowers writing-plans) and execute.

---

## Deferred — full Web Push + proactive check-in-window warnings (item 10)

Split out of the 2026-07-23 batch by owner decision: build everything else first, then design
Web Push properly with risk analysis. Spec to be written at
`docs/superpowers/specs/2026-07-23-web-push-design.md`. Covers (a) **item 10** — automatically
notify a church ~1h before its check-in window closes if daily check-ins aren't done, with the
count remaining — which needs a real server-side scheduler (the app is serverless with no cron
today) AND a delivery channel that reaches a closed app; and (b) **full Web Push** (VAPID keys,
push subscription storage, service-worker `push`/`notificationclick` handlers) as that channel.
Must analyse privacy (subscription + PII storage, opt-in consent, minors), performance (fan-out
cost on serverless, cron cadence, Vercel Cron), and pros/cons vs the lazy in-app model that
item 9's scheduled notices already use. **Design only until approved — do not implement.**

## Delivered 2026-07-23 (was "future topics")

These were the owner's queued topics; all shipped in the 2026-07-23 batch (see CLAUDE.md):
- ~~Editor/church initials requirement~~ → **item 7** (enforced at login, auto-applied, quick-switch).
- ~~Split first-day sign-in from daily check-in~~ → **item 8** (wide button + greying, distinct faces).
- ~~Time-based lock behavior~~ → **item 11** (hard AM/PM windows, blocked outside windows/camp days).
- ~~Sign-in workflow & late sign-ins~~ → **item 3** (in-place list re-render, one-tap church sign-in).
- ~~Sign-in/out UI latency~~ → **item 3** (`_invalidate('/attendance')` now clears
  `/registrants`+`/campers`, so the in-place re-render shows the change immediately).
