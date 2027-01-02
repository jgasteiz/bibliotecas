-- The site reads the relational tables. catalogue_records was the load
-- copy, and its search indexes were never dropped on a deployed database.
-- The import now uses a temporary catalogue_load and removes it.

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
  from public.catalogue_load r;

  insert into public.authors (name)
  select distinct name
  from public.catalogue_load r
  cross join lateral unnest(r.authors) as author(name)
  where name <> ''
  on conflict (name) do nothing;

  insert into public.record_authors (record_titn, author_id, position)
  select r.titn, a.id, credit.position
  from public.catalogue_load r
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
  from public.catalogue_load r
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

drop table if exists public.catalogue_records cascade;
