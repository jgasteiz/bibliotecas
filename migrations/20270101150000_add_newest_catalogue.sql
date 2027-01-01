-- The novedades page reads newest_on and categories. The daily refresh
-- fills both, so a replaced catalogue keeps the same list shape.
--
-- A fresh Amplify database only has what migrations create. The relational
-- tables otherwise come from scripts/catalogue-model.sql, which make db
-- applies and which production received outside this history. Create them
-- here, before the alter, so local run can replay the folder from scratch.

create table if not exists public.libraries (
  id text primary key check (id ~ '^[A-Z][0-9]{4}$'),
  name text not null check (char_length(name) between 1 and 200)
);

create table if not exists public.locations (
  id text primary key check (id ~ '^[A-Z][0-9]{4}/[0-9]{3}$'),
  library_id text not null references public.libraries (id),
  branch text not null check (branch ~ '^[0-9]{3}$'),
  name text not null check (char_length(name) between 1 and 200),
  unique (library_id, branch),
  check (id = library_id || '/' || branch)
);

create table if not exists public.records (
  titn text primary key check (titn ~ '^[0-9]{1,12}(-[0-9]{1,3})?$'),
  title text not null default '',
  subtitle text not null default '',
  keywords text[] not null default '{}',
  genres text[] not null default '{}',
  search_text text not null default '',
  language text not null default '',
  year text not null default '',
  series text not null default '',
  publisher text not null default '',
  edition text not null default '',
  isbn text not null default '',
  catalogue_updated_at text not null default ''
);

create table if not exists public.authors (
  id integer generated always as identity primary key,
  name text not null unique check (char_length(name) between 1 and 1000)
);

create table if not exists public.record_authors (
  record_titn text not null references public.records (titn) on delete cascade,
  author_id integer not null references public.authors (id),
  position integer not null check (position > 0),
  primary key (record_titn, position),
  unique (record_titn, author_id)
);

create index if not exists record_authors_author_idx on public.record_authors (author_id);

create table if not exists public.holdings (
  id bigint generated always as identity primary key,
  record_titn text not null references public.records (titn) on delete cascade,
  location_id text not null references public.locations (id),
  section text not null default '',
  territory text not null default '',
  added_on date,
  position integer not null check (position > 0),
  unique (record_titn, position)
);

create index if not exists holdings_location_idx on public.holdings (location_id);
create index if not exists holdings_record_idx on public.holdings (record_titn);

create or replace view public.record_locations as
  select distinct record_titn, location_id
  from public.holdings;

create index if not exists records_title_trgm_idx on public.records using gin (title gin_trgm_ops);
create index if not exists records_search_trgm_idx on public.records using gin (search_text gin_trgm_ops);
create index if not exists records_isbn_compact_idx on public.records (replace(isbn, '-', '')) where isbn <> '';

create or replace function public.catalogue_categories(genres text[])
returns text[]
language sql
immutable
set search_path = ''
as $$
  select coalesce((
    select array_agg(distinct category order by category)
    from unnest(coalesce(genres, array[]::text[])) as genre
    cross join lateral (
      values
        ('novelas', '(novela|eleberri)'),
        ('comics', '(c[oó]mic|komiki|manga)'),
        ('cuentos', '(cuento|ipuin)'),
        ('poesia', 'poes[ií]a'),
        ('biografias', 'biograf'),
        ('infantil', '(infantil|haur|álbumes ilustrados|album irudidun|libros infantiles)'),
        ('cine', '(cine|zinema|películas cinematográficas)'),
        ('musica', '(música|musika|(^|[^[:alpha:]])(pop|popa|rock|rocka|jazz|blues|folk|soul|rap|metal)([^[:alpha:]]|$))'),
        ('teatro', '(teatro|antzerki)'),
        ('ensayo', '(ensayo|saiakera)')
    ) as rule(category, pattern)
    where genre ~* rule.pattern
  ), array[]::text[])
$$;

alter table public.records
  add column if not exists newest_on date,
  add column if not exists categories text[] not null default '{}';

alter table public.records drop constraint if exists records_categories_check;
alter table public.records
  add constraint records_categories_check
  check (categories <@ array['novelas', 'comics', 'cuentos', 'poesia', 'biografias', 'infantil', 'cine', 'musica', 'teatro', 'ensayo']::text[]);

create index if not exists records_newest_idx on public.records (newest_on desc, title) where newest_on is not null;
create index if not exists records_categories_idx on public.records using gin (categories);

create or replace function public.refresh_catalogue_relations()
returns void
language plpgsql
set search_path = ''
as $$
begin
  truncate public.records cascade;

  insert into public.records (
    titn, title, subtitle, keywords, genres, search_text,
    language, year, series, publisher, edition, isbn, catalogue_updated_at,
    newest_on, categories
  )
  select
    r.titn,
    r.title,
    coalesce(r.details->>'subtitle', ''),
    r.keywords,
    r.genres,
    r.search_text,
    coalesce(r.details->>'language', ''),
    coalesce(r.details->>'year', ''),
    coalesce(r.details->>'series', ''),
    coalesce(r.details->>'publisher', ''),
    coalesce(r.details->>'edition', ''),
    coalesce(r.details->>'isbn', ''),
    coalesce(r.details->>'timestamp', ''),
    (
      select max(nullif(item."addedOn", '')::date)
      from jsonb_to_recordset(coalesce(r.details->'holdings', '[]'::jsonb)) as item("addedOn" text)
    ),
    public.catalogue_categories(r.genres)
  from public.catalogue_records r;

  insert into public.authors (name)
  select distinct name
  from public.catalogue_records r
  cross join lateral unnest(r.authors) as author(name)
  where name <> ''
  on conflict (name) do nothing;

  insert into public.record_authors (record_titn, author_id, position)
  select r.titn, a.id, credit.position
  from public.catalogue_records r
  cross join lateral unnest(r.authors) with ordinality as credit(name, position)
  join public.authors a on a.name = credit.name;

  delete from public.authors a
  where not exists (
    select 1 from public.record_authors credit where credit.author_id = a.id
  );

  insert into public.holdings (record_titn, location_id, section, territory, added_on, position)
  select
    r.titn,
    holding.library || '/' || holding.branch,
    coalesce(holding.section, ''),
    coalesce(holding.territory, ''),
    nullif(holding.added_on, '')::date,
    holding.position::integer
  from public.catalogue_records r
  cross join lateral rows from (
    jsonb_to_recordset(coalesce(r.details->'holdings', '[]'::jsonb)) as (
      library text,
      branch text,
      section text,
      territory text,
      "addedOn" text
    )
  ) with ordinality as holding(library, branch, section, territory, added_on, position);
end;
$$;
