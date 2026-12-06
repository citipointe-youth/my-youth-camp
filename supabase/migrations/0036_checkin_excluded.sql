-- 0036: excluded flag and reason on check-in history rows (L7.8, EST Q-16, 6 Dec 2026).
--
-- A flagged row stays in check_in_history but leaves pulse, totals and the check-in log; the audit workbook lists it on its own sheet (the app reads
-- the flag; see session-roster.ts countedEntryFor and audit-export.service.ts). The app never sets
-- the flag: it is set only by the reviewed data step scripts/exclude-28sep-extra-in-events.sql, run
-- by Thomas on prod AFTER Ship B is live.
--
-- Additive, idempotent, default false: no existing row changes. Apply to prod BEFORE Ship B (every
-- check_in_history read maps the new columns). Then reconcile the history label to '0036'.
--
-- ROLLBACK (only after the code is rolled back): alter table check_in_history drop column if exists excluded_reason, drop column if exists excluded;
alter table check_in_history add column if not exists excluded boolean not null default false;
alter table check_in_history add column if not exists excluded_reason text;
