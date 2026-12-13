-- Events we take off the app without deleting them (e.g. the listed ones by
-- SideQuest Picks). Only the service role sets the flag; nobody sees a hidden
-- event, so it drops out of every list, the calendar and direct links.

alter table public.events add column hidden boolean not null default false;

drop policy "Signed-in users see events" on public.events;
create policy "Signed-in users see events" on public.events for select to authenticated
  using (not hidden);
