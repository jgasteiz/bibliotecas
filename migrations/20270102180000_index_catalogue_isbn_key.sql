-- A record page gathers every edition that shares an ISBN key. That
-- comparison read every row because the compact ISBN index keeps the
-- check digit.

create index if not exists records_isbn_key_idx
  on public.records (public.catalogue_isbn_key(isbn, titn));

analyze public.records;
