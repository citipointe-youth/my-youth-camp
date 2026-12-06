-- 0035: reset_keeps, the side table for Full reset (L7.7, EST Q-7, 6 Dec 2026).
--
-- Full reset copies each person's manual work (individual accommodation override, amount-paid
-- override, refund, cancellation) here, keyed on first name, last name and mobile digits (the
-- allocation_overrides keys). The next Form import that creates the same person puts it back and
-- deletes the row. New Year clears the table. Additive and idempotent: no existing row changes.
--
-- Must be applied to prod BEFORE the code deploys: reset() writes here and every Form import reads it.
-- Then reconcile the history label to '0035'.
--
-- ROLLBACK (loses any saved rows; only after the code that reads it is rolled back): drop table if exists reset_keeps;
create table if not exists reset_keeps (
  id text primary key,
  first_name_key text not null default '',
  last_name_key text not null default '',
  mobile_key text not null default '',
  accommodation_override text
    check (accommodation_override in ('tent','classroom') or accommodation_override is null),
  amount_paid_override numeric,
  refund_amount numeric,
  refunded_at timestamptz,
  cancelled boolean not null default false,
  cancelled_at timestamptz,
  created_at timestamptz not null default now()
);
alter table reset_keeps enable row level security;
revoke all on table reset_keeps from anon, authenticated;
