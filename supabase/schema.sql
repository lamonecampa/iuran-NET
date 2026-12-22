-- Iuran NET schema
create extension if not exists pgcrypto;

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  receipt_code text not null unique,
  kavling_number text not null check (length(trim(kavling_number)) between 1 and 20),
  amount numeric(12,2) not null check (amount > 0),
  transfer_date date not null default current_date,
  payer_name text,
  receipt_file_name text not null,
  receipt_drive_url text not null,
  drive_file_id text,
  status text not null default 'pending' check (status in ('pending','verified','rejected')),
  created_at timestamptz not null default now(),
  verified_at timestamptz,
  admin_note text
);

create table if not exists public.payment_months (
  id bigint generated always as identity primary key,
  payment_id uuid not null references public.payments(id) on delete cascade,
  billing_month date not null,
  unique(payment_id, billing_month)
);

create index if not exists payments_kavling_created_idx on public.payments (kavling_number, created_at desc);
create index if not exists payment_months_month_idx on public.payment_months (billing_month);

alter table public.payments enable row level security;
alter table public.payment_months enable row level security;

-- Public insert is required by the anonymous resident portal.
drop policy if exists "public can submit payment" on public.payments;
create policy "public can submit payment" on public.payments for insert to anon, authenticated with check (
  status = 'pending' and verified_at is null and admin_note is null
);

drop policy if exists "public can add payment months" on public.payment_months;
create policy "public can add payment months" on public.payment_months for insert to anon, authenticated with check (
  exists (select 1 from public.payments p where p.id = payment_id and p.status = 'pending')
);

-- Receipt lookup policy: public can read minimal receipt records by UUID for QR confirmation.
-- NOTE: Table-level SELECT exposes all selected columns to anonymous clients. For production,
-- replace this with a SECURITY DEFINER RPC returning only receipt-safe fields, or use Edge Function.
drop policy if exists "public can read submitted receipts" on public.payments;
create policy "public can read submitted receipts" on public.payments for select to anon, authenticated using (true);

drop policy if exists "public can read payment months" on public.payment_months;
create policy "public can read payment months" on public.payment_months for select to anon, authenticated using (true);

-- No public UPDATE/DELETE policies. Admin verification must use authenticated admin backend / service role.
