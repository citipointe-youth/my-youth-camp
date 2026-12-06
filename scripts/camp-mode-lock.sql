-- L7.10 (EST-14): the camp-mode lock, saved for the record (RECONSTRUCTED from the description in
-- infrastructure-and-safety.md: the live function body was never in the repo, so read it before use). NOT a migration and NOT applied by any code.
-- It was live from 27 Sep 2026 and dropped 1 Oct 2026 (docs/reference/infrastructure-and-safety.md).
-- It makes a switch from at-camp back to pre-camp fail in the database, for every whole-row settings writer.
-- The app already refuses the same switch on a camp day (admin.service.ts isCampDay), so this is an
-- optional second layer. Thomas applies it by hand, and MUST drop it after camp or New Year fails.

-- ---------- install (before camp) ----------
create or replace function public.lock_camp_mode_at_camp() returns trigger
language plpgsql as $$
begin
  if old.camp_mode = 'at-camp' and new.camp_mode is distinct from 'at-camp' then
    raise exception 'camp_mode is locked at at-camp while camp is running';
  end if;
  return new;
end $$;

drop trigger if exists settings_lock_at_camp on public.settings;
create trigger settings_lock_at_camp before update on public.settings
  for each row execute function public.lock_camp_mode_at_camp();

-- ---------- remove (after camp, before the end-of-camp switch or New Year) ----------
-- drop trigger if exists settings_lock_at_camp on public.settings;
-- drop function if exists public.lock_camp_mode_at_camp();
