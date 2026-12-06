# Hosting

The site runs on one Cloudflare Worker, `racquetball`, in Linh's Cloudflare account. It is set up the same way as chess.linh.vu (`l-chess`).

| URL | What it is |
| --- | --- |
| <https://racquetball.linh.vu/> | The site. A Worker custom domain on the `linh.vu` zone. |
| <https://racquetball.vtlinh87.workers.dev/> | Backup URL on the account's `workers.dev` subdomain. Same Worker, same build. |
| `/api/version` on either | `{"commit": "<sha>"}`: the commit that is live. |

## The Worker

- `wrangler.jsonc` names the Worker, turns on the `workers.dev` URL, and declares `racquetball.linh.vu` as a custom domain, so `wrangler deploy` creates the DNS record and certificate itself. Preview URLs are off.
- Static assets come from `_site/`, which `npm run site` writes. They are bound as `ASSETS`.
- `src/worker.js` runs first only for `/api` and `/api/*` (`run_worker_first`). Every other path is served straight from the assets, with `index.html` as the fallback.
- The app's data API is still the Google Apps Script web app on the sheet (see `AGENTS.md`, The script). The Worker has no database, no sign-in, and no secrets. If one is ever needed: Neon Postgres for data, Google OAuth for sign-in, Brevo for email, and every secret as a Worker secret (`npx wrangler secret put NAME`), never in the repo.

## Deploys: Cloudflare Workers Builds

The Worker is connected to `vtlinh/racquetball-tracker` in Workers Builds (Cloudflare dashboard > Workers & Pages > racquetball > Settings > Build).

| Setting | Value |
| --- | --- |
| Trigger | `Deploy main`, branch `main` only |
| Build command | `npm run build` (the tests, then `npm run site`) |
| Deploy command | `npx wrangler deploy` (wrangler is pinned in `package.json`) |
| Root directory | `/` |
| Build watch paths | include `*`, exclude `*.md`, `docs/*`, `.github/*`, `.claude/*` |
| Build variables | `NODE_VERSION=22` |
| Build cache | on |
| Build token | the account's shared `Workers Builds` token, the one `l-chess` uses |

So every push to `main` that touches more than docs builds and deploys, and a docs-only push does not. A failed test fails the build, and the live site stays on the last good one. Builds for other branches and preview URLs are off.

`npm run site` takes the commit from `WORKERS_CI_COMMIT_SHA`, which Workers Builds sets, and falls back to `git rev-parse HEAD` locally.

To check a deploy: the build is green in the dashboard, then `curl -s https://racquetball.linh.vu/api/version` shows the pushed commit.

## GitHub

GitHub Actions does not build or deploy, so the free minutes are not spent. The one workflow, `.github/workflows/test.yml`, is manual only (Actions > Test > Run workflow).

## DNS

`linh.vu` is registered at sav.com and its DNS is in Linh's Cloudflare account. `racquetball.linh.vu` has no hand-made DNS record: it belongs to the Worker's custom domain (Workers & Pages > racquetball > Settings > Domains & Routes).

## Keys limited to the site's hosts

Do this for any new host before people use it. Two browser-side keys in `index.html` only work from hosts they allow:

- `MAPS_KEY`, the Google Places key for restaurant closing times. Its HTTP referrer restrictions (Google Cloud console > APIs & Services > Credentials) must list `https://racquetball.linh.vu/*` and `https://racquetball.vtlinh87.workers.dev/*`. Without them the dinner dialog shows no closing times.
- The Font Awesome kit `a22be8527e`. If the kit limits domains (fontawesome.com > Kits > Settings), both hosts must be on its list, or the icons do not load.

## The old GitHub Pages address

The site used to be <https://vtlinh.github.io/racquetball-tracker/>, published from the `gh-pages` branch. Nothing updates that branch any more, so that address keeps the last GitHub build until it is turned into a redirect or Pages is turned off in the repo settings.

Saved settings live in each browser's `localStorage`, which is per address, so on a new address the read-only (eye) choice and the cached sheet start empty. Turn read-only back on where it was on.

## Local

```sh
npm install
npm run preview   # builds _site/ and serves it through the Worker at http://localhost:8787
```
