begin;
create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check(length(name) between 1 and 100),
  slug text unique not null,
  address text not null default '',
  upi text not null default '',
  whatsapp text not null default '',
  gstin text not null default '',
  catalogue boolean not null default false
);
create table public.memberships (
  tenant uuid not null references public.workspaces(id),
  user_id uuid not null references auth.users(id),
  role text not null check(role in ('Owner','Manager','Staff')),
  primary key(tenant,user_id)
);
create table public.records (
  tenant uuid not null references public.workspaces(id),
  id uuid not null,
  kind text not null check(kind in ('contact','invoice','payment','expense','item','lead','task','rule','purchase','credit')),
  serial text,
  data jsonb not null check(jsonb_typeof(data)='object'),
  created_at timestamptz not null default now(),
  primary key(tenant,id)
);
create unique index unique_invoice_serial on public.records(tenant,serial) where serial is not null;
create table public.invoice_sequences (tenant uuid not null references public.workspaces(id), fiscal integer not null, next_number integer not null, primary key(tenant,fiscal));
alter table public.invoice_sequences enable row level security;
revoke all on public.invoice_sequences from anon,authenticated;
create index records_by_kind on public.records(tenant,kind,id);
create index payments_by_invoice on public.records(tenant,(data->>'invoice')) where kind='payment';
create index stock_movements on public.records(tenant,(data->>'item')) where kind in ('invoice','purchase');
create unique index unique_receipt on public.records(tenant,(data->>'fingerprint')) where kind='expense' and data ? 'fingerprint';
create unique index unique_stock_barcode on public.records(tenant,(data->>'barcode')) where kind='item' and length(data->>'barcode')>0;
create unique index unique_bank_reference on public.records(tenant,lower(data->>'reference')) where kind='payment' and length(data->>'reference')>0;
create table public.audit (
  id bigint generated always as identity primary key,
  tenant uuid not null references public.workspaces(id),
  actor uuid not null references auth.users(id),
  event text not null,
  record_id uuid,
  at timestamptz not null default now()
);
create index audit_by_tenant on public.audit(tenant,id desc);
alter table public.workspaces enable row level security;
alter table public.memberships enable row level security;
alter table public.records enable row level security;
alter table public.audit enable row level security;

create function public.tenant_role(t uuid) returns text language sql stable security definer set search_path='' as $$
  select role from public.memberships where tenant=t and user_id=auth.uid()
$$;
create policy own_membership on public.memberships for select to authenticated using(user_id=auth.uid());
create policy workspace_read on public.workspaces for select to authenticated using(public.tenant_role(id) is not null);
create policy records_read on public.records for select to authenticated using(
  public.tenant_role(tenant) in ('Owner','Manager') or (public.tenant_role(tenant)='Staff' and kind in ('contact','lead','task','item'))
);
create policy audit_read on public.audit for select to authenticated using(public.tenant_role(tenant)='Owner');
revoke all on public.workspaces,public.memberships,public.records,public.audit from anon,authenticated;
grant select on public.workspaces,public.memberships,public.records,public.audit to authenticated;

create function public.create_workspace(label text) returns uuid language plpgsql security definer set search_path='' as $$
declare t uuid := gen_random_uuid();
begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;
  insert into public.workspaces(id,name,slug) values(t,trim(label),replace(t::text,'-',''));
  insert into public.memberships values(t,auth.uid(),'Owner');
  insert into public.audit(tenant,actor,event) values(t,auth.uid(),'workspace.create');
  return t;
end $$;

