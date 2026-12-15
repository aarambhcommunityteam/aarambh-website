-- READ-ONLY inventory for the existing AARAMBH Supabase project.
-- Run in Supabase SQL Editor and review/copy the single JSON result before
-- applying any Innovex migration. This query does not read applicant data,
-- create objects, change policies, or modify existing records.
with relevant_tables as (
  select c.oid, n.nspname as schema_name, c.relname as table_name,
         c.relkind, c.relrowsecurity as rls_enabled,
         c.relforcerowsecurity as rls_forced
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname in ('public', 'auth')
    and c.relkind in ('r','p','v','m','f')
),
table_details as (
  select t.schema_name, t.table_name, t.relkind, t.rls_enabled, t.rls_forced,
    coalesce((
      select jsonb_agg(jsonb_build_object(
        'name', a.attname,
        'type', pg_catalog.format_type(a.atttypid, a.atttypmod),
        'nullable', not a.attnotnull,
        'default', pg_get_expr(d.adbin, d.adrelid)
      ) order by a.attnum)
      from pg_attribute a
      left join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
      where a.attrelid = t.oid and a.attnum > 0 and not a.attisdropped
    ), '[]'::jsonb) as columns,
    coalesce((
      select jsonb_agg(jsonb_build_object(
        'name', c.conname, 'type', c.contype, 'definition', pg_get_constraintdef(c.oid)
      ) order by c.conname)
      from pg_constraint c where c.conrelid = t.oid
    ), '[]'::jsonb) as constraints,
    coalesce((
      select jsonb_agg(jsonb_build_object(
        'name', i.relname, 'definition', pg_get_indexdef(i.oid)
      ) order by i.relname)
      from pg_index ix join pg_class i on i.oid = ix.indexrelid
      where ix.indrelid = t.oid
    ), '[]'::jsonb) as indexes,
    coalesce((
      select jsonb_agg(jsonb_build_object(
        'name', p.polname,
        'command', case p.polcmd when '*' then 'ALL' when 'r' then 'SELECT' when 'a' then 'INSERT' when 'w' then 'UPDATE' when 'd' then 'DELETE' end,
        'roles', (select jsonb_agg(r.rolname order by r.rolname) from unnest(p.polroles) pr(role_oid) join pg_roles r on r.oid = pr.role_oid),
        'using', pg_get_expr(p.polqual, p.polrelid),
        'check', pg_get_expr(p.polwithcheck, p.polrelid)
      ) order by p.polname)
      from pg_policy p where p.polrelid = t.oid
    ), '[]'::jsonb) as policies,
    coalesce((
      select jsonb_agg(jsonb_build_object(
        'name', tr.tgname, 'definition', pg_get_triggerdef(tr.oid, true)
      ) order by tr.tgname)
      from pg_trigger tr where tr.tgrelid = t.oid and not tr.tgisinternal
    ), '[]'::jsonb) as triggers
  from relevant_tables t
),
functions as (
  select coalesce(jsonb_agg(jsonb_build_object(
    'schema', n.nspname, 'name', p.proname,
    'arguments', pg_get_function_arguments(p.oid),
    'security_definer', p.prosecdef,
    'definition', pg_get_functiondef(p.oid)
  ) order by n.nspname, p.proname), '[]'::jsonb) as rows
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public'
    and (p.proname ilike '%admin%' or p.proname ilike '%stall%' or p.proname ilike '%innovex%')
)
select jsonb_pretty(jsonb_build_object(
  'audited_at', now(),
  'tables', coalesce((select jsonb_agg(to_jsonb(d) order by d.schema_name, d.table_name) from table_details d), '[]'::jsonb),
  'relevant_public_functions', (select rows from functions)
)) as read_only_schema_audit;
