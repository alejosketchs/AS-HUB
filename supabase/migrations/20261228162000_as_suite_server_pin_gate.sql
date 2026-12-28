begin;
create table if not exists private.as_suite_pin (
  singleton boolean primary key default true check(singleton),
  pin_hash text not null,
  failed integer not null default 0,
  locked_until timestamptz
);
alter table private.as_suite_pin enable row level security;
revoke all on private.as_suite_pin from public, anon, authenticated;
grant usage on schema private to service_role;
grant select, update on private.as_suite_pin to service_role;
grant select on private.owners to service_role;
create or replace function public.as_suite_verify_pin(p_digest text) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare s private.as_suite_pin%rowtype; owner_email text; n integer;
begin
  if p_digest is null or p_digest !~ '^[a-f0-9]{64}$' then return jsonb_build_object('status','invalid'); end if;
  select * into s from private.as_suite_pin where singleton=true for update;
  if not found then return jsonb_build_object('status','unavailable'); end if;
  if s.locked_until > now() then return jsonb_build_object('status','locked'); end if;
  if s.locked_until is not null and s.failed>=10 then s.failed:=0; end if;
  if extensions.crypt(p_digest,s.pin_hash) <> s.pin_hash then
    n:=s.failed+1;
    update private.as_suite_pin set failed=n, locked_until=case when n>=10 then now()+interval '24 hours' when n>=5 then now()+interval '15 minutes' else null end where singleton;
    return jsonb_build_object('status', case when n>=5 then 'locked' else 'invalid' end);
  end if;
  if (select count(*) from private.owners) <> 1 then return jsonb_build_object('status','unavailable'); end if;
  select email into owner_email from private.owners;
  update private.as_suite_pin set failed=0,locked_until=null where singleton;
  return jsonb_build_object('status','ok','email',owner_email);
end $$;
revoke all on function public.as_suite_verify_pin(text) from public,anon,authenticated;
grant execute on function public.as_suite_verify_pin(text) to service_role;
commit;