create function public.update_workspace(t uuid, name_value text, upi_value text, phone_value text, gst_value text, address_value text, publish boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
  if public.tenant_role(t) is distinct from 'Owner' then raise exception 'Owner access required'; end if;
  if upi_value !~ '^[[:alnum:]._-]+@[[:alnum:]._-]+$|^$' or phone_value !~ '^[1-9][0-9]{7,14}$|^$' or gst_value !~ '^[0-9]{2}[A-Z0-9]{13}$|^$' then raise exception 'Invalid UPI, phone or GSTIN'; end if;
  if publish and phone_value='' then raise exception 'WhatsApp number is required to publish'; end if;
  update public.workspaces set name=trim(name_value),upi=upi_value,whatsapp=phone_value,gstin=gst_value,address=left(trim(address_value),240),catalogue=publish where id=t;
  insert into public.audit(tenant,actor,event) values(t,auth.uid(),'workspace.update');
end $$;

create function public.add_staff(t uuid, member_email text, member_role text) returns void language plpgsql security definer set search_path='' as $$
declare member uuid;
begin
  if public.tenant_role(t) is distinct from 'Owner' then raise exception 'Owner access required'; end if;
  if member_role not in ('Staff','Manager') then raise exception 'Invalid role'; end if;
  select id into member from auth.users where lower(email)=lower(trim(member_email)) and email_confirmed_at is not null;
  if member is null then raise exception 'Member must first verify their own account'; end if;
  insert into public.memberships(tenant,user_id,role) values(t,member,member_role)
  on conflict(tenant,user_id) do update set role=excluded.role where memberships.role<>'Owner';
  insert into public.audit(tenant,actor,event) values(t,auth.uid(),'membership.'||lower(member_role));
end $$;

create function public.write_records(t uuid, changes jsonb) returns void language plpgsql security definer set search_path='' as $$
declare
  r text := public.tenant_role(t);
  change jsonb;
  d jsonb;
  ref jsonb;
  existing public.records%rowtype;
  item_id uuid;
  k text;
  op boolean;
  running numeric;
  total numeric;
  base numeric;
  tax numeric;
  field text;
  permitted text[];
  doc_serial text;
  fiscal_year integer;
  sequence_number integer;
begin
  if r is null then raise exception 'Workspace unavailable'; end if;
  if jsonb_typeof(changes) is distinct from 'array' or jsonb_array_length(changes) not between 1 and 25 then raise exception 'Invalid batch'; end if;
  perform 1 from public.workspaces where id=t for update;
  for change in select value from jsonb_array_elements(changes) loop
    doc_serial := null;
    item_id := (change->>'id')::uuid;
    k := change->>'kind';
    d := change->'data';
    op := coalesce((change->>'update')::boolean,false);
    if jsonb_typeof(d) is distinct from 'object' or length(d::text)>4000 or coalesce(length(trim(d->>'name')),0) not between 1 and 180 then raise exception 'Invalid record'; end if;
    if r='Staff' and k not in ('contact','lead','task') then raise exception 'Manager access required'; end if;
    select * into existing from public.records where tenant=t and id=item_id;
    if found then
      if existing.kind<>k then raise exception 'Record kind mismatch'; end if;
      if existing.data=d then continue; end if;
      if not op or k in ('payment','expense','purchase','credit') or (k='invoice' and existing.data->>'status'='Invoice') then raise exception 'Record is already posted or the request ID was reused'; end if;
    elsif op then raise exception 'Record unavailable';
    end if;
    permitted := case k
      when 'contact' then array['name','type','phone','email','gstin','segment']
      when 'invoice' then array['name','contact','date','due','amount','status','gst','supply','hsn','cost','item','count','place','buyerAddress','unit','reverseCharge']
      when 'payment' then array['name','invoice','amount','date','method','reference']
      when 'expense' then array['name','amount','date','category','fingerprint']
      when 'purchase' then array['name','contact','item','count','amount','date']
      when 'credit' then array['name','contact','amount','date','due','direction']
      when 'item' then array['name','amount','cost','count','reorder','barcode','image','published']
      when 'lead' then array['name','contact','amount','stage','score','owner']
      when 'task' then array['name','contact','date','done','priority']
      when 'rule' then array['name','trigger','minimum','channel','enabled']
    end;
    if permitted is null or exists(select 1 from jsonb_object_keys(d) as f(key) where not (f.key=any(permitted))) then raise exception 'Unknown record field'; end if;
    if not (d ?& (select array_agg(v) from unnest(permitted) v where v not in ('fingerprint','item','count','place','buyerAddress','unit','reverseCharge') or (k='purchase' and v in ('item','count')) or (k='item' and v='count'))) then raise exception 'Missing record fields'; end if;
    if k in ('invoice','payment','expense','purchase','credit','item','lead') then
      if jsonb_typeof(d->'amount') is distinct from 'number' or (d->>'amount') !~ '^[0-9]+$' or (d->>'amount')::numeric not between 1 and 100000000000 then raise exception 'Invalid amount'; end if;
    end if;
    foreach field in array array['date','due'] loop
      if d ? field and ((d->>field) is null or (d->>field) !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' or (d->>field)::date is null) then raise exception 'Invalid date'; end if;
    end loop;
    if k in ('invoice','credit') and (d->>'date')::date>(d->>'due')::date then raise exception 'Due date precedes issue date'; end if;
    if nullif(d->>'contact','') is not null then
      select data into ref from public.records where tenant=t and id=(d->>'contact')::uuid and kind='contact';
      if ref is null or (k in ('invoice','credit','lead') and ref->>'type'<>'Customer') or (k='purchase' and ref->>'type'<>'Vendor') then raise exception 'Invalid contact'; end if;
    elsif k in ('invoice','purchase','credit') then raise exception 'Contact required';
    end if;
    if k='contact' then
      if d->>'type' not in ('Customer','Vendor') or d->>'type' is null then raise exception 'Invalid contact type'; end if;
      if existing.id is not null and existing.data->>'type'<>d->>'type' then raise exception 'Contact type is fixed'; end if;
    elsif k='invoice' then
      if coalesce(d->>'status','') not in ('Invoice','Quotation') or coalesce(d->>'supply','') not in ('Intrastate','Interstate') or coalesce(d->>'gst','') !~ '^[0-9]{1,2}$' or (d->>'gst')::int>40 then raise exception 'Invalid invoice tax or status'; end if;
      if nullif(d->>'item','') is not null then
        if coalesce(d->>'count','') !~ '^[0-9]{1,7}$' or (d->>'count')::int not between 1 and 1000000 then raise exception 'Invalid invoice quantity'; end if;
        select data into ref from public.records where tenant=t and id=(d->>'item')::uuid and kind='item';
        if ref is null then raise exception 'Product unavailable'; end if;
        select coalesce(sum((data->>'count')::numeric * case when kind='purchase' then 1 else -1 end),0) into running
          from public.records where tenant=t and data->>'item'=d->>'item' and (kind='purchase' or (kind='invoice' and data->>'status'='Invoice'));
        if d->>'status'='Invoice' and (ref->>'count')::numeric+running<(d->>'count')::numeric then raise exception 'Not enough product stock'; end if;
      end if;
      if d->>'status'='Invoice' then
        fiscal_year := extract(year from (d->>'date')::date)::int - case when extract(month from (d->>'date')::date)<4 then 1 else 0 end;
        insert into public.invoice_sequences as seq(tenant,fiscal,next_number) values(t,fiscal_year,1)
          on conflict(tenant,fiscal) do update set next_number=seq.next_number+1 returning next_number into sequence_number;
        if sequence_number>99999999 then raise exception 'Invoice sequence exhausted'; end if;
        doc_serial := 'V'||fiscal_year::text||'-'||lpad(sequence_number::text,8,'0');
      end if;
    elsif k='payment' then
      select data into ref from public.records where tenant=t and id=(d->>'invoice')::uuid and kind='invoice' and data->>'status'='Invoice';
      if ref is null or (d->>'date')::date < (ref->>'date')::date then raise exception 'Invalid invoice or payment date'; end if;
      base := (ref->>'amount')::numeric;
      tax := (ref->>'gst')::numeric;
      total := base + case when ref->>'reverseCharge'='true' then 0 when ref->>'supply'='Intrastate' then 2*round(base*tax/200) else round(base*tax/100) end;
      select coalesce(sum((data->>'amount')::numeric),0) into running from public.records where tenant=t and kind='payment' and data->>'invoice'=d->>'invoice';
      if running+(d->>'amount')::numeric>total then raise exception 'Payment exceeds outstanding balance'; end if;
    elsif k='purchase' then
      if coalesce(d->>'count','') !~ '^[0-9]{1,7}$' or (d->>'count')::int not between 1 and 1000000 or not exists(select 1 from public.records where tenant=t and id=(d->>'item')::uuid and kind='item') then raise exception 'Invalid purchase quantity or product'; end if;
    elsif k='item' then
      if coalesce(d->>'count','') !~ '^[0-9]{1,7}$' or coalesce(d->>'reorder','') !~ '^[0-9]{1,7}$' or jsonb_typeof(d->'published') is distinct from 'boolean' then raise exception 'Invalid inventory fields'; end if;
      if coalesce(d->>'image','')<>'' and d->>'image' !~ '^https://' then raise exception 'Image must use HTTPS'; end if;
    elsif k='credit' then
      if coalesce(d->>'direction','') not in ('Given','Received') then raise exception 'Invalid credit direction'; end if;
    end if;
    insert into public.records(tenant,id,kind,data,serial) values(t,item_id,k,d,doc_serial)
    on conflict(tenant,id) do update set data=excluded.data,serial=excluded.serial;
    insert into public.audit(tenant,actor,event,record_id) values(t,auth.uid(),k||case when op then '.update' else '.create' end,item_id);
  end loop;
end $$;

create function public.read_catalogue(handle text) returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object('name',w.name,'whatsapp',w.whatsapp,'products',coalesce((
    select jsonb_agg(jsonb_build_object('id',p.id,'name',p.data->>'name','amount',p.data->'amount','image',p.data->>'image') order by p.created_at)
    from public.records p where p.tenant=w.id and p.kind='item' and p.data->'published'='true'::jsonb
  ),'[]'::jsonb)) from public.workspaces w where w.slug=handle and w.catalogue
$$;

revoke all on function public.tenant_role(uuid),public.create_workspace(text),public.update_workspace(uuid,text,text,text,text,text,boolean),public.add_staff(uuid,text,text),public.write_records(uuid,jsonb),public.read_catalogue(text) from public,anon,authenticated;
grant execute on function public.tenant_role(uuid),public.create_workspace(text),public.update_workspace(uuid,text,text,text,text,text,boolean),public.add_staff(uuid,text,text),public.write_records(uuid,jsonb) to authenticated;
grant execute on function public.read_catalogue(text) to anon,authenticated;
commit;
