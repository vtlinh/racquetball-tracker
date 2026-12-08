# Hosting

The site is a static page on GitHub Pages at <https://racquetball.linh.vu/>. The data stays in the Google Sheet, read and written through the Apps Script web app (see `AGENTS.md`, The sheet and The script). There is no server, database, or sign-in of our own.

| URL | What it is |
| --- | --- |
| <https://racquetball.linh.vu/> | The site. |
| <https://vtlinh.github.io/racquetball-tracker/> | The old address. GitHub Pages redirects it to racquetball.linh.vu. |

## Deploys: GitHub Actions to GitHub Pages

`.github/workflows/pages.yml` (the `Publish` workflow) runs the tests and `npm run site` on every pull request and every push to `main`, and on `main` pushes `_site/` to the `gh-pages` branch. GitHub Pages serves that branch (repo Settings > Pages > Deploy from a branch: `gh-pages`, `/`).

- Pushes that only change `*.md`, `docs/`, or `.claude/` are skipped (`paths-ignore`).
- The workflow writes a `CNAME` file containing `racquetball.linh.vu` into `gh-pages` on every deploy (`cname:` on the deploy step). The branch is rebuilt from scratch each time (`force_orphan`), so without that line the custom domain would be dropped.
- It can also be started by hand (Actions > Publish > Run workflow).
- The repository is public, so GitHub Actions minutes are free.

To check a deploy: the `Publish` run is green, then the GitHub button on racquetball.linh.vu opens the pushed commit.

## DNS

`linh.vu` is registered at sav.com and its DNS is in Linh's Cloudflare account.

| Name | Type | Target | Proxy |
| --- | --- | --- | --- |
| `racquetball` | CNAME | `vtlinh.github.io` | DNS only (grey cloud) |

Keep it DNS only, so GitHub can issue and renew the HTTPS certificate for the domain. Turn on Settings > Pages > Enforce HTTPS once the certificate is issued.

## Keys limited to the site's host

Two browser-side keys in `index.html` only work from hosts they allow:

- `MAPS_KEY`, the Google Places key for restaurant closing times. Its HTTP referrer restrictions (Google Cloud console > APIs & Services > Credentials) must list `https://racquetball.linh.vu/*`. Without it the dinner dialog shows no closing times.
- The Font Awesome kit `a22be8527e`. If the kit limits domains (fontawesome.com > Kits > Settings), racquetball.linh.vu must be on its list, or the icons do not load.

## History

From 2026-12-06 to 2026-12-08 the site ran on a Cloudflare Worker. It moved back to GitHub Pages, and the Worker, its Workers Builds connection, and its custom domain were removed.
