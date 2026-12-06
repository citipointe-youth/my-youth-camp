-- 0037: drop tables and columns that nothing reads or writes (L7.5, EST-6 / EST-?8, 6 Dec 2026).
--
-- !! APPLY ONLY AFTER SHIP B IS LIVE AND CHECKED !!  Ship B is the code that stopped reading and writing
-- every object below (the SELECT * mappers, the insert and update column lists, the import and the
-- account service). Applying this before Ship B is live breaks the live app: the camp-v158 code inserts
-- people.school, people.group_id, users.mobile and churches.contact_phone on every save.
-- Do not apply it with the Ship B migrations (0034 to 0036); apply it afterwards, on its own.
--
-- Reader audit (grep of src/, scripts/, public/index.html, against the L7.5 commit): no reader and no
-- writer remains for any of these, always empty:
--   people.school            (was import column "school"; never in the Elvanto export; not in the DTO)
--   people.group_id          (always null; only a null literal in the SPA)
--   users.mobile             (the SPA never sends it; no screen or service reads it)
--   churches.contact_phone   (superseded by churches.contacts; never read)
--   tables zones, groups     (0 rows; no repository ever read or wrote them)
-- KEPT on purpose (they have readers): people.amount_paid_override, people.accommodation_label (the SPA
-- shows it), notifications.scheduled_for, notifications.zone (scheduled and zone notices stay), and the
-- leadersOnly flag on notifications (ruled: keep).
--
-- Idempotent (if exists). Check first that they are empty on prod:
--   select count(*) from people where school is not null or group_id is not null;   -- expect 0
--   select count(*) from users where mobile is not null;                            -- expect 0
--   select count(*) from churches where contact_phone is not null;                  -- expect 0
--   select (select count(*) from zones) + (select count(*) from groups);            -- expect 0
--
-- ROLLBACK (data is empty, so the columns come back empty):
--   alter table people add column if not exists school text, add column if not exists group_id text;
--   alter table users add column if not exists mobile text;
--   alter table churches add column if not exists contact_phone text;
--   then re-run the create table zones / groups statements from 0001_baseline_schema.sql, and lock them as before:
--   alter table zones enable row level security; alter table groups enable row level security;
--   revoke all on zones, groups from anon, authenticated;
alter table people drop column if exists school;
alter table people drop column if exists group_id;
alter table users drop column if exists mobile;
alter table churches drop column if exists contact_phone;
drop table if exists zones;
drop table if exists groups;
