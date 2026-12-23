# Bibliotecas

Check whether a book is on the shelf in Vitoria-Gasteiz, or anywhere in the Euskadi public-reading network.

The catalogue behind [katalogoak.euskadi.eus](https://www.katalogoak.euskadi.eus) is AbsysNet. It publishes no JSON API for availability. This app searches that public HTML catalogue, keeps the session cookie, and reads each copy’s status from the record page.

## Run locally

```bash
npm install
npm run dev
```

Open [http://127.0.0.1:4321](http://127.0.0.1:4321).

## Routes

- `/search?q=thorgal&network=vitoria` lists matches.
- `/records/1620700?q=thorgal&network=vitoria` shows one record and its copies.

`network=vitoria` limits the search to the Ayuntamiento’s municipal network (Abetxuko, Aldabe, Arana, Ariznabarra, Arriaga, Hegoalde, Ibaiondo, Iparralde, Lakua, El Pilar, Salburua, Zabalgana). `network=all` searches the whole Euskadi catalogue. A single-record hit goes straight to its record page. The old `/?q=` URL redirects to `/search`.

The catalogue indexes many ISBNs only in hyphenated form, so a compact ISBN is tried in a few groupings before giving up.

## Covers

`covers.absys.cloud` answers `403` unless the request comes from the catalogue. `/api/covers/<isbn>` fetches the image with that referrer, so the browser never calls the cover host directly.

## Deploy

AWS Amplify Gen 3 hosts the Next.js app and its server routes. It does not run a separate Express process, so the catalogue lookup and cover proxy live in `app/api`. `amplify.jsonc` builds with the Next.js adapter and writes `.amplify`.

With AWS CLI credentials and `aws amplifygen3` available:

```bash
aws amplifygen3 deploy
```
