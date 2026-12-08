# HSR Watch: notes for agents

An unofficial fan site tracking California High-Speed Rail. Static HTML built by
`scripts/build.mjs` from the JSON in `data/`. No dependencies, Node 20+.

## The one rule

Every number on the site has an `asOf` date and a `sources` list of ids from
`data/sources.json`, and the build fails on an unknown id. Never change a figure without
a source you have actually read. Prefer the primary document (Authority news release,
board PDF, Inspector General report, LAO handout) over a news story about it. If a figure
is from a secondary source, say so in the source title, like the `fresnoBee` entry.

## Leave notes as you go

Research is slow and the next agent starts from nothing, so write down what you learn in the
same commit as the data change:

- **Every source you read and might cite** goes in `data/sources.json`, even if only one
  figure uses it. Mark secondary sources in the title. A source listed but not yet cited is
  fine (it shows on the About page).
- **New feeds, blocked sites and dead ends** go in `docs/sources.md`: what works from a
  script, what needs a browser, what returned 403 or an empty page.
- **Topic research** (how something works, what is still unknown, where to look next) goes
  in a note under `docs/`, like `docs/track-installation.md`. Extend the existing note for a
  topic rather than starting a new one; add a pointer here and in `docs/updating.md` when you
  create one.
- **Update notes when facts change.** If a target date passes, a gap gets filled or a
  secondary source is replaced by the primary document, edit the note and its "as of" date
  rather than appending a contradiction.
- Record what you could not confirm, not just what you found, so nobody repeats the search.

## Commands

```bash
npm run check      # what's new since the last review, and how old each figure is
npm run fetch      # refresh data/feeds.json (Bluesky, YouTube, independent videos, news)
npm run validate   # consistency checks on data/*.json; run before every commit
npm run build      # build dist/
npm run dev        # build and serve at http://localhost:4321
```

## Where things live

| File | What it holds | Changes when |
|---|---|---|
| `data/metrics.json` | Track miles (the headline), structures, guideway, trainsets, jobs, service year | Authority news release or construction update |
| `data/timeline.json` | "What's left" checklist, upcoming milestones, recent events | Any dated milestone; keep `recent` newest first |
| `data/money.json` | Spent to date, cost estimates, funding gap, funding sources, federal events | Capital outlay report (monthly), business plan, LAO, federal actions |
| `data/oig.json` | Inspector General findings | New OIG review (usually with each business plan or update report) |
| `data/schedule.json` | First-service year promised in each plan | New business plan (even years) or project update report (odd years) |
| `data/packages.json` | Contracts table | Contract award, completion, procurement change |
| `data/corridor.json` | Route sections, stages, stations, 119-mile zoom | Section changes stage; extension construction starts |
| `data/sources.json` | Every citable source, by id | Whenever you cite something new |
| `data/site.json` | Name, repo, `dataReviewed` | Bump `dataReviewed` after each full review |
| `data/feeds.json` | Fetched automatically; do not edit by hand | `npm run fetch`, and daily in CI |

`docs/updating.md` is the step-by-step playbook. `docs/track-installation.md` holds what is
known about how and where track will be laid, and what is still unknown; extend it rather
than searching from scratch. `docs/sources.md` lists every source,
official and otherwise, with the feeds that work from scripts and the sites that do not.

## Things that bite

- hsr.ca.gov and buildhsr.com block scripts (Imperva). Read them in a browser. Never add a
  fetch of them to `scripts/`; the Google News `site:hsr.ca.gov` query is the scriptable
  substitute and `npm run check` already uses it.
- When track laying starts: `metrics.track.laid`, `status`, `statusTone` (`pending` to
  `active`) and `headline` all change together; the hero bar and the route diagram follow.
  `npm run validate` catches a laid count with a stale tone.
- Structure counts appear in prose too (`timeline.checklist`, `corridor.sections`). Keep
  them in step with `metrics.counters`; the validator warns when they drift.
- The home page has no Inspector General card; `data/oig.json` is still validated, and
  `oig2026` is cited by the cost ladder, the cash runway and the schedule chart.
- Source ids are short and stable (`nov12`, `bp2026`, `oig2026`). Do not rename them.
- The repository uses SHA-256 git objects; the workflows clone with plain git for that
  reason. Keep that when editing `.github/workflows/`.
- Deploy is from `main` to the `gh-pages` branch; pull requests get a preview at
  `/pr-preview/pr-<n>/`. Do not commit `dist/`.

## Tone

Neutral and sourced. Summarize Inspector General and LAO findings as written; link the
Authority's response when there is one. Mark opinion and advocacy sources as such
(see the viewpoint column in `docs/sources.md`). This site is not affiliated with the
Authority and should never read as if it were.
