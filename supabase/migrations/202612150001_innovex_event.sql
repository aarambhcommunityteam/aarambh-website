-- AARAMBH INNOVEX additions. Apply only after reviewing
-- ../innovex-schema-audit.sql against the connected AARAMBH project.
-- This migration is additive: it never alters or removes existing objects.
begin;

do $$
begin
  if to_regclass('public.innovex_stalls') is not null
    or to_regclass('public.innovex_exhibitor_applications') is not null
    or to_regclass('public.innovex_visitor_registrations') is not null
    or to_regclass('public.innovex_sponsor_enquiries') is not null
    or to_regclass('public.innovex_payments') is not null
    or to_regclass('public.innovex_visitor_passes') is not null
    or to_regclass('public.innovex_email_deliveries') is not null then
    raise exception 'An Innovex table name already exists. Review the schema audit and reconcile before applying this migration.';
  end if;
  if to_regprocedure('public.submit_innovex_exhibitor(jsonb,text,uuid,text)') is not null
    or to_regprocedure('public.submit_innovex_visitor(jsonb,uuid,text)') is not null
    or to_regprocedure('public.submit_innovex_sponsor(jsonb,uuid,text)') is not null
    or to_regprocedure('public.admin_transition_innovex_application(uuid,text,uuid,text,text,integer)') is not null
    or to_regprocedure('public.admin_record_innovex_payment(uuid,integer,text,text,text,boolean,uuid)') is not null
    or to_regprocedure('public.admin_issue_innovex_visitor_pass(uuid,uuid)') is not null
    or to_regprocedure('public.admin_update_innovex_sponsor(uuid,text,text,text,text,uuid)') is not null
    or to_regprocedure('public.claim_innovex_email_delivery(text,uuid,text)') is not null
    or to_regprocedure('public.finish_innovex_email_delivery(text,uuid,text,text,text,text,text)') is not null then
    raise exception 'An Innovex function name already exists. Review the schema audit before applying this migration.';
  end if;
end $$;

create table public.innovex_stalls (
  id uuid primary key default gen_random_uuid(),
  stall_number text not null unique check (stall_number ~ '^(S(0[1-9]|[12][0-9]|30)|F(0[1-9]|10))$'),
  category text not null check (category in ('startup','food')),
  price_inr integer not null check (price_inr >= 0),
  availability_status text not null default 'available' check (availability_status in ('available','pending','booked')),
  temporary_hold_expires_at timestamptz,
  assigned_application_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((category = 'startup' and stall_number like 'S%') or (category = 'food' and stall_number like 'F%')),
  check ((availability_status = 'pending' and temporary_hold_expires_at is not null) or (availability_status <> 'pending' and temporary_hold_expires_at is null))
);

