-- Roles on a committee. The person who shared it is a Head Chair, and can make others Head Chairs too.
--   head     Head Chair: everything, including ending the committee, managing people and deleting it.
--   cochair  Co-Chair: runs the console in full except ending the committee; adds and removes Note-Passers only.
--   notes    Note-Passer: sees the committee and opens the display; changes nothing.
--   admin    A Collex admin on the committee (as before): treated as a Head Chair, not one of the 10 places.
-- Joining with the chairs' join code makes a Note-Passer; a Head Chair can then change anyone's role.
-- The database enforces all of it: saves from a Note-Passer are refused, and so is a Co-Chair's save that ends the committee.

alter table public.chamber_members drop constraint if exists chamber_members_role_check;
update public.chamber_members set role = 'cochair' where role = 'chair';
alter table public.chamber_members alter column role set default 'notes';
alter table public.chamber_members add constraint chamber_members_role_check check (role in ('head', 'cochair', 'notes', 'admin'));

-- The caller's standing on a committee: 'head', 'cochair', 'notes', or null when they're not on it.
create function private.chamber_rank(cid uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when exists (select 1 from public.chambers c where c.id = cid and c.owner_id = (select auth.uid())) then 'head'
    else (select case when m.role in ('head', 'admin') then 'head' else m.role end
          from public.chamber_members m where m.chamber_id = cid and m.user_id = (select auth.uid()))
  end
$$;
revoke execute on function private.chamber_rank(uuid) from public, anon;
grant execute on function private.chamber_rank(uuid) to authenticated;

-- Can work the console: a Head Chair or a Co-Chair.
create function private.can_chair(cid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(private.chamber_rank(cid) in ('head', 'cochair'), false)
$$;
revoke execute on function private.can_chair(uuid) from public, anon;
grant execute on function private.can_chair(uuid) to authenticated;

-- Can manage people, link and delete: a Head Chair, or any Collex admin.
create or replace function private.can_manage_chamber(cid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(private.chamber_rank(cid) = 'head', false) or (select private.is_admin())
$$;

create or replace function private.chamber_seats(cid uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select count(*)::integer from public.chamber_members where chamber_id = cid and role <> 'admin'
$$;

drop function public.add_chamber_member(uuid, text);
create function public.add_chamber_member(cid uuid, invitee_email text, new_role text default 'notes') returns text
language plpgsql security definer set search_path = '' as $$
declare
  c record;
  who record;
  me text;
  addr text := lower(trim(coalesce(invitee_email, '')));
  r text := coalesce(new_role, 'notes');
begin
  select id, owner_id into c from public.chambers where id = cid;
  if r not in ('head', 'cochair', 'notes') then raise exception 'Choose Head Chair, Co-Chair or Note-Passer' using errcode = '22023'; end if;
  if c.id is null or not (private.can_manage_chamber(cid) or (private.chamber_rank(cid) = 'cochair' and r = 'notes')) then
    raise exception '%', case when private.chamber_rank(cid) = 'cochair' then 'A Co-Chair can add Note-Passers only' else 'Only a Head Chair can add people' end using errcode = '42501';
  end if;
  if length(addr) > 254 or addr !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'That email doesn''t look right' using errcode = '22023';
  end if;
  -- Checked before looking the email up, so a full committee answers the same for everyone.
  if private.chamber_seats(cid) >= 10 then
    raise exception 'A committee can have up to 10 other people' using errcode = '54000';
  end if;
  perform private.note_invite(addr, 'chamber');
  select id, email, full_name into who from public.profiles where lower(email) = addr;
  if who.id is null then return addr; end if; -- no account: nothing happens, and the answer is the same
  if who.id = c.owner_id or exists (select 1 from public.chamber_members where chamber_id = cid and user_id = who.id) then
    return addr; -- already on it (they're on the team list already)
  end if;
  insert into public.chamber_members (chamber_id, user_id, role) values (cid, who.id, r);
  select coalesce(nullif(full_name, ''), email, 'A chair') into me from public.profiles where id = (select auth.uid());
  insert into private.chamber_mail (chamber_id, user_id, inviter) values (cid, who.id, coalesce(me, 'A chair'));
  return addr;
end $$;

-- A Head Chair changes anyone's role (not the owner's, nor a Collex admin's).
create function public.set_chamber_role(cid uuid, target uuid, new_role text) returns void
language plpgsql security definer set search_path = '' as $$
declare r text;
begin
  if new_role not in ('head', 'cochair', 'notes') then raise exception 'Choose Head Chair, Co-Chair or Note-Passer' using errcode = '22023'; end if;
  if not private.can_manage_chamber(cid) then raise exception 'Only a Head Chair can change roles' using errcode = '42501'; end if;
  select role into r from public.chamber_members where chamber_id = cid and user_id = target;
  if r is null then raise exception 'They aren''t on this committee' using errcode = 'P0002'; end if;
  if r = 'admin' then raise exception 'A Collex admin''s role can''t be changed' using errcode = '42501'; end if;
  update public.chamber_members set role = new_role where chamber_id = cid and user_id = target;
end $$;

-- Anyone can leave. A Head Chair removes anyone but a Collex admin; a Co-Chair removes Note-Passers.
create or replace function public.remove_chamber_member(cid uuid, target uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare r text;
begin
  select role into r from public.chamber_members where chamber_id = cid and user_id = target;
  if r is null then raise exception 'They aren''t on this committee' using errcode = 'P0002'; end if;
  if target is distinct from (select auth.uid()) then
    if private.can_manage_chamber(cid) then
      if r = 'admin' and not (select private.is_admin()) then
        raise exception 'A Collex admin leaves on their own' using errcode = '42501';
      end if;
    elsif not (private.chamber_rank(cid) = 'cochair' and r = 'notes') then
      raise exception 'A Co-Chair can remove Note-Passers only' using errcode = '42501';
    end if;
  end if;
  delete from public.chamber_members where chamber_id = cid and user_id = target;
end $$;

create or replace function public.join_chamber(code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  clean text := upper(regexp_replace(coalesce(code, ''), '[^A-Za-z0-9]', '', 'g'));
  c record;
begin
  if me is null then raise exception 'Log in to join a committee' using errcode = '42501'; end if;
  if (select count(*) from private.chamber_join_tries where user_id = me and at > now() - interval '15 minutes') >= 10 then
    raise exception 'Too many tries. Wait a few minutes and try again.' using errcode = '54000';
  end if;
  insert into private.chamber_join_tries (user_id) values (me);
  delete from private.chamber_join_tries where at < now() - interval '1 day';
  select id, owner_id into c from public.chambers where join_code = clean;
  if c.id is null then return null; end if;
  if c.owner_id = me or exists (select 1 from public.chamber_members where chamber_id = c.id and user_id = me) then
    return c.id;
  end if;
  if private.chamber_seats(c.id) >= 10 then
    raise exception 'That committee is full: it can have up to 10 other people' using errcode = '54000';
  end if;
  insert into public.chamber_members (chamber_id, user_id, role) values (c.id, me, 'notes');
  return c.id;
end $$;

create or replace function public.chamber_code(cid uuid, action text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  c record;
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  code text;
  b bytea;
begin
  select id, owner_id, join_code into c from public.chambers where id = cid;
  if c.id is null or not (private.in_chamber(cid) or (select private.is_admin())) then
    raise exception 'That committee isn''t shared with you' using errcode = '42501';
  end if;
  if action = 'get' then return c.join_code; end if;
  if not (private.can_chair(cid) or private.can_manage_chamber(cid)) then
    raise exception 'Only a Head Chair or Co-Chair can change the join code' using errcode = '42501';
  end if;
  if action = 'off' then
    update public.chambers set join_code = null where id = cid;
    return null;
  end if;
  if action <> 'new' then raise exception 'Unknown action' using errcode = '22023'; end if;
  loop
    b := extensions.gen_random_bytes(6);
    code := '';
    for i in 0..5 loop
      code := code || substr(alphabet, (get_byte(b, i) % 32) + 1, 1);
    end loop;
    exit when not exists (select 1 from public.chambers where join_code = code);
  end loop;
  update public.chambers set join_code = code where id = cid;
  return code;
end $$;

create or replace function public.chamber_devices(cid uuid, action text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare c record;
begin
  select id, devices, delegate_code into c from public.chambers where id = cid;
  if c.id is null or not (private.in_chamber(cid) or (select private.is_admin())) then
    raise exception 'That committee isn''t shared with you' using errcode = '42501';
  end if;
  if action = 'get' then return jsonb_build_object('on', c.devices, 'code', c.delegate_code); end if;
  if not (private.can_chair(cid) or private.can_manage_chamber(cid)) then
    raise exception 'Only a Head Chair or Co-Chair can change this' using errcode = '42501';
  end if;
  if action = 'on' then
    update public.chambers set devices = true, delegate_code = coalesce(delegate_code, private.new_code()) where id = cid;
  elsif action = 'off' then
    update public.chambers set devices = false where id = cid;
  elsif action = 'new' then
    update public.chambers set delegate_code = private.new_code() where id = cid;
  else raise exception 'Unknown action' using errcode = '22023';
  end if;
  select devices, delegate_code into c from public.chambers where id = cid;
  return jsonb_build_object('on', c.devices, 'code', c.delegate_code);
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
  if r = 'notes' then raise exception 'A Note-Passer can''t change the committee' using errcode = '42501'; end if;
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

create or replace function public.delete_chamber(cid uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare nm text;
begin
  select name into nm from public.chambers where id = cid;
  if not private.can_manage_chamber(cid) then raise exception 'Only a Head Chair can delete this committee' using errcode = '42501'; end if;
  delete from public.chambers where id = cid;
  if not found then raise exception 'That committee is already gone' using errcode = 'P0002'; end if;
  perform private.log('deleted', 'chamber', cid::text, coalesce(nm, 'a committee'), '{}');
end $$;

-- The delegates' side: only a Head Chair or Co-Chair acts on it.
create or replace function public.room_approve_seat(cid uuid, target uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.can_chair(cid) then raise exception 'Only a chair can do that' using errcode = '42501'; end if;
  update public.chamber_seats set approved = true where chamber_id = cid and user_id = target;
end $$;

create or replace function public.room_ask_set(ask uuid, new_status text) returns void
language plpgsql security definer set search_path = '' as $$
declare a record;
begin
  select id, chamber_id, user_id, status into a from public.chamber_asks where id = ask;
  if a.id is null then return; end if;
  if new_status = 'withdrawn' and a.user_id = (select auth.uid()) then
    update public.chamber_asks set status = 'withdrawn' where id = ask and status = 'open';
  elsif new_status in ('done', 'dismissed') and private.can_chair(a.chamber_id) then
    update public.chamber_asks set status = new_status where id = ask and status = 'open';
  else raise exception 'You can''t change that request' using errcode = '42501';
  end if;
end $$;

create or replace function public.room_clear_votes(cid uuid, vote_key text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.can_chair(cid) then raise exception 'Only a chair can do that' using errcode = '42501'; end if;
  delete from public.chamber_votes where chamber_id = cid and key = vote_key;
end $$;

create or replace function public.room_file_remove(file uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare f record;
begin
  select id, chamber_id, user_id, path into f from public.chamber_files where id = file;
  if f.id is null then return null; end if;
  if f.user_id is distinct from (select auth.uid()) and not private.can_chair(f.chamber_id) then
    raise exception 'Only the chairs or whoever shared it can remove a file' using errcode = '42501';
  end if;
  delete from public.chamber_files where id = file;
  return f.path;
end $$;

create or replace function public.room_note(cid uuid, to_whom text, body text) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); seat text := private.seat_of(cid); chair boolean := private.can_chair(cid); rule text; clean text := trim(coalesce(body, ''));
begin
  if not chair and seat is null then raise exception 'You don''t have a seat in this committee' using errcode = '42501'; end if;
  if char_length(clean) < 1 or char_length(clean) > 500 then raise exception 'A note is 1 to 500 characters' using errcode = '22023'; end if;
  if (select count(*) from public.chamber_notes where chamber_id = cid and user_id = me and created_at > now() - interval '5 minutes') >= 30 then
    raise exception 'That''s a lot of notes. Wait a few minutes.' using errcode = '54000';
  end if;
  -- A chair who has also taken a seat (to see what delegates see) writes to the chairs as that state.
  if chair and not (seat is not null and to_whom = 'chair') then
    if to_whom <> 'all' and not private.is_delegate(cid, to_whom) then raise exception 'Choose who the note is for' using errcode = '22023'; end if;
    insert into public.chamber_notes (chamber_id, user_id, from_id, to_id, body) values (cid, me, 'chair', to_whom, clean);
  else
    select coalesce(room ->> 'notes', 'on') into rule from public.chambers where id = cid;
    if rule = 'off' then raise exception 'The chairs have turned notes off' using errcode = '42501'; end if;
    if to_whom <> 'chair' then
      if rule = 'chair' then raise exception 'Notes go to the chairs only in this committee' using errcode = '42501'; end if;
      if to_whom = seat or not private.is_delegate(cid, to_whom) then raise exception 'Choose who the note is for' using errcode = '22023'; end if;
    end if;
    insert into public.chamber_notes (chamber_id, user_id, from_id, to_id, body) values (cid, me, seat, to_whom, clean);
  end if;
  delete from public.chamber_notes where chamber_id = cid and created_at < now() - interval '14 days';
end $$;

create or replace function public.room_set(cid uuid, new_room jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.can_chair(cid) then raise exception 'Only a chair can do that' using errcode = '42501'; end if;
  update public.chambers set room = coalesce(new_room, '{}'::jsonb) where id = cid;
end $$;

create or replace function public.room_unseat(cid uuid, target uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.can_chair(cid) then raise exception 'Only a chair can do that' using errcode = '42501'; end if;
  delete from public.chamber_seats where chamber_id = cid and user_id = target;
end $$;

revoke execute on function public.add_chamber_member(uuid, text, text) from public, anon;
grant execute on function public.add_chamber_member(uuid, text, text) to authenticated;
revoke execute on function public.set_chamber_role(uuid, uuid, text) from public, anon;
grant execute on function public.set_chamber_role(uuid, uuid, text) to authenticated;

create or replace function public.release_marks(cid uuid) returns integer
language plpgsql security definer set search_path = '' as $$
declare c record; n integer;
begin
  if not private.can_chair(cid) then
    raise exception 'Only a chair of this committee can do that' using errcode = '42501';
  end if;
  select id, conference_id, committee, state into c from public.chambers where id = cid;
  if c.conference_id is null then
    raise exception 'Link this committee to a conference first' using errcode = 'P0001';
  end if;
  delete from public.chamber_feedback where chamber_id = cid;
  insert into public.chamber_feedback (chamber_id, conference_id, committee_name, state_id, state_name, mark, note, released_by)
  select cid, c.conference_id, left(coalesce(c.committee, ''), 120), left(d ->> 'id', 100), left(d ->> 'name', 80),
    case when x.total > 0 then round(x.total / 4.0, 1) end,
    left(coalesce(sc ->> 'note', ''), 400), (select auth.uid())
  from jsonb_array_elements(coalesce(c.state -> 'delegates', '[]'::jsonb)) d
  cross join lateral (select c.state -> 'scores' -> (d ->> 'id') as sc) s
  cross join lateral (select least(40, greatest(0,
      coalesce((sc ->> 'speaking')::numeric, 0) + coalesce((sc ->> 'diplomacy')::numeric, 0)
    + coalesce((sc ->> 'knowledge')::numeric, 0) + coalesce((sc ->> 'procedure')::numeric, 0))) as total) x
  where jsonb_typeof(sc) = 'object' and coalesce(d ->> 'id', '') <> '' and coalesce(d ->> 'name', '') <> ''
    and (x.total > 0 or btrim(coalesce(sc ->> 'note', '')) <> '');
  get diagnostics n = row_count;
  return n;
end $$;

create or replace function public.withdraw_marks(cid uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.can_chair(cid) then
    raise exception 'Only a chair of this committee can do that' using errcode = '42501';
  end if;
  delete from public.chamber_feedback where chamber_id = cid;
end $$;

create or replace function public.room_file_add(cid uuid, file_name text, file_path text, file_size integer) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); seat text := private.seat_of(cid); chair boolean := private.can_chair(cid); new_id uuid;
begin
  if not chair and seat is null then raise exception 'You don''t have a seat in this committee' using errcode = '42501'; end if;
  if file_path not like cid::text || '/' || me::text || '/%' then raise exception 'That file isn''t in this committee''s folder' using errcode = '22023'; end if;
  if (select count(*) from public.chamber_files where chamber_id = cid) >= 200 then raise exception 'This committee has 200 files. Remove one first.' using errcode = '54000'; end if;
  if not chair and (select count(*) from public.chamber_files where chamber_id = cid and user_id = me) >= 10 then raise exception 'You can share up to 10 files' using errcode = '54000'; end if;
  insert into public.chamber_files (chamber_id, user_id, from_id, name, path, size)
  values (cid, me, case when chair then 'chair' else seat end, left(trim(file_name), 120), file_path, file_size) returning id into new_id;
  return new_id;
end $$;

drop policy if exists "Chairs delete their committee's released marks" on public.chamber_feedback;
create policy "Chairs delete their committee's released marks" on public.chamber_feedback
  for delete using ((select private.can_chair(chamber_feedback.chamber_id)));
