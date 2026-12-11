-- Up to three short answers to profile questions ("My hobbies are…"),
-- shown on a person's profile so people know who they're meeting.

create function private.valid_prompts(p jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select jsonb_typeof(p) = 'array'
    and jsonb_array_length(p) <= 3
    and not exists (
      select 1 from jsonb_array_elements(p) x
      where jsonb_typeof(x) <> 'object'
        or (select count(*) from jsonb_object_keys(x)) <> 2
        or jsonb_typeof(x -> 'q') is distinct from 'string'
        or jsonb_typeof(x -> 'a') is distinct from 'string'
        or char_length(x ->> 'q') not between 1 and 80
        or char_length(btrim(x ->> 'a')) not between 1 and 200
    );
$$;

alter table public.profiles add column prompts jsonb not null default '[]'
  constraint profiles_prompts_valid check (private.valid_prompts(prompts));
grant update (prompts) on public.profiles to authenticated;