create table public.innovex_exhibitor_applications (
  id uuid primary key default gen_random_uuid(),
  reference_id text not null unique,
  category text not null check (category in ('startup','food')),
  business_name text not null,
  applicant_name text not null,
  applicant_email text not null,
  applicant_phone text not null,
  application_details jsonb not null default '{}'::jsonb,
  selected_stall_id uuid not null references public.innovex_stalls(id),
  status text not null default 'submitted' check (status in ('submitted','under_review','approved','rejected','confirmed')),
  payment_status text not null default 'unpaid' check (payment_status in ('unpaid','pending_verification','verified','rejected','refunded')),
  quotation_reference text,
  quotation_amount_inr integer check (quotation_amount_inr is null or quotation_amount_inr >= 0),
  quotation_issued_at timestamptz,
  quotation_issued_by uuid references auth.users(id) on delete set null,
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  approved_by uuid references auth.users(id) on delete set null,
  approved_at timestamptz,
  confirmed_by uuid references auth.users(id) on delete set null,
  confirmed_at timestamptz,
  follow_up_status text not null default 'not_started' check (follow_up_status in ('not_started','pending','contacted','completed')),
  follow_up_notes text,
  follow_up_by uuid references auth.users(id) on delete set null,
  follow_up_at timestamptz,
  admin_notes text,
  submission_key uuid not null unique,
  email_status text not null default 'pending' check (email_status in ('pending','sent','failed')),
  email_sent_at timestamptz,
  submission_hash text not null check (submission_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.innovex_stalls
  add constraint innovex_stalls_assigned_application_fk
  foreign key (assigned_application_id) references public.innovex_exhibitor_applications(id);

create table public.innovex_visitor_registrations (
  id uuid primary key default gen_random_uuid(),
  reference_id text not null unique,
  name text not null,
  email text not null,
  phone text not null,
  organisation text,
  visitor_category text not null check (visitor_category in ('Student','Founder','Professional','Investor','Other')),
  registration_status text not null default 'registered' check (registration_status in ('registered','cancelled')),
  pass_status text not null default 'not_issued' check (pass_status in ('not_issued','issued','revoked')),
  submission_key uuid not null unique,
  submission_hash text not null check (submission_hash ~ '^[0-9a-f]{64}$'),
  email_status text not null default 'pending' check (email_status in ('pending','sent','failed')),
  email_sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.innovex_sponsor_enquiries (
  id uuid primary key default gen_random_uuid(),
  reference_id text not null unique,
  organisation text not null,
  contact_name text not null,
  email text not null,
  phone text not null,
  sponsorship_interest text not null,
  proposed_contribution text,
  enquiry_status text not null default 'new' check (enquiry_status in ('new','under_review','in_discussion','closed')),
  admin_notes text,
  follow_up_status text not null default 'not_started' check (follow_up_status in ('not_started','pending','contacted','completed')),
  follow_up_notes text,
  follow_up_by uuid references auth.users(id) on delete set null,
  follow_up_at timestamptz,
  updated_by uuid references auth.users(id) on delete set null,
  submission_key uuid not null unique,
  submission_hash text not null check (submission_hash ~ '^[0-9a-f]{64}$'),
  email_status text not null default 'pending' check (email_status in ('pending','sent','failed')),
  email_sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.innovex_payments (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.innovex_exhibitor_applications(id),
  amount_inr integer not null check (amount_inr > 0),
  payment_status text not null default 'pending_verification' check (payment_status in ('pending_verification','verified','rejected','refunded')),
  payment_method text,
  transaction_reference text,
  verification_details text,
  verified_by uuid references auth.users(id) on delete set null,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.innovex_visitor_passes (
  id uuid primary key default gen_random_uuid(),
  visitor_registration_id uuid not null unique references public.innovex_visitor_registrations(id),
  pass_id text not null unique,
  qr_code_identifier text not null unique,
  pass_status text not null default 'issued' check (pass_status in ('issued','revoked')),
  issued_at timestamptz not null default now(),
  issued_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

-- Private email outbox: one durable delivery record per submission and recipient.
-- A separate attempt key lets explicit provider rejections be retried safely;
-- uncertain attempts retain their key for Resend's 24-hour idempotency window.
create table public.innovex_email_deliveries (
  id uuid primary key default gen_random_uuid(),
  submission_kind text not null check (submission_kind in ('startup','food','visitor','sponsor')),
  submission_key uuid not null,
  message_type text not null check (message_type in ('organizer','applicant')),
  status text not null default 'pending' check (status in ('pending','sending','sent','failed','unknown')),
  attempt_count integer not null default 0 check (attempt_count >= 0),
  idempotency_key text,
  idempotency_key_created_at timestamptz,
  attempt_started_at timestamptz,
  request_payload text,
  provider_email_id text,
  last_error text,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (submission_kind, submission_key, message_type),
  check (request_payload is null or octet_length(request_payload)<=32768),
  check ((status in ('sending','unknown') and idempotency_key is not null and idempotency_key_created_at is not null and attempt_started_at is not null)
    or status not in ('sending','unknown'))
);

create index innovex_stalls_status_idx on public.innovex_stalls(category, availability_status, stall_number);
create index innovex_exhibitor_created_idx on public.innovex_exhibitor_applications(created_at desc);
create index innovex_visitor_created_idx on public.innovex_visitor_registrations(created_at desc);
create index innovex_sponsor_created_idx on public.innovex_sponsor_enquiries(created_at desc);
create index innovex_payment_application_idx on public.innovex_payments(application_id, created_at desc);
create unique index innovex_payment_transaction_reference_key on public.innovex_payments(transaction_reference) where transaction_reference is not null;
create unique index innovex_one_confirmed_application_per_stall
  on public.innovex_exhibitor_applications(selected_stall_id) where status = 'confirmed';

insert into public.innovex_stalls (stall_number, category, price_inr)
select 'S' || lpad(n::text, 2, '0'), 'startup', 6000 from generate_series(1,30) as n
union all
select 'F' || lpad(n::text, 2, '0'), 'food', 4000 from generate_series(1,10) as n;

alter table public.innovex_stalls enable row level security;
alter table public.innovex_exhibitor_applications enable row level security;
alter table public.innovex_visitor_registrations enable row level security;
alter table public.innovex_sponsor_enquiries enable row level security;
alter table public.innovex_payments enable row level security;
alter table public.innovex_visitor_passes enable row level security;
alter table public.innovex_email_deliveries enable row level security;

revoke all on public.innovex_stalls, public.innovex_exhibitor_applications,
  public.innovex_visitor_registrations, public.innovex_sponsor_enquiries,
  public.innovex_payments, public.innovex_visitor_passes,
  public.innovex_email_deliveries from public, anon, authenticated;
grant select, insert, update, delete on public.innovex_stalls,
  public.innovex_exhibitor_applications, public.innovex_visitor_registrations,
  public.innovex_sponsor_enquiries, public.innovex_payments,
  public.innovex_visitor_passes to authenticated;
grant all on public.innovex_stalls, public.innovex_exhibitor_applications,
  public.innovex_visitor_registrations, public.innovex_sponsor_enquiries,
  public.innovex_payments, public.innovex_visitor_passes,
  public.innovex_email_deliveries to service_role;

create policy innovex_stalls_admin_only on public.innovex_stalls for all to authenticated
  using (exists (select 1 from public.admin_users a where a.user_id = (select auth.uid()) and a.role in ('super_admin','admin')))
  with check (exists (select 1 from public.admin_users a where a.user_id = (select auth.uid()) and a.role in ('super_admin','admin')));
create policy innovex_exhibitors_admin_only on public.innovex_exhibitor_applications for all to authenticated
  using (exists (select 1 from public.admin_users a where a.user_id = (select auth.uid()) and a.role in ('super_admin','admin')))
  with check (exists (select 1 from public.admin_users a where a.user_id = (select auth.uid()) and a.role in ('super_admin','admin')));
create policy innovex_visitors_admin_only on public.innovex_visitor_registrations for all to authenticated
  using (exists (select 1 from public.admin_users a where a.user_id = (select auth.uid()) and a.role in ('super_admin','admin')))
  with check (exists (select 1 from public.admin_users a where a.user_id = (select auth.uid()) and a.role in ('super_admin','admin')));
create policy innovex_sponsors_admin_only on public.innovex_sponsor_enquiries for all to authenticated
  using (exists (select 1 from public.admin_users a where a.user_id = (select auth.uid()) and a.role in ('super_admin','admin')))
  with check (exists (select 1 from public.admin_users a where a.user_id = (select auth.uid()) and a.role in ('super_admin','admin')));
create policy innovex_payments_admin_only on public.innovex_payments for all to authenticated
  using (exists (select 1 from public.admin_users a where a.user_id = (select auth.uid()) and a.role in ('super_admin','admin')))
  with check (exists (select 1 from public.admin_users a where a.user_id = (select auth.uid()) and a.role in ('super_admin','admin')));
create policy innovex_passes_admin_only on public.innovex_visitor_passes for all to authenticated
  using (exists (select 1 from public.admin_users a where a.user_id = (select auth.uid()) and a.role in ('super_admin','admin')))
  with check (exists (select 1 from public.admin_users a where a.user_id = (select auth.uid()) and a.role in ('super_admin','admin')));

-- Only the existing server-side service-role API can invoke these atomic inserts.
create function public.submit_innovex_exhibitor(p_details jsonb, p_stall_number text, p_submission_key uuid, p_submission_hash text)
returns table(application_id uuid, reference_id text, already_submitted boolean)
language plpgsql security definer set search_path = '' as $$
declare
  v_stall public.innovex_stalls%rowtype;
  v_app public.innovex_exhibitor_applications%rowtype;
  v_category text := p_details->>'kind';
  v_name text;
  v_business text;
  v_email text;
  v_phone text;
  v_reference text;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_submission_key::text,0));
  select a.* into v_app from public.innovex_exhibitor_applications a where a.submission_key = p_submission_key;
  if found then
    if v_app.submission_hash<>p_submission_hash then raise exception 'Submission key was already used for different form details.' using errcode='22023'; end if;
    return query select v_app.id, v_app.reference_id, true; return;
  end if;
  if v_category is null or v_category not in ('startup','food') then raise exception 'Invalid exhibitor category.' using errcode = '22023'; end if;
  select * into v_stall from public.innovex_stalls s where s.stall_number = p_stall_number for update;
  if not found or v_stall.category <> v_category then raise exception 'Choose a valid stall for this application.' using errcode = '22023'; end if;
  -- The stall row lock serializes same-stall retries; check again after waiting
  -- so concurrent retries with the same key return the original application.
  select a.* into v_app from public.innovex_exhibitor_applications a where a.submission_key = p_submission_key;
  if found then
    if v_app.submission_hash<>p_submission_hash then raise exception 'Submission key was already used for different form details.' using errcode='22023'; end if;
    return query select v_app.id, v_app.reference_id, true; return;
  end if;
  if v_stall.availability_status = 'booked' then raise exception 'That stall is already booked. Choose another stall.' using errcode = '23505'; end if;
  if v_stall.availability_status = 'pending' and v_stall.temporary_hold_expires_at > now() then
    raise exception 'That stall is currently pending review. Choose another available stall.' using errcode = '23505';
  end if;
  v_name := coalesce(nullif(btrim(p_details->>'contactName'),''), nullif(btrim(p_details->>'founderName'),''));
  v_business := nullif(btrim(p_details->>'businessName'),'');
  v_email := lower(nullif(btrim(p_details->>'email'),''));
  v_phone := nullif(btrim(p_details->>'phone'),'');
  if v_name is null or v_business is null or v_email is null or v_phone is null then raise exception 'Required applicant fields are missing.' using errcode = '22023'; end if;
  v_reference := 'IXE-' || to_char(now() at time zone 'UTC','YYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,6));
  insert into public.innovex_exhibitor_applications(reference_id,category,business_name,applicant_name,applicant_email,applicant_phone,application_details,selected_stall_id,submission_key,submission_hash)
  values(v_reference,v_category,v_business,v_name,v_email,v_phone,p_details,v_stall.id,p_submission_key,p_submission_hash)
  returning * into v_app;
  update public.innovex_stalls set availability_status='pending',temporary_hold_expires_at=now()+interval '30 minutes',assigned_application_id=v_app.id,updated_at=now() where id=v_stall.id;
  insert into public.innovex_email_deliveries(submission_kind,submission_key,message_type)
  values(v_category,p_submission_key,'organizer'),(v_category,p_submission_key,'applicant');
  return query select v_app.id,v_app.reference_id,false;
end $$;

create function public.submit_innovex_visitor(p_details jsonb, p_submission_key uuid,p_submission_hash text)
returns table(registration_id uuid, reference_id text, already_submitted boolean)
language plpgsql security definer set search_path = '' as $$
declare v_row public.innovex_visitor_registrations%rowtype; v_reference text;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_submission_key::text,0));
  select r.* into v_row from public.innovex_visitor_registrations r where r.submission_key=p_submission_key;
  if found then
    if v_row.submission_hash<>p_submission_hash then raise exception 'Submission key was already used for different form details.' using errcode='22023'; end if;
    return query select v_row.id,v_row.reference_id,true; return;
  end if;
  v_reference := 'IXV-' || to_char(now() at time zone 'UTC','YYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,6));
  insert into public.innovex_visitor_registrations(reference_id,name,email,phone,organisation,visitor_category,submission_key,submission_hash)
  values(v_reference,btrim(p_details->>'name'),lower(btrim(p_details->>'email')),btrim(p_details->>'phone'),nullif(btrim(p_details->>'organisation'),''),p_details->>'visitorCategory',p_submission_key,p_submission_hash)
  returning * into v_row;
  insert into public.innovex_email_deliveries(submission_kind,submission_key,message_type)
  values('visitor',p_submission_key,'organizer'),('visitor',p_submission_key,'applicant');
  return query select v_row.id,v_row.reference_id,false;
end $$;

create function public.submit_innovex_sponsor(p_details jsonb, p_submission_key uuid,p_submission_hash text)
returns table(enquiry_id uuid, reference_id text, already_submitted boolean)
language plpgsql security definer set search_path = '' as $$
declare v_row public.innovex_sponsor_enquiries%rowtype; v_reference text;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_submission_key::text,0));
  select s.* into v_row from public.innovex_sponsor_enquiries s where s.submission_key=p_submission_key;
  if found then
    if v_row.submission_hash<>p_submission_hash then raise exception 'Submission key was already used for different form details.' using errcode='22023'; end if;
    return query select v_row.id,v_row.reference_id,true; return;
  end if;
  v_reference := 'IXS-' || to_char(now() at time zone 'UTC','YYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,6));
  insert into public.innovex_sponsor_enquiries(reference_id,organisation,contact_name,email,phone,sponsorship_interest,proposed_contribution,submission_key,submission_hash)
  values(v_reference,btrim(p_details->>'organisation'),btrim(p_details->>'contactName'),lower(btrim(p_details->>'email')),btrim(p_details->>'phone'),btrim(p_details->>'interest'),nullif(btrim(p_details->>'contribution'),''),p_submission_key,p_submission_hash)
  returning * into v_row;
  insert into public.innovex_email_deliveries(submission_kind,submission_key,message_type)
  values('sponsor',p_submission_key,'organizer'),('sponsor',p_submission_key,'applicant');
  return query select v_row.id,v_row.reference_id,false;
end $$;

create function public.claim_innovex_email_delivery(p_submission_kind text,p_submission_key uuid,p_message_type text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_delivery public.innovex_email_deliveries%rowtype;
  v_attempt integer;
begin
  select * into v_delivery from public.innovex_email_deliveries
    where submission_kind=p_submission_kind and submission_key=p_submission_key and message_type=p_message_type
    for update;
  if not found then raise exception 'Email delivery record not found.' using errcode='P0002'; end if;

  if v_delivery.status='sent' or v_delivery.status='unknown' then
    return jsonb_build_object('status',v_delivery.status,'should_send',false,'attempt_count',v_delivery.attempt_count);
  end if;
  if v_delivery.status='sending' then
    if v_delivery.attempt_started_at > now()-interval '30 seconds' then
      return jsonb_build_object('status','sending','should_send',false,'retry_after_seconds',greatest(1,ceil(extract(epoch from (v_delivery.attempt_started_at+interval '30 seconds'-now()))::integer)));
    end if;
    if v_delivery.idempotency_key_created_at <= now()-interval '23 hours' then
      update public.innovex_email_deliveries set status='unknown',request_payload=null,last_error='Provider result could not be confirmed within the idempotency window.',updated_at=now()
        where id=v_delivery.id returning * into v_delivery;
      return jsonb_build_object('status','unknown','should_send',false,'attempt_count',v_delivery.attempt_count);
    end if;
    -- Reuse both the persisted key and deterministic payload while Resend's
    -- idempotency retention is active. This resolves a prior accepted send safely.
    update public.innovex_email_deliveries set attempt_started_at=now(),updated_at=now()
      where id=v_delivery.id returning * into v_delivery;
    return jsonb_build_object('status','sending','should_send',true,'attempt_count',v_delivery.attempt_count,'idempotency_key',v_delivery.idempotency_key);
  end if;

  v_attempt := v_delivery.attempt_count+1;
  update public.innovex_email_deliveries set status='sending',attempt_count=v_attempt,
    idempotency_key='innovex/'||p_submission_kind||'/'||p_submission_key::text||'/'||p_message_type||'/'||v_attempt::text,
    idempotency_key_created_at=now(),
    attempt_started_at=now(),last_error=null,updated_at=now()
    where id=v_delivery.id returning * into v_delivery;
  return jsonb_build_object('status','sending','should_send',true,'attempt_count',v_delivery.attempt_count,'idempotency_key',v_delivery.idempotency_key);
end $$;

create function public.finish_innovex_email_delivery(
  p_submission_kind text,p_submission_key uuid,p_message_type text,p_idempotency_key text,
  p_result text,p_provider_email_id text,p_error text
) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if p_result not in ('sent','failed','uncertain') then raise exception 'Invalid email delivery result.' using errcode='22023'; end if;
  update public.innovex_email_deliveries set
    status=case when p_result='uncertain' then 'sending' else p_result end,
    attempt_started_at=case when p_result='uncertain' then now() else attempt_started_at end,
    provider_email_id=case when p_result='sent' then p_provider_email_id else provider_email_id end,
    sent_at=case when p_result='sent' then now() else sent_at end,
    request_payload=case when p_result='sent' then null else request_payload end,
    last_error=case when p_result='sent' then null else left(coalesce(p_error,'Delivery failed.'),500) end,
    updated_at=now()
    where submission_kind=p_submission_kind and submission_key=p_submission_key and message_type=p_message_type
      and status='sending' and idempotency_key=p_idempotency_key;
  return found;
end $$;

create function public.admin_transition_innovex_application(
  p_application_id uuid, p_action text, p_admin_id uuid,
  p_notes text default null, p_quote_reference text default null,
  p_quote_amount_inr integer default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_app public.innovex_exhibitor_applications%rowtype;
  v_stall public.innovex_stalls%rowtype;
begin
  select * into v_app from public.innovex_exhibitor_applications where id=p_application_id for update;
  if not found then raise exception 'Application not found.' using errcode='P0002'; end if;
  if p_action='review' then
    update public.innovex_exhibitor_applications set status='under_review',reviewed_by=p_admin_id,reviewed_at=now(),admin_notes=coalesce(p_notes,admin_notes),updated_at=now() where id=v_app.id returning * into v_app;
  elsif p_action='approve' then
    if v_app.status in ('rejected','confirmed') then raise exception 'This application cannot be approved.' using errcode='22023'; end if;
    select * into v_stall from public.innovex_stalls where id=v_app.selected_stall_id for update;
    if v_stall.availability_status='booked' and v_stall.assigned_application_id is distinct from v_app.id then raise exception 'The selected stall is already booked.' using errcode='23505'; end if;
    if v_stall.availability_status='pending' and v_stall.temporary_hold_expires_at>now() and v_stall.assigned_application_id is distinct from v_app.id then raise exception 'The selected stall is held for another application.' using errcode='23505'; end if;
    update public.innovex_exhibitor_applications set status='approved',reviewed_by=p_admin_id,reviewed_at=now(),approved_by=p_admin_id,approved_at=now(),admin_notes=coalesce(p_notes,admin_notes),updated_at=now() where id=v_app.id returning * into v_app;
    update public.innovex_stalls set availability_status='pending',temporary_hold_expires_at=now()+interval '7 days',assigned_application_id=v_app.id,updated_at=now() where id=v_stall.id;
  elsif p_action='reject' then
    if v_app.status='confirmed' then raise exception 'A confirmed application cannot be rejected.' using errcode='22023'; end if;
    update public.innovex_exhibitor_applications set status='rejected',reviewed_by=p_admin_id,reviewed_at=now(),admin_notes=coalesce(p_notes,admin_notes),updated_at=now() where id=v_app.id returning * into v_app;
    update public.innovex_stalls set availability_status='available',temporary_hold_expires_at=null,assigned_application_id=null,updated_at=now() where id=v_app.selected_stall_id and assigned_application_id=v_app.id and availability_status<>'booked';
  elsif p_action='confirm' then
    if v_app.status='confirmed' then return to_jsonb(v_app); end if;
    if v_app.status<>'approved' or v_app.payment_status<>'verified' then raise exception 'Approve the application and verify payment before confirming its stall.' using errcode='22023'; end if;
    select * into v_stall from public.innovex_stalls where id=v_app.selected_stall_id for update;
    if v_stall.availability_status='booked' and v_stall.assigned_application_id=v_app.id then return to_jsonb(v_app); end if;
    if v_stall.availability_status='booked' or (v_stall.availability_status='pending' and v_stall.temporary_hold_expires_at>now() and v_stall.assigned_application_id is distinct from v_app.id) then raise exception 'The selected stall is no longer available.' using errcode='23505'; end if;
    update public.innovex_exhibitor_applications set status='confirmed',confirmed_by=p_admin_id,confirmed_at=now(),admin_notes=coalesce(p_notes,admin_notes),updated_at=now() where id=v_app.id returning * into v_app;
    update public.innovex_stalls set availability_status='booked',temporary_hold_expires_at=null,assigned_application_id=v_app.id,updated_at=now() where id=v_stall.id;
  elsif p_action='quote' then
    if p_quote_amount_inr is null or p_quote_amount_inr<0 or nullif(btrim(p_quote_reference),'') is null then raise exception 'A quote reference and non-negative amount are required.' using errcode='22023'; end if;
    update public.innovex_exhibitor_applications set quotation_reference=p_quote_reference,quotation_amount_inr=p_quote_amount_inr,quotation_issued_at=now(),quotation_issued_by=p_admin_id,admin_notes=coalesce(p_notes,admin_notes),updated_at=now() where id=v_app.id returning * into v_app;
  elsif p_action='follow_up' then
    update public.innovex_exhibitor_applications set follow_up_status='contacted',follow_up_notes=coalesce(p_notes,follow_up_notes),follow_up_by=p_admin_id,follow_up_at=now(),updated_at=now() where id=v_app.id returning * into v_app;
  else raise exception 'Unsupported application action.' using errcode='22023';
  end if;
  return to_jsonb(v_app);
end $$;

create function public.admin_record_innovex_payment(
  p_application_id uuid, p_amount_inr integer, p_payment_method text,
  p_transaction_reference text, p_verification_details text,
  p_verify boolean, p_admin_id uuid
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_app public.innovex_exhibitor_applications%rowtype; v_payment public.innovex_payments%rowtype;
begin
  select * into v_app from public.innovex_exhibitor_applications where id=p_application_id for update;
  if not found then raise exception 'Application not found.' using errcode='P0002'; end if;
  if p_amount_inr<=0 then raise exception 'Payment amount must be positive.' using errcode='22023'; end if;
  insert into public.innovex_payments(application_id,amount_inr,payment_status,payment_method,transaction_reference,verification_details,verified_by,verified_at)
  values(p_application_id,p_amount_inr,case when p_verify then 'verified' else 'pending_verification' end,nullif(p_payment_method,''),nullif(p_transaction_reference,''),nullif(p_verification_details,''),case when p_verify then p_admin_id else null end,case when p_verify then now() else null end)
  returning * into v_payment;
  update public.innovex_exhibitor_applications set payment_status=case when p_verify then 'verified' else 'pending_verification' end,updated_at=now() where id=p_application_id returning * into v_app;
  return jsonb_build_object('payment',to_jsonb(v_payment),'application',to_jsonb(v_app));
end $$;

create function public.admin_issue_innovex_visitor_pass(p_registration_id uuid,p_admin_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_registration public.innovex_visitor_registrations%rowtype; v_pass public.innovex_visitor_passes%rowtype;
begin
  select * into v_registration from public.innovex_visitor_registrations where id=p_registration_id for update;
  if not found or v_registration.registration_status<>'registered' then raise exception 'Active visitor registration not found.' using errcode='P0002'; end if;
  select * into v_pass from public.innovex_visitor_passes where visitor_registration_id=p_registration_id;
  if not found then
    insert into public.innovex_visitor_passes(visitor_registration_id,pass_id,qr_code_identifier,issued_by)
    values(p_registration_id,'IXP-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,10)),gen_random_uuid()::text,p_admin_id)
    returning * into v_pass;
  else
    update public.innovex_visitor_passes set pass_status='issued',issued_at=now(),issued_by=p_admin_id where id=v_pass.id returning * into v_pass;
  end if;
  update public.innovex_visitor_registrations set pass_status='issued',updated_at=now() where id=p_registration_id;
  return jsonb_build_object('pass',to_jsonb(v_pass),'visitor',to_jsonb(v_registration));
end $$;

create function public.admin_update_innovex_sponsor(
  p_enquiry_id uuid,p_status text,p_notes text,p_follow_up_status text,p_follow_up_notes text,p_admin_id uuid
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_row public.innovex_sponsor_enquiries%rowtype;
begin
  update public.innovex_sponsor_enquiries set
    enquiry_status=coalesce(p_status,enquiry_status),admin_notes=coalesce(p_notes,admin_notes),
    follow_up_status=coalesce(p_follow_up_status,follow_up_status),follow_up_notes=coalesce(p_follow_up_notes,follow_up_notes),
    follow_up_by=case when p_follow_up_status is not null then p_admin_id else follow_up_by end,
    follow_up_at=case when p_follow_up_status is not null then now() else follow_up_at end,updated_by=p_admin_id,updated_at=now()
  where id=p_enquiry_id returning * into v_row;
  if not found then raise exception 'Sponsor enquiry not found.' using errcode='P0002'; end if;
  return to_jsonb(v_row);
end $$;

revoke all on function public.submit_innovex_exhibitor(jsonb,text,uuid,text), public.submit_innovex_visitor(jsonb,uuid,text), public.submit_innovex_sponsor(jsonb,uuid,text),
  public.admin_transition_innovex_application(uuid,text,uuid,text,text,integer), public.admin_record_innovex_payment(uuid,integer,text,text,text,boolean,uuid),
  public.admin_issue_innovex_visitor_pass(uuid,uuid), public.admin_update_innovex_sponsor(uuid,text,text,text,text,uuid),
  public.claim_innovex_email_delivery(text,uuid,text), public.finish_innovex_email_delivery(text,uuid,text,text,text,text,text) from public, anon, authenticated;
grant execute on function public.submit_innovex_exhibitor(jsonb,text,uuid,text), public.submit_innovex_visitor(jsonb,uuid,text), public.submit_innovex_sponsor(jsonb,uuid,text),
  public.admin_transition_innovex_application(uuid,text,uuid,text,text,integer), public.admin_record_innovex_payment(uuid,integer,text,text,text,boolean,uuid),
  public.admin_issue_innovex_visitor_pass(uuid,uuid), public.admin_update_innovex_sponsor(uuid,text,text,text,text,uuid),
  public.claim_innovex_email_delivery(text,uuid,text), public.finish_innovex_email_delivery(text,uuid,text,text,text,text,text) to service_role;

commit;
