-- L7.10 (EST-14): put people back at camp after an accidental switch to pre-camp. DRY RUN BY DEFAULT.
-- Thomas runs it on prod by hand. It ends in ROLLBACK: read the output, then change the last line to COMMIT.
-- Do NOT undo the mode with the Switch button: the pre->at switch deletes every first-aid note.
-- Set camp_mode back with the SQL below instead (settings row), only if it is wrong.
--
-- Who is restored: everyone whose latest sign_out_history row is an 'out' with the revert reason below,
-- dated on or after :since. Change the two values on the first lines to match the incident.

begin;

create temp table _restore on commit drop as
select p.id, p.first_name, p.last_name, p.church_name
from people p
where p.lifecycle <> 'cancelled'
  and not p.at_camp
  and (select s.reason from sign_out_history s where s.person_id = p.id order by s."timestamp" desc, s.id desc limit 1)
        = 'Camp mode reverted to pre-camp'
  and (select s."timestamp" from sign_out_history s where s.person_id = p.id order by s."timestamp" desc, s.id desc limit 1)
        >= timestamptz '2026-09-27 00:00:00+10';   -- :since, Brisbane

-- DRY RUN: who would be restored (the count and the names)
select count(*) as people_to_restore from _restore;
select * from _restore order by church_name, last_name, first_name;

update people set lifecycle = 'arrived', at_camp = true, updated_at = now()
 where id in (select id from _restore);

insert into sign_out_history (id, person_id, type, leader_name, reason, author_id, "timestamp")
select 'restore-' || id || '-' || to_char(now(), 'YYYYMMDDHH24MISS'), id, 'in', 'Restore script',
       'Restored after accidental revert to pre-camp', 'restore-presence', now()
from _restore;

-- Only if camp_mode is wrong (set by SQL, never by the button):
-- update settings set camp_mode = 'at-camp';

rollback;   -- change to COMMIT once the dry run reads right
