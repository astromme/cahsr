# How track will be laid: research notes

What is publicly known (as of 2026-12-06) about how mainline track goes down on the
119-mile Central Valley segment, so the next person does not have to repeat the search.
Source ids in `code` are in `data/sources.json`.

## Short answer

Not strictly linear end to end. Track starts at the south end, nearest the Wasco railhead,
and the general direction is north. But the track and systems contract is phased so each
section gets track as soon as its civil work is finished, so later sections may be done
out of order.

## What the sources say

**Staging.** One railhead: the 150-acre Southern Railhead near Wasco, with about 10 miles
of temporary siding and storage track built with BNSF and tied into the national freight
network. Rail, ties and ballast arrive by freight train, are stored there, and go out to the
work sites. Railhead track was complete by late Jan 2026. (`railheadFactsheet`, `railhead`)

**Direction.** "Track work will begin in the Shafter-Wasco area and move northward along a
119-mile stretch to the Fresno-Madera area." (`fresnoBeeTrack`, Apr 10, 2026; secondary)

**Phasing.** The $3.5B not-to-exceed contract (HSR25-89, KSWH JV: Kiewit, Stacy and
Witbeck, Herzog) was approved Jun 1, 2026. The Authority's release says its "phased
structure allows track and systems work to begin as soon as civil construction is completed
in each segment," and the contract carries options for the Merced and Bakersfield
extensions. (`trackSystems`; the hsr.ca.gov page returns empty to scripts, but the same text
is on the Kiewit and USHSR newsrooms.) Each later work package needs its own notice to
proceed from the board.

**First work packages** (approved Jun 1, 2026, about $378.9M in all; `trackPkg2`, a
secondary report on the board materials):

| Package | Value | Scope | Targets |
|---|---|---|---|
| 1B | $118.1M | Design development, estimating, preconstruction program management | — |
| 2 | $260.8M | Civil, track and overhead contact system within Construction Package 4 | Track laying starts on or before Nov 30, 2026; track complete Jun 14, 2027; OCS complete Oct 18, 2027 |

Construction Package 4 is the ~22 miles from Poplar Ave (Shafter) to the Kern–Tulare county
line, the civil package nearest the railhead, and its civil work is complete (`cp4`).

**Incentive.** The draft agreement offered $225,000 per mile laid on or before Dec 1, 2026,
capped at $5M, "subject to discussion and revision." The Fresno Bee also wrote "or 60 miles",
which does not square with $5M at $225K a mile (about 22 miles). Treat the cap in miles as
unconfirmed. (`fresnoBeeTrack`)

**Materials.** Separate state-funded procurements, about $507M, for long-welded rail,
concrete ties, ballast, fiber optic cable and overhead catenary poles. The board set this up in
Aug 2025 ([KTLA](https://www.yahoo.com/news/articles/california-high-speed-rail-announces-233946966.html),
not cited on the site), and `railheadFactsheet` lists the bids.

## Not found anywhere

- Track form: ballast is being bought, which points to ballasted track, but no source
  says outright that the line is ballasted rather than slab.
- Equipment: no mention of a track-laying machine or new-track construction train.
- Rate: no miles-per-month or miles-per-year figure.
- A second railhead further north.
- Which sections come after Package 2, and in what order.
- Confirmation that track went down by the Nov 30, 2026 target. As of early Dec 2026 the
  latest is the board chair's "by end of 2026" (`fresnoBee`).

## Where to look next

- The Jun 1, 2026 board meeting agenda item and presentation for HSR25-89 (hsr.ca.gov board
  materials, browser only). This is the primary document behind `trackPkg2` and should replace
  it as the citation once read.
- Later board meetings, for notices to proceed on further packages.
- BuildHSR construction-update videos and the Authority's Bluesky for the first-track event.
- Railway Track & Structures (`rtands.com/feed/` works from scripts) for method and equipment.

## Pages that did not work from a script

- `hsr.ca.gov` news releases: HTTP 200 with an empty body (Imperva). The PDF fact sheet
  under `/wp-content/uploads/` did download.
- railjournal.com and planetizen.com: HTTP 403.
- Metro Magazine and ENR pages carry AI-generated summary boxes; don't cite those parts.
