# Bibliotecas

Find a book in the 24 Vitoria-Gasteiz municipal branches, or in the two lending rooms of the Casa de Cultura Ignacio Aldecoa.

Search and records read the database by default. A checkbox turns on API mode, which queries the Z39.50 server published by the [Servicio de Bibliotecas](https://www.euskadi.eus/catalogo-en-linea-opac/web01-a2libzer/es/): `z39-katalogoak.euskadi.eus:2210`, database `ABNET_DB_CATA`. API mode is slower, and it is the more accurate and reliable source: a live record includes the branch and the call number. A database record includes the branch and the section, not the call number. Neither says whether a copy is on loan. That status is only on the HTML catalogue, and that host resets connections from AWS Amplify.

## Prerequisites

- Node.js 24 or later, with npm. Amplify builds with that baseline.
- For a deploy: AWS CLI v2 with `aws amplifygen3`. `make deploy-preview` and `make deploy-production` use the `bibliotecas-deploy` profile in `~/.aws/credentials`, so they do not need `aws login`. The app is `bibliotecas-gasteiz` in `eu-west-1`, which gives `https://bibliotecas-gasteiz.amplify.app`.

## Run locally

```bash
make setup
make dev
```

`make setup` installs the locked dependencies. `make dev` starts the catalogue at [http://127.0.0.1:4321](http://127.0.0.1:4321). Search and records read the database. `make dev-backend` starts the local Postgres database, sign-in, and the app together. It needs Docker or Finch.

The database is the default. On this machine that is the `public` schema of Postgres on `127.0.0.1:5432`, database `bibliotecas`, as user `bibliotecas`. The deployed app reads the `public` schema of its Amplify database. A checkbox in the header, and another on the home page, turns on API mode. API mode queries Z39.50. It is slower, and it is the more accurate and reliable source. The choice is a cookie, so it stays on as you move between pages. The MCP endpoint always reads the database, even when that cookie is set.

The daily Open Data Euskadi catalogue is a gzipped ISO 2709 file. `make db` creates the local database, the read-only user, and the `anon` and `authenticated` roles the catalogue grants expect. `make import` streams the file into `catalogue_records` and replaces the table, so a second run matches the file, including titles that left the dump. It keeps a record only when the dump has a holding in one of those 26 locations, and it stores only those holdings. A set with two or more volume ISBNs is stored once per volume, as `1358247-1`, so each Integral keeps its own ISBN. The dump has one holding line per branch, and that line is copied onto every volume. The load commits before the rebuild, so the staging copy does not sit beside the old relations. That rebuild replaces `libraries`, `locations`, `records`, `authors`, `record_authors`, and `holdings` from the load table. `make refresh` rebuilds those relations from a table that is already loaded. The site and the MCP read those relations. `catalogue_records` is only the load table. The database has nothing to show until that import has run.

```bash
make db
make import DUMP=path/to/absysnet_Aq.gz
```

A Postgres server has to be listening on `127.0.0.1:5432`. A full load is a few gigabytes with indexes. The Vitoria-Gasteiz load fits the Amplify Basic 1 GB branch allowance.

Production downloads that file and runs the same import at 08:00 UTC. EventBridge Scheduler starts a Fargate task, in its own VPC, which mints a database token for the production branch and reconnects before that token expires. A second run exits while the first still holds the lock. Preview is a separate database and is not refreshed. `make refresh-deploy` builds the image and updates the task. `ops/refresh/deploy.sh --run` starts one run, and `ops/refresh/deploy.sh --schedule` attaches the clock.

## Routes

- `/search?q=thorgal&network=vitoria` lists matches in Vitoria-Gasteiz. `network=A0039/025` limits that search to El Pilar. `categoria=novelas` keeps novels at that place, and `orden=novedades` puts the newest copy there first. Without a query, a category or that order lists the local catalogue. The date is the copy date at the selected place. A record without a genre stays out of the category filters. API mode ignores both and reads the live catalogue. `/novedades` opens the newest order. `page=2` asks for the next page.
- `/bibliotecas` lists the libraries. The Casa de Cultura Ignacio Aldecoa comes first, and the municipal libraries follow in alphabetical order. An adult room and a children's room in the same building are one entry, with its address, hours, phone and website. The address opens a Google Maps search. Each room has a link to its newest copies. The search form is not shown.
- `/records/1620700?q=thorgal&network=vitoria` shows one record and its copies.
- `/account/wishlist` lists books marked to borrow next. `/account/read` lists books marked as read. Both are tabs on Mi biblioteca and belong to the signed-in account. `/wishlist` and `/read` redirect there.
- `POST /mcp` is the catalogue MCP endpoint. `search_books` and `get_book` read the database, including when API mode is on. `list_locations` returns the 26 branches. `list_categories` returns the category ids. `list_novedades` lists the newest copies, 40 per page, and accepts `location` and `category`. Omit `location` for all 26 branches. Omit `category` to keep records that have no genre. `page` walks the rest of the list. Point a client at `https://bibliotecas-gasteiz.amplify.app/mcp`. A request to `/mcp/` redirects there.

`network=vitoria` keeps a record when it has a copy in one of the 24 municipal branches or in the two Casa de Cultura Ignacio Aldecoa lending rooms. `network=A0039/025` keeps that one branch. The selector offers those 27 choices in the database and in API mode. A text search keeps the copies at the chosen place and ranks a title match ahead of a series match. Records that share an ISBN are one result, including an ISBN-10 and the ISBN-13 that starts with 978. The record page lists every edition of that ISBN as a copy at its branch. A record without an ISBN stays on its own. The website shows 10 hits per page. The database pages through the full match list. API mode reads the title index and the keyword index; the first pages review the first 40 hits of each index, and a later page reads further, up to 80. A series name can match when the catalog title is the Spanish volume title. A single relevant hit on the first page goes straight to its record page. The old `/?q=` URL redirects to `/search`. An old `network=all` link searches Vitoria-Gasteiz.

`search_books` returns 40 hits per page. Pass `page` for the next page, or `limit` (up to 40) for a shorter page. `hasNext` says whether another page was found. A database record includes the branch and the section, not the call number, and it does not say whether a copy is on loan.

The server indexes many ISBNs only in the hyphenated form stored on the record, so a compact ISBN is tried in a few groupings before giving up.

## Covers

`covers.absys.cloud` answers `403` unless the request comes from the catalogue. `/api/covers/<isbn>` fetches the image with that referrer, so the browser never calls the cover host directly.

## Cuentas

The Amplify backend is a PostgreSQL 17 database plus sign-in. On the Basic plan that database, auth, and hosting are included at USD $0 per month, within the plan allowances: 100 BCU-hours for each backend, up to 1 GB-month of storage for each branch, and up to 2 GB-months for the account. Basic pauses a backend after 7 days without use, and after the monthly BCU-hours are used up. Resume it with `aws amplifygen3 backend resume`.

`/entrar` registers and signs in with email and password. The home page does not show that form. A signed-in user can mark a book as read or for the wishlist from a search result or its record. Auth email from the local backend arrives in Mailpit; `aws amplifygen3 local status` prints its address. A deployment creates the database the first time. Preview and production keep separate databases and users.

## Deploy

AWS Amplify Gen 3 hosts the Next.js app and its server routes. `amplify.jsonc` builds with the Next.js adapter and writes `.amplify`. The first deploy creates the app if it does not exist.

Preview:

```bash
make deploy-preview
```

Production:

```bash
make deploy-production
```

Preview is the default Amplify environment. Production is a separate environment, so a preview deploy does not change the public site.

Those two targets pass `--profile bibliotecas-deploy`. That profile is an IAM user, `bibliotecas-deploy`, whose key can deploy this app and resume its backend. It cannot delete the app. The key lives only in `~/.aws/credentials` on this machine. `aws amplifygen3 db` still signs in with `aws login`, because the database relay wants a console session rather than that key.
