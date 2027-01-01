-- An ISBN-13 beginning with 978 is the same book as its ISBN-10. The
-- prefix and the two check digits are not part of that comparison.

create or replace function public.catalogue_isbn_key(isbn text, titn text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when btrim(coalesce(isbn, '')) = '' then 'titn:' || coalesce(titn, '')
    when length(replace(isbn, '-', '')) = 13 and left(replace(isbn, '-', ''), 3) = '978'
      then substr(replace(isbn, '-', ''), 4, 9)
    when length(replace(isbn, '-', '')) = 10
      then left(replace(isbn, '-', ''), 9)
    else replace(isbn, '-', '')
  end
$$;

grant execute on function public.catalogue_isbn_key(text, text) to anon, authenticated;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'bibliotecas') then
    grant execute on function public.catalogue_isbn_key(text, text) to bibliotecas;
  end if;
end $$;
