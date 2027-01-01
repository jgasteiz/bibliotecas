-- The site and the MCP read these indexes and this function. catalogue_records is the
-- load table; the import is the only thing that writes it.
create extension if not exists pg_trgm;

create index if not exists records_title_trgm_idx on public.records using gin (title gin_trgm_ops);
create index if not exists records_search_trgm_idx on public.records using gin (search_text gin_trgm_ops);
create index if not exists records_isbn_compact_idx on public.records (replace(isbn, '-', '')) where isbn <> '';

-- places is a list of library/branch ids, such as A0039/025. The app passes
-- the 26 Vitoria-Gasteiz locations, or one of them. category is one id from
-- lib/newest.js, or blank. sort is blank or novedades. A blank term is a
-- browse, and it needs a category or the newest sort.
drop function if exists public.search_catalogue(text, text[], integer, integer);

create function public.search_catalogue(
  term text,
  places text[],
  page integer,
  page_size integer,
  category text default '',
  sort text default ''
)
returns jsonb
language plpgsql
stable
set search_path = ''
as $function$
declare
  pattern text := replace(replace(replace(btrim(coalesce(term, '')), '\', '\\'), '%', '\%'), '_', '\_');
  compact text := replace(btrim(coalesce(term, '')), '-', '');
  selected_category text := btrim(coalesce(category, ''));
  selected_sort text := case when btrim(coalesce(sort, '')) = 'novedades' then 'novedades' else '' end;
  selected_page integer := greatest(coalesce(page, 1), 1);
  selected_size integer := least(greatest(coalesce(page_size, 10), 1), 40);
  selected_places text[] := coalesce(places, array[]::text[]);
  whole boolean;
  result jsonb;
begin
  select count(*) = (select count(*) from public.locations where id = any(selected_places))
    into whole
  from public.locations;

  -- A blank search ordered by newest is a browse. The saved date is the
  -- newest copy anywhere in the stored catalogue, so it is right only when
  -- the place list covers every location. A branch uses the date of its own copy.
  if selected_sort = 'novedades' and char_length(compact) < 2 and whole then
    with matched as (
      select r.titn, r.title, r.subtitle, r.series, r.isbn, r.year, r.publisher, r.newest_on as added_on
      from public.records r
      where r.newest_on is not null
        and (selected_category = '' or selected_category = any(r.categories))
    )
    select jsonb_build_object(
      'total', (select count(*) from matched),
      'strong', 0,
      'rows', coalesce((
        select jsonb_agg(to_jsonb(page_rows) order by page_rows.added_on desc, page_rows.title)
        from (
          select
            hit.titn, hit.title, hit.subtitle, hit.series, hit.isbn, hit.year, hit.publisher,
            to_char(hit.added_on, 'YYYY-MM-DD') as added_on,
            2 as rank,
            coalesce((
              select array_agg(a.name order by credit.position)
              from public.record_authors credit
              join public.authors a on a.id = credit.author_id
              where credit.record_titn = hit.titn
            ), array[]::text[]) as authors
          from (
            select titn, title, subtitle, series, isbn, year, publisher, added_on
            from matched
            order by added_on desc, title
            offset (selected_page - 1) * selected_size
            limit selected_size
          ) hit
        ) page_rows
      ), '[]'::jsonb)
    ) into result;
    return result;
  end if;

  if selected_sort = 'novedades' and char_length(compact) < 2 then
    with dated as (
      select h.record_titn, max(h.added_on) as added_on
      from public.holdings h
      where h.location_id = any(selected_places)
        and h.added_on is not null
      group by h.record_titn
    ),
    matched as (
      select r.titn, r.title, r.subtitle, r.series, r.isbn, r.year, r.publisher, dated.added_on
      from dated
      join public.records r on r.titn = dated.record_titn
      where selected_category = '' or selected_category = any(r.categories)
    )
    select jsonb_build_object(
      'total', (select count(*) from matched),
      'strong', 0,
      'rows', coalesce((
        select jsonb_agg(to_jsonb(page_rows) order by page_rows.added_on desc, page_rows.title)
        from (
          select
            hit.titn, hit.title, hit.subtitle, hit.series, hit.isbn, hit.year, hit.publisher,
            to_char(hit.added_on, 'YYYY-MM-DD') as added_on,
            2 as rank,
            coalesce((
              select array_agg(a.name order by credit.position)
              from public.record_authors credit
              join public.authors a on a.id = credit.author_id
              where credit.record_titn = hit.titn
            ), array[]::text[]) as authors
          from (
            select titn, title, subtitle, series, isbn, year, publisher, added_on
            from matched
            order by added_on desc, title
            offset (selected_page - 1) * selected_size
            limit selected_size
          ) hit
        ) page_rows
      ), '[]'::jsonb)
    ) into result;
    return result;
  end if;

  with matched as (
    select
      r.titn, r.title, r.subtitle, r.series, r.isbn, r.year, r.publisher,
      case
        when char_length(compact) < 2 then 2
        when r.title ilike '%' || pattern || '%' escape '\' then 0
        when r.series ilike '%' || pattern || '%' escape '\' then 1
        else 2
      end as rank,
      case
        when selected_sort = 'novedades' then (
          select max(h.added_on)
          from public.holdings h
          where h.record_titn = r.titn
            and h.location_id = any(selected_places)
        )
        else null
      end as added_on
    from public.records r
    where (
        char_length(compact) >= 2
        and (
          r.search_text ilike '%' || pattern || '%' escape '\'
          or replace(r.isbn, '-', '') = compact
        )
        or (char_length(compact) < 2 and (selected_category <> '' or selected_sort = 'novedades'))
      )
      and (selected_category = '' or selected_category = any(r.categories))
      and exists (
        select 1
        from public.holdings h
        where h.record_titn = r.titn
          and h.location_id = any(selected_places)
          and (selected_sort <> 'novedades' or h.added_on is not null)
      )
  )
  select jsonb_build_object(
    'total', (select count(*) from matched),
    'strong', (select count(*) from matched where rank < 2),
    'rows', coalesce((
      select jsonb_agg(to_jsonb(page_rows) order by page_rows.sort_date desc nulls last, page_rows.rank, page_rows.title)
      from (
        select
          hit.titn, hit.title, hit.subtitle, hit.series, hit.isbn, hit.year, hit.publisher, hit.rank,
          to_char(hit.added_on, 'YYYY-MM-DD') as added_on,
          hit.added_on as sort_date,
          coalesce((
            select array_agg(a.name order by credit.position)
            from public.record_authors credit
            join public.authors a on a.id = credit.author_id
            where credit.record_titn = hit.titn
          ), array[]::text[]) as authors
        from (
          select titn, title, subtitle, series, isbn, year, publisher, rank, added_on
          from matched
          order by
            case when selected_sort = 'novedades' then added_on end desc nulls last,
            case when selected_sort = 'novedades' then 0 else rank end,
            title
          offset (selected_page - 1) * selected_size
          limit selected_size
        ) hit
      ) page_rows
    ), '[]'::jsonb)
  ) into result;
  return result;
end;
$function$;

revoke all on function public.search_catalogue(text, text[], integer, integer, text, text) from public;
grant execute on function public.search_catalogue(text, text[], integer, integer, text, text) to anon, authenticated;

drop index if exists public.catalogue_records_authors_idx;
drop index if exists public.catalogue_records_keywords_idx;
drop index if exists public.catalogue_records_genres_idx;
drop index if exists public.catalogue_records_libraries_idx;
drop index if exists public.catalogue_records_locations_idx;
drop index if exists public.catalogue_records_title_trgm_idx;
drop index if exists public.catalogue_records_search_trgm_idx;
