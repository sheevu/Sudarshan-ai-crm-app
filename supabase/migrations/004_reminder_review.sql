begin;
create function public.approve_reminder(t uuid, rule_id uuid, invoice_id uuid) returns void
language plpgsql security definer set search_path='' as $$
declare rule jsonb;
declare invoice jsonb;
declare open_balance numeric;
declare base numeric;
declare rate numeric;
begin
  if public.tenant_role(t) is distinct from 'Owner' then raise exception 'An owner must approve the reminder'; end if;
  perform 1 from public.workspaces where id=t for update;
  select data into rule from public.records where tenant=t and id=rule_id and kind='rule';
  select data into invoice from public.records where tenant=t and id=invoice_id and kind='invoice';
  if rule is null or rule->>'enabled' is distinct from 'true' or invoice is null or invoice->>'status' is distinct from 'Invoice'
    or (invoice->>'due')::date >= (now() at time zone 'Asia/Kolkata')::date then raise exception 'This reminder is no longer due'; end if;
  base := (invoice->>'amount')::numeric;
  rate := (invoice->>'gst')::numeric;
  open_balance := base + case when invoice->>'reverseCharge'='true' then 0 when invoice->>'supply'='Intrastate' then 2*round(base*rate/200) else round(base*rate/100) end
    - coalesce((select sum((data->>'amount')::numeric) from public.records where tenant=t and kind='payment' and data->>'invoice'=invoice_id::text),0);
  if open_balance <= 0 or open_balance < (rule->>'minimum')::numeric then raise exception 'This reminder is no longer due'; end if;
  insert into public.audit(tenant,actor,event,record_id) values(t,auth.uid(),'reminder.approved.'||lower(rule->>'channel'),invoice_id);
end $$;
revoke all on function public.approve_reminder(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.approve_reminder(uuid,uuid,uuid) to authenticated;
commit;
