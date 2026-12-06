-- L7.8 data step (EST Q-16): flag the extra 'in' check-in events of 28 Sep so totals and the export
-- stop counting them. THOMAS RUNS THIS ON PROD. No code run ever executes it. Run after Ship B is live
-- and migration 0036 (excluded, excluded_reason on check_in_history) is applied.
--
-- What counts as "extra": an 'in' row on a 28 Sep session whose previous row for the same person and
-- session is also an 'in' (a repeated tap with no 'out' between). The first 'in' stays counted.
-- Nothing is deleted. The rows stay in the table, flagged.
--
-- STEP 1  Dry run: run only this select. The count should be 70. Read the sample rows before going on.
-- STEP 2  Run the transaction below. It stops by itself if the count is not 70.
-- STEP 3  Rollback of the data step: the last statement in this file.

-- ---------- STEP 1: dry run (changes nothing) ----------
with ranked as (
  select id, person_id, session_id, type, "timestamp",
         lag(type) over (partition by person_id, session_id order by "timestamp", id) as prev_type
  from check_in_history
  where session_id like '2026-09-28~%'
)
select count(*) as extra_in_events from ranked where type = 'in' and prev_type = 'in';

-- sample (first 20) to read before running step 2
with ranked as (
  select id, person_id, session_id, type, "timestamp",
         lag(type) over (partition by person_id, session_id order by "timestamp", id) as prev_type
  from check_in_history
  where session_id like '2026-09-28~%'
)
select id, person_id, session_id, "timestamp" from ranked where type = 'in' and prev_type = 'in' order by "timestamp" limit 20;

-- ---------- STEP 2: flag them (run after reading step 1) ----------
begin;
do $$
declare n int;
begin
  with ranked as (
    select id, type,
           lag(type) over (partition by person_id, session_id order by "timestamp", id) as prev_type
    from check_in_history
    where session_id like '2026-09-28~%'
  ), hit as (
    update check_in_history h
       set excluded = true, excluded_reason = '28 Sep extra in (repeated tap, no out between)'
      from ranked r
     where h.id = r.id and r.type = 'in' and r.prev_type = 'in' and h.excluded = false
    returning h.id
  )
  select count(*) into n from hit;
  if n <> 70 then
    raise exception 'expected 70 extra in events, found % - nothing changed', n;
  end if;
end $$;
commit;

-- ---------- STEP 3: undo (only if needed) ----------
-- update check_in_history set excluded = false, excluded_reason = null
--  where excluded_reason = '28 Sep extra in (repeated tap, no out between)';
