begin;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
  values ('vyapai-receipts','vyapai-receipts',false,3500000,array['image/jpeg','image/png','image/webp']);
create policy receipt_read on storage.objects for select to authenticated using (
  bucket_id='vyapai-receipts' and (storage.foldername(name))[1] ~* '^[0-9a-f-]{36}$'
  and public.tenant_role((storage.foldername(name))[1]::uuid) in ('Owner','Manager')
);
create policy receipt_create on storage.objects for insert to authenticated with check (
  bucket_id='vyapai-receipts' and (storage.foldername(name))[1] ~* '^[0-9a-f-]{36}$'
  and public.tenant_role((storage.foldername(name))[1]::uuid) in ('Owner','Manager')
);
create table public.ai_rate_limits (
  tenant uuid not null references public.workspaces(id),
  actor uuid not null references auth.users(id),
  feature text not null check(feature in ('scan','munim')),
  minute timestamptz not null,
  calls integer not null,
  primary key(tenant,actor,feature)
);
alter table public.ai_rate_limits enable row level security;
revoke all on public.ai_rate_limits from anon,authenticated;
create function public.meter_ai(t uuid, feature_name text) returns boolean
language plpgsql security definer set search_path='' as $$
declare total integer;
declare current_minute timestamptz:=date_trunc('minute',now());
begin
  if coalesce(public.tenant_role(t),'') not in ('Owner','Manager') then return false; end if;
  insert into public.ai_rate_limits values(t,auth.uid(),feature_name,current_minute,1)
    on conflict(tenant,actor,feature) do update set
      calls=case when ai_rate_limits.minute=current_minute then ai_rate_limits.calls+1 else 1 end,
      minute=current_minute
    returning calls into total;
  return total<=case when feature_name='scan' then 4 else 10 end;
end $$;
revoke all on function public.meter_ai(uuid,text) from public,anon;
grant execute on function public.meter_ai(uuid,text) to authenticated;
commit;
