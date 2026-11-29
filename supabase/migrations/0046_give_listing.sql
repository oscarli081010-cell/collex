-- An admin can give a listing to someone: the person with that email becomes the listing's owner (the one who listed
-- it), as if their claim had been approved. They need a Collex account first. Any claims waiting on the listing are
-- closed, the change goes in the activity log, and the new owner gets an email saying it's theirs.
create or replace function public.give_listing(conf uuid, owner_email text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  c record;
  who record;
  addr text := lower(trim(coalesce(owner_email, '')));
begin
  if not (select private.is_admin()) then raise exception 'Admins only' using errcode = '42501'; end if;
  select id, name, slug, submitted_by into c from public.conferences where id = conf;
  if c.id is null then raise exception 'That listing is gone' using errcode = 'P0002'; end if;
  select id, full_name into who from public.profiles where lower(email) = addr;
  if who.id is null then raise exception 'No Collex account uses that email. Ask them to sign up first.' using errcode = 'P0002'; end if;
  if c.submitted_by = who.id then raise exception 'They already own this listing' using errcode = '23505'; end if;
  update public.conferences set submitted_by = who.id where id = c.id;
  -- The owner isn't also a co-organiser.
  delete from public.organisers where conference_id = c.id and user_id = who.id;
  update public.listing_claims set status = case when user_id = who.id then 'approved' else 'declined' end, decided_at = now()
    where conference_id = c.id and status = 'pending';
  perform private.log('gave listing', 'conference', c.id::text, c.name,
    jsonb_build_object('to', addr, 'from', c.submitted_by));
  perform private.send_mail(who.id, private.subject(c.name, 'your listing'), c.name,
    'You now run this listing on Collex. Edit it, add co-organisers and open registration from Your listings.',
    'https://collex.au/listings', 'Your listings', 'A Collex admin gave you ' || c.name || '.');
  return coalesce(nullif(who.full_name, ''), addr);
end $$;
revoke execute on function public.give_listing(uuid, text) from public, anon;
grant execute on function public.give_listing(uuid, text) to authenticated;
