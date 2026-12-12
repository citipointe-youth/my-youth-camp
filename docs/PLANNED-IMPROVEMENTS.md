# Planned Improvements

The open backlog and the standing rulings. It was cut on 13 Dec 2026: only items that matter for the next camp were kept. All earlier entries, designs and reasoning are in `docs/archive/PLANNED-IMPROVEMENTS-to-2026-12.md`. Nothing listed as closed below should be reopened without asking Thomas.

## Open (all owner tasks, no code)

1. **Camp login on the console.** The console's stored camp credential is stale, so the 09:00 camp run has failed with AUTH_REJECTED since 10 Dec. Retype the login in console Setup, then run one Camp dry run on HOMESERVER. It must report `events matched: 1 distinct`; if N>1, fix the guard before camp.
2. **Console SMTP 535.** Failure emails have not sent since 1 Dec. Issue a new app password.
3. **Elvanto form name.** Check that the search `YOUTH CAMP 2027 |` finds the form. The fallback name is `YOUTH CAMP {year}`.
4. **Vercel settings (do these in the dashboard).**
   - A preview deployment must not use the production `DATABASE_URL`.
   - Add one runtime-error alert email on production.
5. **Roll-over to 2027 (H-?7).** Export the audit workbook first. Then run New Year, set the 2027 dates, and press "Update the camp schedule" on the console.
6. **Run-sheet.** Replace the infra-owner phone placeholder once the camp helpers are chosen.

## Closed 13 Dec 2026 (backlog cut, do not reopen)

- All owed phone and screen checks from the Nov-Dec rounds, the 35 layout spot-check findings and EYE-21. Real use at camp will report anything that matters.
- THOMAS-CHECKs IA-3 to IA-28: the shipped defaults stand.
- The check-in burst load test: camp 2026 ran fine.
- The 28 Sep extra-check-in exclusion script (the dry run found 0 rows, not 70; the roll-over wipes that data anyway).
- Migration `0037`, and dropping the `zones`/`groups` tables and `people.group_id`: empty columns, risk with no benefit.
- S5, D5, A5, P5, A4 (left out by ruling); I3, I1, A3 and the absent-warning cap (each recommended "leave").
- 0022 follow-ups:
  - A church login can set override/cancel/refund through the API. **Accepted** as the existing convention; no UI offers it.
  - Names in the accommodation export appendix: **accepted**.
  - Undo-cancel shipped in camp-v163.
  - The two budget copies (`src/services/budget.ts` and the SPA mirror) still change together by hand. This is a known cost, not a task.
  - The broken xlsx harness, the missing SPA fetch harness and the small test gaps.
- IA-19, a first-aid resend that can duplicate a log: rare; the amendment workaround covers it.
- Known nits, em dashes in server messages, the B-5 and B-13 notes, and the console `WARNING_CODES` follow-up (done at console `9c9a23b7`).

## Declined: do NOT build without asking

Each was designed and costed, then turned down. The reasoning is in the archive (2026-07-30 section).

- Incident review state (`reviewedAt` / `reviewedBy` / outcome).
- Server-side acknowledgement of high-severity alerts ("Got it" stays per-device).
- Zone-scoping `incident.list()`: zone leaders see every zone's incidents by decision.
- Soft-delete for incidents: hard delete stays.
- A hard mode gate on Incidents before camp (it was built and reverted on 17 Jul because it stranded logged records).
- From the QA round of 3-4 Nov:
  - a per-request check so deleted or demoted accounts lose access before 48 h;
  - an alert for sensitive notes;
  - single-church notices;
  - phone extensions;
  - changing director/admin delete of an arrived child, prayer's plain parent numbers, or church cancel through the API.

## Standing facts to re-check if they change

- **Push Q10:** no login holder is under 18. Re-ask if a login is ever issued to a minor.
- **iOS push** works only after Add to Home Screen. Keep nothing safety-critical dependent on push alone.
- **Migration history** stays clean only if the reconcile step follows every `apply_migration`.
