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

create index catalogue_records_authors_idx on public.catalogue_records using gin (authors);
create index catalogue_records_keywords_idx on public.catalogue_records using gin (keywords);
create index catalogue_records_genres_idx on public.catalogue_records using gin (genres);
create index catalogue_records_libraries_idx on public.catalogue_records using gin (libraries);
create index catalogue_records_locations_idx on public.catalogue_records using gin (locations);
create index catalogue_records_title_trgm_idx on public.catalogue_records using gin (title gin_trgm_ops);
create index catalogue_records_search_trgm_idx on public.catalogue_records using gin (search_text gin_trgm_ops);

alter table public.catalogue_records enable row level security;

create policy "catalogue_records_select_public" on public.catalogue_records
  for select to anon, authenticated
  using (true);

grant select on public.catalogue_records to anon, authenticated;

-- A0039 is the municipal network and A0040 is the Diputación. Those are the
-- two libraries the Vitoria search keeps. Names are not in the dump.
create function public.search_catalogue(term text, network text, page integer, page_size integer)
returns jsonb
language sql
stable
set search_path = ''
as $$
  with input as (
    select
      replace(replace(replace(btrim(coalesce(term, '')), '\', '\\'), '%', '\%'), '_', '\_') as pattern,
      replace(btrim(coalesce(term, '')), '-', '') as compact,
      greatest(coalesce(page, 1), 1) as page,
      least(greatest(coalesce(page_size, 10), 1), 40) as page_size,
      coalesce(network, 'vitoria') = 'vitoria' as local_only
  ),
  matched as (
    select
      r.titn,
      r.title,
      r.authors,
      r.details,
      r.libraries,
      r.locations,
      case
        when r.title ilike '%' || input.pattern || '%' escape '\' then 0
        when coalesce(r.details->>'series', '') ilike '%' || input.pattern || '%' escape '\' then 1
        else 2
      end as rank
    from public.catalogue_records r
    cross join input
    where char_length(input.compact) >= 2
      and (
        r.search_text ilike '%' || input.pattern || '%' escape '\'
        or replace(coalesce(r.details->>'isbn', ''), '-', '') = input.compact
      )
      and (
        not input.local_only
        or r.libraries && array['A0039', 'A0040']::text[]
      )
  )
  select jsonb_build_object(
    'total', (select count(*) from matched),
    'strong', (select count(*) from matched where rank < 2),
    'rows', coalesce((
      select jsonb_agg(to_jsonb(page_rows) order by page_rows.rank, page_rows.title)
      from (
        select titn, title, authors, details, libraries, locations, rank
        from matched
        order by rank, title
        offset (select (page - 1) * page_size from input)
        limit (select page_size from input)
      ) page_rows
    ), '[]'::jsonb)
  );
$$;

revoke all on function public.search_catalogue(text, text, integer, integer) from public;
grant execute on function public.search_catalogue(text, text, integer, integer) to anon, authenticated;
