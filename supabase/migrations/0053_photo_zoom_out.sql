-- Photos can be zoomed out as well as in: 50 (the whole photo at half the crop, with the box's colour around it) to 400.
alter table public.conferences drop constraint if exists conferences_cover_zoom_check, drop constraint if exists conferences_thumb_zoom_check;
alter table public.conferences
  add constraint conferences_cover_zoom_check check (cover_zoom between 50 and 400),
  add constraint conferences_thumb_zoom_check check (thumb_zoom between 50 and 400);
