-- Ads can carry a Traditional Chinese version next to the English one, and a
-- longer text (the card shows the start, the rest on tap of "More").

alter table public.ads drop constraint ads_body_length;
alter table public.ads add constraint ads_body_length check (char_length(body) <= 600);
alter table public.ads
  add column title_zh text constraint ads_title_zh_length check (char_length(title_zh) between 2 and 80),
  add column body_zh text constraint ads_body_zh_length check (char_length(body_zh) <= 600),
  add column cta_zh text constraint ads_cta_zh_length check (char_length(cta_zh) between 2 and 24);
