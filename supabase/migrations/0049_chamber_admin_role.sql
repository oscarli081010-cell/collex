-- Two changes to committee roles (0048):
-- A Collex admin added to a committee, by email or with the join code, comes in as Admin: a Head Chair in all but name,
-- not one of the 10 places, and nobody else changes their role. Admins already on a committee become Admin too.
-- And the Note-Passer is a Notepasser, in one word, in every message.

update public.chamber_members m set role = 'admin'
from public.profiles p where p.id = m.user_id and p.is_admin and m.role <> 'admin';

create or replace function public.add_chamber_member(cid uuid, invitee_email text, new_role text default 'notes') returns text
language plpgsql security definer set search_path = '' as $$
declare
  c record;
  who record;
  me text;
  addr text := lower(trim(coalesce(invitee_email, '')));
  r text := coalesce(new_role, 'notes');
begin
  select id, owner_id into c from public.chambers where id = cid;
  if r not in ('head', 'cochair', 'notes') then raise exception 'Choose Head Chair, Co-Chair or Notepasser' using errcode = '22023'; end if;
  if c.id is null or not (private.can_manage_chamber(cid) or (private.chamber_rank(cid) = 'cochair' and r = 'notes')) then
    raise exception '%', case when private.chamber_rank(cid) = 'cochair' then 'A Co-Chair can add Notepassers only' else 'Only a Head Chair can add people' end using errcode = '42501';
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
  insert into public.chamber_members (chamber_id, user_id, role)
  values (cid, who.id, case when (select is_admin from public.profiles where id = who.id) then 'admin' else r end);
  select coalesce(nullif(full_name, ''), email, 'A chair') into me from public.profiles where id = (select auth.uid());
  insert into private.chamber_mail (chamber_id, user_id, inviter) values (cid, who.id, coalesce(me, 'A chair'));
  return addr;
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
end $$;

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
      raise exception 'A Co-Chair can remove Notepassers only' using errcode = '42501';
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
  insert into public.chamber_members (chamber_id, user_id, role)
  values (c.id, me, case when (select private.is_admin()) then 'admin' else 'notes' end);
  return c.id;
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
