-- Views and clicks on ads, so we can tell an advertiser how many students saw
-- and clicked their ad. Written only through record_ad_event; nobody reads the
-- table from the app (we read it with the service role).

create table public.ad_events (
  id bigint generated always as identity primary key,
  ad_id uuid not null references public.ads (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null constraint ad_events_kind check (kind in ('view', 'click')),
  created_at timestamptz not null default now()
);
create index ad_events_dedupe on public.ad_events (ad_id, user_id, kind, created_at desc);

alter table public.ad_events enable row level security;

-- One view and one click per person per ad per hour count, so scrolling past
-- the same card or tapping it again doesn't inflate the numbers.
create function public.record_ad_event(p_ad uuid, p_kind text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  if p_kind not in ('view', 'click') then
    raise exception 'Unknown ad event %', p_kind using errcode = '22023';
  end if;
  if not exists (
    select 1 from public.ads a
    where a.id = p_ad and a.active
      and (a.starts_on is null or a.starts_on <= current_date)
      and (a.ends_on is null or a.ends_on >= current_date)
  ) then
    return;
  end if;
  if exists (
    select 1 from public.ad_events e
    where e.ad_id = p_ad and e.user_id = me and e.kind = p_kind
      and e.created_at > now() - interval '1 hour'
  ) then
    return;
  end if;
  insert into public.ad_events (ad_id, user_id, kind) values (p_ad, me, p_kind);
end;
$$;

revoke execute on function public.record_ad_event(uuid, text) from public, anon;
grant execute on function public.record_ad_event(uuid, text) to authenticated;
