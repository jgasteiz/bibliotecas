-- A multi-volume integral is stored once per volume ISBN, as 1358247-1.
-- The import widens these checks too, so a load does not wait on this migration.

do $$
declare
  target text;
  constraint_name text;
begin
  foreach target in array array['catalogue_records', 'records', 'book_marks']
  loop
    if to_regclass('public.' || target) is null then
      continue;
    end if;
    for constraint_name in
      select con.conname
      from pg_constraint con
      join pg_class rel on rel.oid = con.conrelid
      join pg_namespace nsp on nsp.oid = rel.relnamespace
      where nsp.nspname = 'public'
        and rel.relname = target
        and con.contype = 'c'
        and pg_get_constraintdef(con.oid) ilike '%titn%'
    loop
      execute format('alter table public.%I drop constraint %I', target, constraint_name);
    end loop;
    execute format(
      'alter table public.%I add constraint %I check (titn ~ %L)',
      target,
      target || '_titn_check',
      '^[0-9]{1,12}(-[0-9]{1,3})?$'
    );
  end loop;
end $$;
