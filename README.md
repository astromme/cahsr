# HSR Watch

An unofficial fan site tracking the progress of **California High-Speed Rail**: track laid, structures built, money, Inspector General warnings, schedule history and the latest photos and videos. Every number links to its source.

Inspired by [hudson.tube](https://hudson.tube/).

![HSR Watch on desktop](docs/preview-desktop.png)

## How it works

- A static site with no dependencies, built by `scripts/build.mjs` from the JSON files in `data/`.
- `scripts/fetch-feeds.mjs` pulls CHSRA's public Bluesky posts and YouTube uploads, videos from independent channels that follow the project, and press headlines (Google News plus the high-speed rail feeds of Streetsblog California, KVPR and Fresnoland) into `data/feeds.json`. No API keys. If a source is down, the last saved copy is kept.
- `scripts/check-sources.mjs` reports what the feeds have seen since the data was last reviewed, and `scripts/validate.mjs` checks `data/` for broken source ids, bad dates and figures that disagree. Both run in CI.
- `.github/workflows/deploy.yml` refreshes the feeds, rebuilds and publishes to the `gh-pages` branch on every push to `main` and once a day.
- `.github/workflows/preview.yml` builds every pull request to `gh-pages:/pr-preview/pr-<number>/` and comments the link on the PR; the preview is removed when the PR closes.
- GitHub Pages setting: **Settings → Pages → Source: Deploy from a branch → `gh-pages` / (root)**.

```bash
npm run check     # what's new since the last review, and how old each figure is
npm run fetch     # refresh the feeds
npm run validate  # check data/ before committing
npm run dev       # build and serve at http://localhost:4321
```

## Updating the numbers

Construction counts, costs and milestones are entered by hand; check CHSRA's news releases and monthly board reports, usually once a month. Each figure has an `asOf` date and `sources` (ids from `data/sources.json`). The step-by-step procedure, including which file each kind of news changes, is in [docs/updating.md](docs/updating.md). Agents get the same instructions from `CLAUDE.md` and the `update-hsr-data` skill.

| File | What's in it |
|---|---|
| `data/metrics.json` | Track miles laid (the headline), structures, guideway, trainsets, jobs, service target |
| `data/corridor.json` | Route sections and their stage, stations, and the 119-mile zoom |
| `data/timeline.json` | "What's left" checklist, upcoming milestones, recent events |
| `data/money.json` | Spending, cost estimates, funding gap, funding sources, federal grants |
| `data/oig.json` | Inspector General findings |
| `data/schedule.json` | First-service date promised in each plan |
| `data/packages.json` | Contracts table |
| `data/sources.json` | Every source, by id |
| `data/site.json` | Site name, repo link, and the date the data was last reviewed |

When track laying starts, update `metrics.json` → `track.laid`, `status`, `statusTone` (`pending` → `active`) and `headline`; the hero bar and the route diagram fill in automatically.

Good places to check:

- CHSRA news releases: https://hsr.ca.gov/communications-outreach/newsroom/
- Board meetings and CEO reports: https://hsr.ca.gov/about/board-of-directors/
- Office of the Inspector General: https://hsr.ca.gov/about/office-of-the-inspector-general/
- Legislative Analyst's Office: https://lao.ca.gov/Transportation

The full list of official, press, oversight and community sources, with the RSS/JSON feeds that work from CI, is in [docs/sources.md](docs/sources.md). A monthly workflow (`.github/workflows/source-check.yml`) opens an issue with everything the feeds saw since the last review.

## Not official

Not affiliated with the California High-Speed Rail Authority. Photos and videos are the Authority's, shown with credit.
