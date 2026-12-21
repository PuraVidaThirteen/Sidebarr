-- Expert payout accounts and the record of who is owed what.
-- Run in the Supabase SQL editor. Safe to re-run.
--
-- Until an expert has a connected Stripe account, the $75 charge stays in
-- Sidebarr's Stripe balance: $60 is owed to the expert, $15 is Sidebarr's fee
-- (Stripe's card fee comes out of the $15). Once stripe_account_id is set,
-- the charge splits automatically.

create table if not exists public.expert_stripe_accounts (
  user_id text primary key,
  stripe_account_id text not null,
  created_at timestamptz not null default now()
);

alter table public.expert_stripe_accounts enable row level security;

-- The app never reads or writes this table. The book-session function uses
-- the service role. Members cannot see payout account ids.
