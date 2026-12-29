drop function if exists public.search_catalogue(text, text, integer, integer);

-- places is a list of library/branch ids, such as A0039/025. The app passes
-- the 26 Vitoria-Gasteiz locations, or one of them. Keep this function in
-- step with scripts/local-catalogue.sql.
create function public.search_catalogue(term text, places text[], page integer, page_size integer)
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
      and exists (
        select 1
        from jsonb_array_elements(coalesce(r.details->'holdings', '[]'::jsonb)) holding
        where (holding->>'library') || '/' || (holding->>'branch') = any(input.places)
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

revoke all on function public.search_catalogue(text, text[], integer, integer) from public;
grant execute on function public.search_catalogue(text, text[], integer, integer) to anon, authenticated;
