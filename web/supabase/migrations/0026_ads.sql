-- Hand-made ads shown as a card among the events. Added and edited by us in
-- the Supabase dashboard (service role); signed-in users only read the live
-- ones.

create table public.ads (
  id uuid primary key default gen_random_uuid(),
  title text not null constraint ads_title_length check (char_length(title) between 2 and 80),
  body text constraint ads_body_length check (char_length(body) <= 200),
  -- Who the ad is from, shown as "Sponsored · <advertiser>".
  advertiser text not null constraint ads_advertiser_length check (char_length(advertiser) between 2 and 60),
  cta text not null default 'Learn more' constraint ads_cta_length check (char_length(cta) between 2 and 24),
  url text not null constraint ads_url_format check (url ~ '^(https://|/)' and char_length(url) <= 500),
  image_url text constraint ads_image_format check (image_url ~ '^https://' and char_length(image_url) <= 500),
  image_credit text constraint ads_image_credit_length check (char_length(image_credit) <= 200),
  -- Where it shows: the Public events list, Activities, or both.
  placement text not null default 'both' constraint ads_placement check (placement in ('public', 'community', 'both')),
  active boolean not null default true,
  starts_on date,
  ends_on date,
  created_at timestamptz not null default now()
);

alter table public.ads enable row level security;
create policy "Signed-in users see live ads" on public.ads for select to authenticated
  using (active and (starts_on is null or starts_on <= current_date) and (ends_on is null or ends_on >= current_date));
grant select on public.ads to authenticated;
