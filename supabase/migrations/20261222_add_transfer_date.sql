-- Apply this migration if the payments table already exists.
alter table public.payments
  add column if not exists transfer_date date not null default current_date;

create index if not exists payments_transfer_date_idx
  on public.payments (transfer_date desc);
