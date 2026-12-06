-- A Collex admin doesn't take one of a committee's 10 places, so a full committee still takes them, by email or by join code.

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
  perform private.note_invite(addr, 'chamber');
  select id, email, full_name, is_admin into who from public.profiles where lower(email) = addr;
  -- A full committee answers the same whether or not the email has an account. A Collex admin doesn't take one of the
  -- 10 places, so a full committee still takes them.
  if not coalesce(who.is_admin, false) and private.chamber_seats(cid) >= 10 then
    raise exception 'A committee can have up to 10 other people' using errcode = '54000';
  end if;
  if who.id is null then return addr; end if; -- no account: nothing happens, and the answer is the same
  if who.id = c.owner_id or exists (select 1 from public.chamber_members where chamber_id = cid and user_id = who.id) then
    return addr; -- already on it (they're on the team list already)
  end if;
  insert into public.chamber_members (chamber_id, user_id, role)
  values (cid, who.id, case when who.is_admin then 'admin' else r end);
  select coalesce(nullif(full_name, ''), email, 'A chair') into me from public.profiles where id = (select auth.uid());
  insert into private.chamber_mail (chamber_id, user_id, inviter) values (cid, who.id, coalesce(me, 'A chair'));
  return addr;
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
  if not (select private.is_admin()) and private.chamber_seats(c.id) >= 10 then
    raise exception 'That committee is full: it can have up to 10 other people' using errcode = '54000';
  end if;
  insert into public.chamber_members (chamber_id, user_id, role)
  values (c.id, me, case when (select private.is_admin()) then 'admin' else 'notes' end);
  return c.id;
end $$;
