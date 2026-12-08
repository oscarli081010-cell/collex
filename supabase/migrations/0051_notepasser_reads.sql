-- What a Notepasser can read. Until now anyone on a committee could read its whole row: the console hid the marks,
-- private notes, minutes and history from a Notepasser, but the database handed them over (to open_chamber, to a plain
-- select, and to the live feed of changes, which follows the same policy).
--   * The row itself is read by Head Chairs and Co-Chairs only, and so are the released marks.
--   * open_chamber gives a Notepasser a copy without the marks, the minutes or the steps kept for Undo: what the
--     display needs and no more. The copy says so ("lean"), and save_chamber refuses it, so a copy trimmed for a
--     Notepasser can never be saved over the committee by someone who has since been made a chair.
--   * Changing a role moves the committee's version on, so every browser fetches the copy its new role is due.

drop policy "People on a committee read it" on public.chambers;
create policy "Chairs read their committee" on public.chambers
  for select to authenticated using ((select private.can_chair(id)));

drop policy "Chairs read their committee's released marks" on public.chamber_feedback;
create policy "Chairs read their committee's released marks" on public.chamber_feedback
  for select to authenticated using ((select private.can_chair(chamber_id)));

create or replace function public.open_chamber(cid uuid, known integer default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare c record; r text; s jsonb;
begin
  select id, owner_id, name, state, version into c from public.chambers where id = cid;
  if c.id is null or not private.in_chamber(cid) then
    raise exception 'That committee isn''t shared with you' using errcode = '42501';
  end if;
  r := case when c.owner_id = (select auth.uid()) then 'owner'
            else coalesce((select role from public.chamber_members where chamber_id = cid and user_id = (select auth.uid())), 'chair') end;
  if known is not null and known = c.version then
    return jsonb_build_object('same', true, 'version', c.version, 'name', c.name,
                              'owner', c.owner_id = (select auth.uid()), 'role', r, 'manage', private.can_manage_chamber(cid), 'now', now());
  end if;
  s := case when private.can_chair(cid) then c.state
            else (c.state - 'hist' - 'scores' - 'log') || jsonb_build_object('log', '[]'::jsonb, 'lean', true) end;
  return jsonb_build_object('state', s, 'version', c.version, 'name', c.name,
                            'owner', c.owner_id = (select auth.uid()), 'role', r, 'manage', private.can_manage_chamber(cid), 'now', now());
end $$;

create or replace function public.save_chamber(cid uuid, new_state jsonb, expected integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare c record; r text;
begin
  select id, state, version, name into c from public.chambers where id = cid for update;
  if c.id is null or not private.in_chamber(cid) then
    raise exception 'That committee isn''t shared with you' using errcode = '42501';
  end if;
  r := private.chamber_rank(cid);
  if r = 'notes' then raise exception 'A Notepasser can''t change the committee' using errcode = '42501'; end if;
  if new_state ? 'lean' then
    raise exception 'This browser had a Notepasser''s copy of the committee. The full one is loaded now.' using errcode = 'P0001';
  end if;
  if c.version <> expected then
    return jsonb_build_object('ok', false, 'version', c.version, 'state', c.state, 'now', now());
  end if;
  if r = 'cochair' and coalesce(new_state ->> 'step', '') = 'ended' and coalesce(c.state ->> 'step', '') <> 'ended' then
    raise exception 'Only a Head Chair can end the committee' using errcode = '42501';
  end if;
  update public.chambers
  set state = new_state,
      name = case when char_length(trim(coalesce(new_state ->> 'name', ''))) >= 2 then left(trim(new_state ->> 'name'), 80) else name end,
      version = c.version + 1, updated_at = now()
  where id = cid;
  return jsonb_build_object('ok', true, 'version', c.version + 1, 'now', now());
end $$;

create or replace function public.set_chamber_role(cid uuid, target uuid, new_role text) returns void
language plpgsql security definer set search_path = '' as $$
declare r text;
begin
  if new_role not in ('head', 'cochair', 'notes') then raise exception 'Choose Head Chair, Co-Chair or Notepasser' using errcode = '22023'; end if;
  if not private.can_manage_chamber(cid) then raise exception 'Only a Head Chair can change roles' using errcode = '42501'; end if;
  select role into r from public.chamber_members where chamber_id = cid and user_id = target;
  if r is null then raise exception 'They aren''t on this committee' using errcode = 'P0002'; end if;
  if r = 'admin' then raise exception 'A Collex admin''s role can''t be changed' using errcode = '42501'; end if;
  update public.chamber_members set role = new_role where chamber_id = cid and user_id = target;
  -- The copy a browser holds depends on the role: move the version on so each one asks again.
  if r <> new_role then update public.chambers set version = version + 1 where id = cid; end if;
end $$;
