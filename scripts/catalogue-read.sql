-- The site and the MCP read these indexes and this function. catalogue_records is the
-- load table; the import is the only thing that writes it.
create extension if not exists pg_trgm;

create index if not exists records_title_trgm_idx on public.records using gin (title gin_trgm_ops);
create index if not exists records_search_trgm_idx on public.records using gin (search_text gin_trgm_ops);
create index if not exists records_isbn_compact_idx on public.records (replace(isbn, '-', '')) where isbn <> '';

-- places is a list of library/branch ids, such as A0039/025. The app passes
-- the 26 Vitoria-Gasteiz locations, or one of them.
create or replace function public.search_catalogue(term text, places text[], page integer, page_size integer)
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
      coalesce(places, array[]::text[]) as places
  ),
  matched as (
    select
      r.titn,
      r.title,
      r.subtitle,
      r.series,
      r.isbn,
      r.year,
      r.publisher,
      case
        when r.title ilike '%' || input.pattern || '%' escape '\' then 0
        when r.series ilike '%' || input.pattern || '%' escape '\' then 1
        else 2
      end as rank
    from public.records r
    cross join input
    where char_length(input.compact) >= 2
      and (
        r.search_text ilike '%' || input.pattern || '%' escape '\'
        or replace(r.isbn, '-', '') = input.compact
      )
      and exists (
        select 1
        from public.holdings h
        where h.record_titn = r.titn
          and h.location_id = any(input.places)
      )
  )
  select jsonb_build_object(
    'total', (select count(*) from matched),
    'strong', (select count(*) from matched where rank < 2),
    'rows', coalesce((
      select jsonb_agg(to_jsonb(page_rows) order by page_rows.rank, page_rows.title)
      from (
        select
          hit.titn,
          hit.title,
          hit.subtitle,
          hit.series,
          hit.isbn,
          hit.year,
          hit.publisher,
          hit.rank,
          coalesce((
            select array_agg(a.name order by credit.position)
            from public.record_authors credit
            join public.authors a on a.id = credit.author_id
            where credit.record_titn = hit.titn
          ), array[]::text[]) as authors
        from (
          select titn, title, subtitle, series, isbn, year, publisher, rank
          from matched
          order by rank, title
          offset (select (page - 1) * page_size from input)
          limit (select page_size from input)
        ) hit
      ) page_rows
    ), '[]'::jsonb)
  );
$$;

drop index if exists public.catalogue_records_authors_idx;
drop index if exists public.catalogue_records_keywords_idx;
drop index if exists public.catalogue_records_genres_idx;
drop index if exists public.catalogue_records_libraries_idx;
drop index if exists public.catalogue_records_locations_idx;
drop index if exists public.catalogue_records_title_trgm_idx;
drop index if exists public.catalogue_records_search_trgm_idx;
