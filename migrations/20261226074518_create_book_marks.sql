create table public.book_marks (
  id bigint generated always as identity primary key,
  owner_id text not null default auth.uid() references auth."user"(id) on delete cascade,
  titn text not null check (titn ~ '^[0-9]{1,12}$'),
  kind text not null check (kind in ('read', 'wishlist')),
  title text not null check (char_length(title) between 1 and 500),
  authors jsonb not null default '[]'::jsonb check (jsonb_typeof(authors) = 'array'),
  series text not null default '' check (char_length(series) <= 300),
  year text not null default '' check (char_length(year) <= 32),
  isbn text not null default '' check (char_length(isbn) <= 32),
  created_at timestamptz not null default now(),
  unique (owner_id, titn, kind)
);

create index book_marks_owner_kind_idx on public.book_marks (owner_id, kind, created_at desc);

alter table public.book_marks enable row level security;

create policy "book_marks_select_own" on public.book_marks for select
  to authenticated using ((select auth.uid()) = owner_id);
create policy "book_marks_insert_own" on public.book_marks for insert
  to authenticated with check ((select auth.uid()) = owner_id);
create policy "book_marks_delete_own" on public.book_marks for delete
  to authenticated using ((select auth.uid()) = owner_id);

grant select, delete on public.book_marks to authenticated;
grant insert (titn, kind, title, authors, series, year, isbn) on public.book_marks to authenticated;
