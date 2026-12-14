alter table public.profiles
  add column if not exists premium_until timestamptz,
  add column if not exists extra_limit integer not null default 0,
  add column if not exists usage_date date;

create unique index if not exists profiles_telegram_id_unique
  on public.profiles (telegram_id)
  where telegram_id is not null;

create table if not exists public.telegram_link_codes (
  id uuid primary key default gen_random_uuid(),
  telegram_id bigint not null,
  code_hash text not null unique,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.telegram_link_codes enable row level security;
revoke all on public.telegram_link_codes from anon, authenticated;
grant all on public.telegram_link_codes to service_role;

create index if not exists telegram_link_codes_expires_at_idx
  on public.telegram_link_codes (expires_at);
