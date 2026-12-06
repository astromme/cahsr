# Updating the site

The feeds refresh themselves daily. The figures do not: someone, human or agent, reads the
Authority's latest releases and reports and edits `data/`. This is the procedure. It takes
about half an hour when nothing big has happened and an hour or two after a business plan or
Inspector General report.

## 1. See what changed

```bash
npm run check
```

This lists every item newer than `site.dataReviewed` across the feeds that work from a
script, grouped into Authority, oversight, press and community, and prints each hand-entered
figure with its age. It ends with the pages that only render in a browser; open them:

- [Newsroom](https://hsr.ca.gov/communications-outreach/newsroom/): news releases. Most
  figures come from here.
- [Board materials](https://hsr.ca.gov/about/board-of-directors/schedule/): the month's
  CEO report, the Finance & Audit Committee capital outlay PDF, presentations.
- [Inspector General reports](https://hsr.ca.gov/about/inspector-general/).
- [BuildHSR construction updates](https://www.buildhsr.com/construction-updates/) for the
  seasonal video roundups.
- [r/cahsr](https://www.reddit.com/r/cahsr/) for anything the feeds missed.

`npm run check -- --since 2026-10-01` widens the window; `--markdown` formats the report
for an issue or pull request.

## 2. Decide what each item changes

| You found | Edit |
|---|---|
| News release with structure, guideway or jobs counts | `metrics.counters` (value, display, note, asOf, sources); the matching prose in `timeline.checklist` and `corridor.sections`; add to `timeline.recent` |
| First track laid, or more track miles | `metrics.track`: `laid`, `status`, `statusTone` (`active`), `headline`, `detail`, `asOf`, `sources`; `corridor.focus` draws the laid miles from the railhead automatically; the track work packages in `packages.json` and `timeline.upcoming`; background in `docs/track-installation.md` |
| Contract awarded, completed or re-scoped | `packages.packages` (status, statusLabel, contractor, value); `corridor.sections` stage if a section moves from `procuring` to `construction`; `timeline.recent` |
| Monthly capital outlay report | `money.spent` (value, display, asOf) |
| Business plan (draft Feb, final May, even years) or Project Update Report (Mar, odd years) | `schedule.points` (new row), `money.segmentCost`, `money.phase1`, `metrics.service`, `timeline.upcoming`, `timeline.checklist` dates |
| Inspector General review or report | `oig.json` wholesale: `intro`, `asOf`, `findings` (3 to 5, tones `critical`/`serious`/`warning`), `sources`; `metrics.service.risk` if the worst-case date moved |
| LAO handout or report | `money.gap` (bars and note), `money.sourcesOfFunds` details |
| Federal grant action, lawsuit, legislation | `money.federal.events` (kind `award`, `cut` or `info`), `money.sourcesOfFunds`, `timeline.recent` |
| Leadership change, station decision, environmental clearance | `timeline.recent`; `corridor.sections` detail if a section's status text changes |
| New independent tracker or feed | `docs/sources.md`, and `FEEDS` in `scripts/fetch-feeds.mjs` if it should appear on the site |

Rules of thumb:

- Round the way the Authority does and show the rounding in `display` (`70+`, `~$15.9B`),
  keeping the exact figure in `value`.
- `asOf` is the date of the document, not the day you edited.
- `timeline.recent` stays newest first; keep about ten items and drop the oldest.
- `timeline.upcoming` is for dated expectations with a source behind them. Mark Inspector
  General or LAO risk dates with `"risk": true`.
- Do not edit `data/feeds.json`; it is overwritten by `npm run fetch`.

## 3. Add the source

Each new document gets an entry in `data/sources.json`:

```json
"dec10": {
  "title": "CHSRA news release: first mile of track laid (Dec 10, 2026)",
  "url": "https://hsr.ca.gov/2026/12/10/..."
}
```

Ids are short, lowercase, stable: a date for news releases (`dec10`), a name for documents
(`bp2026`, `oig2026`, `lao2026`). Titles start with who published it and end with the date.
For a PDF, link the PDF. For a secondary source, say so in the title (`Fresno Bee (via
Yahoo): ...`). Every id must be cited from at least one data file, or the validator warns.

## 4. Check and build

```bash
npm run validate
npm run build
```

The validator fails on unknown source ids, malformed or future `asOf` dates, counters above
their totals, unknown status or tone values, a laid track count with a `pending` tone,
unsorted `timeline.recent`, and funding-gap parts that do not add up. It warns on stale
figures (120 days), an old `dataReviewed` (45 days), uncited sources and structure counts
that disagree between files.

Then set `site.dataReviewed` to today, run `npm run dev`, and look at the page: the hero,
the counters, the route diagram tooltips, the money chart and the sidebar.

## 5. Commit

One commit per review, with a message that says what changed and from which document:

```
Update structures to 74 and jobs to 21,500 from Dec 10 news release
```

Open a pull request; the preview workflow posts a link to the built site. Merging to
`main` deploys.

## Calendar

| When | Expect |
|---|---|
| Monthly, board week (usually the third or fourth Thursday) | CEO report, capital outlay report, construction update slides, sometimes a news release |
| Several times a month | News releases on structures, contracts, events |
| February 1, even years | Draft business plan; LAO and Inspector General reviews follow by late April; Senate Transportation hearing in April |
| May 1, even years | Final business plan |
| March 1, odd years | Project Update Report, with Inspector General and LAO reviews |
| Quarterly | "All Aboard" newsletter; cap-and-invest auction results |
| January and May | Governor's budget and May Revision (item 2665) |
| Seasonally | BuildHSR construction update video with counts |
