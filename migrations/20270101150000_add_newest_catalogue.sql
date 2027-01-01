-- The novedades page reads newest_on and categories. The daily refresh
-- fills both, so a replaced catalogue keeps the same list shape.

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
