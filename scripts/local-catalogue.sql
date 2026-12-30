create extension if not exists pg_trgm;

create table public.catalogue_records (
  titn text primary key check (titn ~ '^[0-9]{1,12}$'),
  title text not null default '',
  authors text[] not null default '{}',
  keywords text[] not null default '{}',
  genres text[] not null default '{}',
  libraries text[] not null default '{}',
  locations text[] not null default '{}',
  details jsonb not null default '{}'::jsonb check (jsonb_typeof(details) = 'object'),
  search_text text not null default ''
);

\ir catalogue-model.sql
\ir catalogue-read.sql
