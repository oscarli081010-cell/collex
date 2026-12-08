-- How far a listing's photos are zoomed in, as a percentage (100 is the whole crop, up to 400). The zoom is centred on
-- the framing point (cover_x, cover_y), as in CSS transform-origin, so the point chosen stays put as it zooms.
-- Empty means 100.
alter table public.conferences
  add column cover_zoom smallint check (cover_zoom between 100 and 400),
  add column thumb_zoom smallint check (thumb_zoom between 100 and 400);
grant insert (cover_zoom, thumb_zoom), update (cover_zoom, thumb_zoom) on public.conferences to authenticated;
-- Public like the position columns (see 0037: a new column needs adding to the select grant).
grant select (cover_zoom, thumb_zoom) on public.conferences to anon, authenticated;
notify pgrst, 'reload schema';
