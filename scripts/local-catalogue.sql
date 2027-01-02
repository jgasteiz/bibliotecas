-- Amplify creates these roles. A local Postgres does not, and the catalogue
-- grants expect them.
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    create role anon nologin;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin;
  end if;
end $$;

create extension if not exists pg_trgm;

\ir catalogue-model.sql
\ir catalogue-read.sql

-- The app connects as this user on 127.0.0.1:5432. It only reads.
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'bibliotecas') then
    create role bibliotecas login password 'bibliotecas';
  end if;
end $$;

grant connect on database bibliotecas to bibliotecas;
grant usage on schema public to bibliotecas;
grant select on all tables in schema public to bibliotecas;
grant execute on all functions in schema public to bibliotecas;
alter default privileges in schema public grant select on tables to bibliotecas;
alter default privileges in schema public grant execute on functions to bibliotecas;
