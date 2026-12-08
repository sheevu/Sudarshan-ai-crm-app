begin;
create table public.phone_codes (
  code_hash text primary key,
  tenant uuid not null references public.workspaces(id),
  actor uuid not null references auth.users(id),
  call_id text unique,
  expires_at timestamptz not null default now()+interval '4 minutes'
);
alter table public.phone_codes enable row level security;
revoke all on public.phone_codes from anon,authenticated;
create function public.issue_phone_code(t uuid, hashed text) returns void language plpgsql security definer set search_path='' as $$
begin
  if coalesce(public.tenant_role(t),'') not in ('Owner','Manager') then raise exception 'Manager access required'; end if;
  if hashed !~ '^[a-f0-9]{64}$' then raise exception 'Invalid code'; end if;
  perform 1 from public.workspaces where id=t for update;
  delete from public.phone_codes where expires_at<=now() or (tenant=t and actor=auth.uid());
  insert into public.phone_codes(code_hash,tenant,actor) values(hashed,t,auth.uid());
  insert into public.audit(tenant,actor,event) values(t,auth.uid(),'phone.code_issued');
end $$;
create function public.claim_phone_code(hashed text, call_sid text) returns boolean language plpgsql security definer set search_path='' as $$
begin
  update public.phone_codes p set call_id=call_sid where p.code_hash=hashed and p.call_id is null and p.expires_at>now()
    and exists(select 1 from public.memberships m where m.tenant=p.tenant and m.user_id=p.actor and m.role in ('Owner','Manager'));
  return found;
exception when unique_violation then return false;
end $$;
create function public.use_phone_code(call_sid text) returns jsonb language plpgsql security definer set search_path='' as $$
declare session_row public.phone_codes%rowtype;
declare today date := (now() at time zone 'Asia/Kolkata')::date;
declare amount numeric;
declare due_count integer;
begin
  delete from public.phone_codes p where p.call_id=call_sid and p.expires_at>now() returning p.* into session_row;
  if not found or not exists(select 1 from public.memberships m where m.tenant=session_row.tenant and m.user_id=session_row.actor and m.role in ('Owner','Manager')) then return null; end if;
  select coalesce(sum((data->>'amount')::numeric),0) into amount from public.records
    where tenant=session_row.tenant and kind='invoice' and data->>'status'='Invoice' and (data->>'date')::date=today;
  with totals as (
    select id,(data->>'amount')::numeric+
      case when data->>'reverseCharge'='true' then 0 when data->>'supply'='Intrastate' then 2*round((data->>'amount')::numeric*(data->>'gst')::numeric/200)
        else round((data->>'amount')::numeric*(data->>'gst')::numeric/100) end as billed
      from public.records where tenant=session_row.tenant and kind='invoice' and data->>'status'='Invoice' and (data->>'due')::date=today+1
  )
  select count(*) into due_count from totals i where i.billed>coalesce((select sum((p.data->>'amount')::numeric)
    from public.records p where p.tenant=session_row.tenant and p.kind='payment' and p.data->>'invoice'=i.id::text and (p.data->>'date')::date<=today),0);
  insert into public.audit(tenant,actor,event) values(session_row.tenant,session_row.actor,'phone.summary_requested');
  return jsonb_build_object('sales',amount,'due',due_count);
end $$;
revoke all on function public.issue_phone_code(uuid,text),public.claim_phone_code(text,text),public.use_phone_code(text) from public,anon,authenticated;
grant execute on function public.issue_phone_code(uuid,text) to authenticated;
grant execute on function public.claim_phone_code(text,text),public.use_phone_code(text) to service_role;
commit;
