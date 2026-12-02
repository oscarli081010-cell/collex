-- A listing can have two owners. The first is conferences.submitted_by, as before; the second is a member of the team
-- with the role 'owner', made when an admin approves a claim on a listing that already has an owner. A co-owner can do
-- everything the first owner can (edit, run applications, manage the team), except remove or demote the other owner.

alter table public.organisers drop constraint organisers_role_check;
alter table public.organisers add constraint organisers_role_check check (role in ('editor', 'viewer', 'owner'));

-- True when the caller owns the listing, as its first owner or its co-owner.
create function private.is_owner(conf uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.conferences c where c.id = conf and c.submitted_by = (select auth.uid()))
      or exists (select 1 from public.organisers o
                 where o.conference_id = conf and o.user_id = (select auth.uid()) and o.accepted_at is not null and o.role = 'owner')
$$;
revoke execute on function private.is_owner(uuid) from public, anon;
grant execute on function private.is_owner(uuid) to authenticated;

create or replace function private.can_edit(conf uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.conferences c where c.id = conf and c.submitted_by = (select auth.uid()))
      or exists (select 1 from public.organisers o
                 where o.conference_id = conf and o.user_id = (select auth.uid()) and o.accepted_at is not null and o.role in ('editor', 'owner'))
$$;

-- The team: the co-owner shows as an owner, with the role 'owner' (the first owner keeps 'editor', as before).
create or replace function public.organisers_of(conf uuid)
returns table(user_id uuid, name text, email text, is_owner boolean, accepted boolean, role text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.full_name, p.email, true, true, 'editor'::text
  from public.conferences c join public.profiles p on p.id = c.submitted_by
  where c.id = conf and (private.can_view(conf) or private.is_admin())
  union all
  select p.id, case when o.accepted_at is not null then p.full_name else '' end, p.email, o.role = 'owner', o.accepted_at is not null, o.role
  from public.organisers o join public.profiles p on p.id = o.user_id
  where o.conference_id = conf and (private.can_view(conf) or private.is_admin())
$$;

create or replace function public.invite_organiser(conf uuid, invitee_email text, as_role text default 'editor') returns text
language plpgsql security definer set search_path = '' as $$
declare
  c record;
  who record;
  addr text := lower(trim(coalesce(invitee_email, '')));
begin
  if as_role not in ('editor', 'viewer') then raise exception 'Pick can edit or view only' using errcode = '22023'; end if;
  select id, name, submitted_by, status into c from public.conferences where id = conf;
  if c.id is null or not private.is_owner(conf) then
    raise exception 'Only the listing''s owners can invite organisers' using errcode = '42501';
  end if;
  if c.status <> 'published' then
    raise exception 'You can invite organisers once the listing has been approved' using errcode = '42501';
  end if;
  if length(addr) > 254 or addr !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'That email doesn''t look right' using errcode = '22023';
  end if;
  if (select count(*) from public.organisers where conference_id = conf) >= 10 then
    raise exception 'A listing can have up to 10 co-organisers' using errcode = '54000';
  end if;
  perform private.note_invite(addr, 'organiser');
  select id, email into who from public.profiles where lower(email) = addr;
  if who.id is null then return addr; end if; -- no account: nothing happens, and the answer is the same
  if who.id = c.submitted_by then raise exception 'They already run this listing' using errcode = '23505'; end if;
  if exists (select 1 from public.organisers where conference_id = conf and user_id = who.id) then return addr; end if;
  insert into public.organisers (conference_id, user_id, invited_by, role) values (conf, who.id, (select auth.uid()), as_role);
  perform private.log('invited organiser', 'conference', conf::text, c.name, jsonb_build_object('invitee', addr, 'role', as_role));
  return addr;
end $$;

-- Anyone can leave; an owner can remove anyone but the other owner; only the first owner or an admin removes a co-owner.
create or replace function public.remove_organiser(conf uuid, target uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  cname text;
  owner uuid;
  who text;
  co boolean;
begin
  select name, submitted_by into cname, owner from public.conferences where id = conf;
  select role = 'owner' into co from public.organisers where conference_id = conf and user_id = target;
  if target is distinct from (select auth.uid()) and not private.is_admin()
     and not (case when co then owner = (select auth.uid()) else private.is_owner(conf) end) then
    raise exception 'Only the listing''s owners can remove organisers' using errcode = '42501';
  end if;
  select email into who from public.profiles where id = target;
  delete from public.organisers where conference_id = conf and user_id = target;
  if not found then raise exception 'They aren''t on this listing' using errcode = 'P0002'; end if;
  perform private.log(case when target = (select auth.uid()) then 'left organisers' else 'removed organiser' end,
                      'conference', conf::text, cname, jsonb_build_object('organiser', who));
end $$;

create or replace function public.set_organiser_role(conf uuid, target uuid, new_role text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  cname text;
  owner uuid;
  who text;
  co boolean;
begin
  if new_role not in ('editor', 'viewer') then raise exception 'Pick can edit or view only' using errcode = '22023'; end if;
  select name, submitted_by into cname, owner from public.conferences where id = conf;
  select role = 'owner' into co from public.organisers where conference_id = conf and user_id = target;
  if not private.is_admin() and not (case when co then owner = (select auth.uid()) else private.is_owner(conf) end) then
    raise exception 'Only the listing''s owners can change what organisers can do' using errcode = '42501';
  end if;
  select email into who from public.profiles where id = target;
  update public.organisers set role = new_role where conference_id = conf and user_id = target and role is distinct from new_role;
  if not found then return; end if;
  perform private.log('changed organiser role', 'conference', conf::text, cname, jsonb_build_object('organiser', who, 'role', new_role));
end $$;

-- Approving a claim on a listing that already has an owner makes the claimant its co-owner. A listing has two owners at most.
create or replace function public.decide_claim(claim uuid, approve boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare k record; c record;
begin
  if not (select private.is_admin()) then raise exception 'Admins only' using errcode = '42501'; end if;
  select id, conference_id, user_id, status into k from public.listing_claims where id = claim;
  if k.id is null or k.status <> 'pending' then return; end if;
  select id, name, slug, submitted_by into c from public.conferences where id = k.conference_id;
  if approve then
    if c.submitted_by is null then
      update public.conferences set submitted_by = k.user_id where id = c.id;
      delete from public.organisers where conference_id = c.id and user_id = k.user_id;
    elsif c.submitted_by <> k.user_id then
      if exists (select 1 from public.organisers where conference_id = c.id and role = 'owner' and user_id <> k.user_id) then
        raise exception 'This listing already has two owners' using errcode = '23505';
      end if;
      insert into public.organisers (conference_id, user_id, invited_by, role, accepted_at)
      values (c.id, k.user_id, (select auth.uid()), 'owner', now())
      on conflict (conference_id, user_id) do update set role = 'owner', accepted_at = coalesce(public.organisers.accepted_at, now());
    end if;
  end if;
  update public.listing_claims set status = case when approve then 'approved' else 'declined' end, decided_at = now() where id = claim;
  perform private.send_mail(k.user_id, private.subject(c.name, 'your claim'), c.name,
    case when approve then 'Your claim was approved. The listing is now yours to edit and run from Your listings.'
         else 'We couldn''t confirm your claim to this listing. If you think that''s wrong, email hello@collex.au.' end,
    case when approve then 'https://collex.au/listings' else 'https://collex.au/conferences/' || c.slug end,
    case when approve then 'Your listings' else 'Open the conference' end, 'You asked to claim ' || c.name || ' on Collex.');
  perform private.log(case when approve then 'claim approved' else 'claim declined' end, 'conference', c.id::text, c.name,
    case when approve and c.submitted_by is not null and c.submitted_by <> k.user_id then '{"as":"co-owner"}'::jsonb else '{}'::jsonb end);
end $$;
revoke execute on function public.decide_claim(uuid, boolean) from public, anon;
grant execute on function public.decide_claim(uuid, boolean) to authenticated;

-- The co-owner hears about withdrawals too.
create or replace function public.withdraw_application(app uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare a record; c record; what text; u uuid; tell boolean;
begin
  select id, conference_id, name, kind, role_title, status, withdrawn_mail_at into a
  from public.applications where id = app and user_id = (select auth.uid());
  if a.id is null then raise exception 'You can''t withdraw this application' using errcode = '42501'; end if;
  if a.status = 'withdrawn' then return; end if;
  -- One email to the organisers per application a day, however often someone withdraws and applies again.
  tell := a.withdrawn_mail_at is null or a.withdrawn_mail_at < now() - interval '1 day';
  update public.applications set status = 'withdrawn', committee = '', country = '', allocation_sent_at = null, confirmed_at = null,
    status_changed_at = now(), updated_at = now(), withdrawn_mail_at = case when tell then now() else withdrawn_mail_at end
  where id = app;
  if not tell then return; end if;
  select name, submitted_by into c from public.conferences where id = a.conference_id;
  what := case a.kind when 'delegate' then 'delegate application' when 'chair' then 'chair application' else 'application for ' || a.role_title end;
  for u in select c.submitted_by where c.submitted_by is not null
           union select o.user_id from public.organisers o
                 where o.conference_id = a.conference_id and o.accepted_at is not null and o.role in ('editor', 'owner') loop
    perform private.send_mail(u, private.subject(c.name, a.name || ' withdrew'), c.name,
      a.name || ' withdrew their ' || what || ' from ' || c.name || '.',
      'https://collex.au/listings', 'Your listings', 'You run ' || c.name || ' on Collex.');
  end loop;
end $$;
