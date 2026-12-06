---
name: update-hsr-data
description: Review California High-Speed Rail sources and update the HSR Watch data files. Use when asked to refresh the numbers, check for new Authority releases or reports, do the monthly review, or add a new source or feed to the site.
---

# Update HSR Watch data

You are updating a sourced fan tracker. Nothing on the site changes without a document
behind it. Read `CLAUDE.md` and `docs/updating.md` first; `docs/sources.md` is the full
source list.

## Procedure

1. Run `npm run check` (add `-- --since YYYY-MM-DD` to widen the window). Note every new
   Authority item, oversight report and milestone. Press items are context, not sources,
   unless no primary document exists.
2. Open the browser-only pages the report lists (hsr.ca.gov newsroom, board materials,
   Inspector General, BuildHSR). Use a web fetch or browser tool; `curl` and `fetch()` get
   a block page from those hosts, so never script them.
3. For each finding, map it to data files with the table in `docs/updating.md` step 2.
   Read the actual document before changing a number. Quote the Authority's rounding in
   `display` and keep the precise figure in `value`.
4. Add each new document to `data/sources.json` with a short stable id and a title that
   names the publisher and date. Cite it from every figure that relies on it.
5. Keep prose in step: `timeline.checklist` details and `corridor.sections` details repeat
   the counts in `metrics.counters`.
6. Add dated events to `timeline.recent` (newest first, about ten items) and adjust
   `timeline.upcoming` when a target moves. Mark Inspector General or LAO risk dates with
   `"risk": true`.
7. Set `site.dataReviewed` to today.
8. Run `npm run validate` and fix every error; read the warnings. Run `npm run build`
   and, if you can, `npm run dev` and look at the page.
9. Commit with a message naming the figures and the document, for example
   `Update structures to 74 from Dec 10 news release`. Open a pull request if asked; the
   preview workflow posts a link.

## When track laying starts

Change `metrics.track.laid`, `status`, `statusTone` to `active`, `headline` and `detail`
together, with the release as the source. The hero bar and the route diagram's zoomed band
update themselves. Add the milestone to `timeline.recent` and retire it from
`timeline.upcoming`.

## Adding a source or feed

- A citable document: `data/sources.json` only.
- A site or community worth checking by hand: `docs/sources.md`, in the right section,
  with the viewpoint labeled if it is advocacy or opinion.
- A feed that should appear on the site: test it with a plain `fetch()` first. If it works,
  add it to `FEEDS` in `scripts/fetch-feeds.mjs` (videos need a channel id and a title
  filter; news needs an outlet name or, for Google News, `filter: true`). Add it to the
  table in `docs/sources.md` marked "In use". If it only works in a browser, list it under
  the blocked sites instead; never add a fetch of hsr.ca.gov or buildhsr.com.
- A feed worth consulting during reviews but not showing on the site: add it to `GROUPS`
  in `scripts/check-sources.mjs`.

## Do not

- Change a number to match a news story when the Authority's own release says otherwise;
  cite the release and, if the story adds something, cite both.
- Edit `data/feeds.json` by hand, commit `dist/`, or rename existing source ids.
- Present advocacy or opinion as reporting. Label it.
