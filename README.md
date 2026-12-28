# Bibliotecas

Find a book in the Vitoria-Gasteiz municipal libraries, or anywhere in the Euskadi public-reading network.

The app queries the Z39.50 server published by the [Servicio de Bibliotecas](https://www.euskadi.eus/catalogo-en-linea-opac/web01-a2libzer/es/): `z39-katalogoak.euskadi.eus:2210`, database `ABNET_DB_CATA`. A record includes the branch and the call number. It does not say whether a copy is on loan. That status is only on the HTML catalogue, and that host resets connections from AWS Amplify.

## Prerequisites

- Node.js 24 or later, with npm. Amplify builds with that baseline.
- For a deploy: AWS CLI v2 with `aws amplifygen3`, and a logged-in session (`aws login`). The app is `bibliotecas-gasteiz` in `eu-west-1`, which gives `https://bibliotecas-gasteiz.amplify.app`.

## Run locally

```bash
make setup
make dev
```

`make setup` installs the locked dependencies. `make dev` starts the catalogue at [http://127.0.0.1:4321](http://127.0.0.1:4321), without the database. `make dev-backend` starts the local Postgres database, sign-in, and the app together. It needs Docker or Finch.

The home page has a Beta switch. Off, search and records use Z39.50. On, they read `catalogue_records` in the local database. The choice is a cookie, so it stays on as you move between pages. Turn it off from the header.

The local database can hold the daily Open Data Euskadi catalogue, a gzipped ISO 2709 file. `make import` streams that file into `catalogue_records` and replaces the table, so a second run matches the file, including titles that left the dump. Beta has nothing to show until that import has run.

```bash
make import DUMP=path/to/absysnet_Aq.gz
```

The local stack has to be running. The import connects as `amplify_admin`. A full load is a few gigabytes with indexes. That fits the local Docker Postgres. It does not fit the Amplify Basic 1 GB branch allowance, so this import stays on the local database.

## Routes

- `/search?q=thorgal&network=vitoria` lists matches. `page=2` asks for the next page.
- `/records/1620700?q=thorgal&network=vitoria` shows one record and its copies.
- `/wishlist` lists books marked to borrow next. `/read` lists books marked as read. Both belong to the signed-in account.
- `POST /mcp` is the catalogue MCP endpoint. `search_books` and `get_book` use the same lookup as the pages. Point a client at `https://bibliotecas-gasteiz.amplify.app/mcp`. A request to `/mcp/` redirects there.

`network=vitoria` keeps records with a holding in the Ayuntamiento’s municipal network or at the Diputación Foral de Álava. A text search reads the title index and the keyword index, keeps those Vitoria-Gasteiz copies, and ranks a title match ahead of a series match. The website shows 10 hits per page. The first pages review the first 40 hits of each index; a later page reads further, up to 80. A series name can match when the catalog title is the Spanish volume title. `network=all` uses the same indexes. A single relevant hit on the first page goes straight to its record page. The old `/?q=` URL redirects to `/search`.

`search_books` returns 40 hits per page. Pass `page` for the next page, or `limit` (up to 40) for a shorter page. `hasNext` says whether another page was found.

The server indexes many ISBNs only in the hyphenated form stored on the record, so a compact ISBN is tried in a few groupings before giving up.

## Covers

`covers.absys.cloud` answers `403` unless the request comes from the catalogue. `/api/covers/<isbn>` fetches the image with that referrer, so the browser never calls the cover host directly.

## Cuentas

The Amplify backend is a PostgreSQL 17 database plus sign-in. On the Basic plan that database, auth, and hosting are included at USD $0 per month, within the plan allowances: 100 BCU-hours for each backend, up to 1 GB-month of storage for each branch, and up to 2 GB-months for the account. Basic pauses a backend after 7 days without use, and after the monthly BCU-hours are used up. Resume it with `aws amplifygen3 backend resume`.

`/account` registers and signs in with email and password, in the app. A signed-in user can mark a book as read or for the wishlist from a search result or its record. Auth email from the local backend arrives in Mailpit; `aws amplifygen3 local status` prints its address. A deployment creates the database the first time. Preview and production keep separate databases and users.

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
