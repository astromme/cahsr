# Sources for HSR Watch

A catalog of places to check when updating the numbers in `data/`, and of feeds the
build can pull automatically. Everything here was checked on 2026-12-06; "feed" means a
URL that returned a parseable RSS/Atom/JSON document to a plain `fetch()` from a CI-style
environment (no browser, no login). Sites marked **browser only** render fine for a person
but block scripts, so they are for the monthly hand review, not for `fetch-feeds.mjs`.

How to use this file:

- **Monthly review** (the `asOf` numbers): walk the "Primary" section top to bottom.
- **Weekly skim** (timeline events, recent coverage): the press and community sections, or
  just the Google News query feed below.
- **Adding a source to the site**: give it an id in `data/sources.json` and cite it from the
  data file that uses it. Prefer a primary document (news release, board PDF, OIG report) over
  a news story about it; use the story when it adds reporting the document lacks.

## Feeds that work from CI

"In use" feeds are pulled by `scripts/fetch-feeds.mjs` (shown on the site) or read by
`scripts/check-sources.mjs` (the `npm run check` report). The rest are verified spares.

| Feed | What it carries | Status |
|---|---|---|
| `https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?actor=cahsra.bsky.social` | Authority's Bluesky posts (photos, milestones) | In use |
| `https://www.youtube.com/feeds/videos.xml?channel_id=UCm37ESFs9ZKyPK4ge4LW6xg` | Authority's YouTube uploads (construction updates, board meetings) | In use |
| `https://www.youtube.com/feeds/videos.xml?channel_id=UCqV3tN3k7n09j9hRpmlK0mQ` | Lucid Stew: monthly "Stew's High Speed Rail News" and CAHSR drone/explainer videos (latest Dec 3, 2026) | In use (independent videos) |
| `https://www.flickr.com/services/feeds/photos_public.gne?id=80264359@N08&format=rss2` | Authority's Flickr (`hsrcagov`) | Works, but last upload Sep 2019 |
| `https://news.google.com/rss/search?q=%22california+high-speed+rail%22&hl=en-US&gl=US&ceid=US:en` | Google News: all coverage mentioning the project | In use ("In the news"), with `+when:30d` |
| `https://news.google.com/rss/search?q=site:hsr.ca.gov&hl=en-US&gl=US&ceid=US:en` | Google News index of hsr.ca.gov pages (news releases appear within a day or so) | In use by `npm run check`; the only scriptable route to Authority releases |
| `https://www.kvpr.org/tags/high-speed-rail.rss` | KVPR (Valley Public Radio) HSR tag | In use ("In the news") |
| `https://fresnoland.org/tag/high-speed-rail/feed/` | Fresnoland HSR tag | In use ("In the news") |
| `https://cal.streetsblog.org/category/high-speed-rail/feed/` | Streetsblog California HSR category | In use ("In the news") |
| `https://cal.streetsblog.org/tag/high-speed-rail/feed/` | Streetsblog California HSR tag (fewer items) | Works |
| `https://calmatters.org/feed/` | CalMatters, all stories (tag feed redirects to HTML) | Works |
| `https://www.bakersfield.com/search/?f=rss&q=high-speed+rail` | Bakersfield Californian site search as RSS | Works |
| `https://hanfordsentinel.com/search/?f=rss&q=high-speed+rail` | Hanford Sentinel site search as RSS | Works |
| `https://www.yourcentralvalley.com/feed/` | KSEE/KGPE Fresno, all stories | Works (filter on "rail") |
| `https://abc30.com/feed/` | ABC30 Fresno, all stories | Works (filter on "rail") |
| `https://sfstandard.com/feed/` | SF Standard, all stories | Works |
| `https://www.latimes.com/california/rss2.0.xml` | LA Times California section | Works |
| `https://www.gov.ca.gov/feed/` | Governor's office releases | Works |
| `https://lao.ca.gov/laoapp/rss/LAORSSFeedNew.aspx?laofeed=11` | LAO transportation publications | Works |
| `https://www.auditor.ca.gov/rss` | California State Auditor reports | Works |
| `https://www.gao.gov/rss/reports.xml` | GAO reports (all topics) | Works |
| `https://www.hsrail.org/feed/` | High Speed Rail Alliance blog | Works |
| `https://calelectricrail.org/feed/` | Californians for Electric Rail blog | Works |
| `https://enotrans.org/feed/` | Eno Center for Transportation | Works |
| `https://www.trains.com/feed/` | Trains magazine | Works |
| `https://www.rtands.com/feed/` | Railway Track & Structures | Works |
| `https://www.constructiondive.com/feeds/news/` | Construction Dive | Works |
| `https://hn.algolia.com/api/v1/search_by_date?query=%22california%20high-speed%20rail%22&tags=story` | Hacker News submissions (JSON) | Works |
| `https://en.wikipedia.org/w/index.php?title=California_High-Speed_Rail&action=history&feed=atom` | Edit history of the Wikipedia article (a cheap "something changed" signal) | Works |

Blocked for scripts, fine in a browser: `hsr.ca.gov/feed/` and every other hsr.ca.gov
WordPress endpoint (feeds, sitemaps, `wp-json`), `buildhsr.com/feed/` (both sit behind
Imperva), reddit `.rss` URLs, SkyscraperPage, Railway Age, `transportation.gov` and
`railroads.dot.gov` RSS. The Bluesky public API also refuses `searchPosts` without a login,
so only per-account feeds are usable.

What works for a hand review from a desktop session (tested Dec 2026):

- **HTML pages** on hsr.ca.gov and buildhsr.com (newsroom, board schedule, Inspector General,
  federal grants, construction updates) load and read normally in a real browser, including
  the Claude desktop app's built-in browser.
- **PDFs** on hsr.ca.gov download instead of opening in that browser, so read them with an
  agent web fetch tool (WebFetch got the real PDF, not the Imperva page) and extract the text
  locally: `pdftotext` (poppler), or on a plain Mac a two-line Swift script run with
  `swift pdftext.swift file.pdf`:
  `import PDFKit` then
  `print(PDFDocument(url: URL(fileURLWithPath: CommandLine.arguments[1]))!.string ?? "")`.
- `curl` or `fetch()` with a browser user agent is still out: it is the same scripted access
  this file rules out, and agent sandboxes may refuse it.

## Primary: the Authority

All pages at hsr.ca.gov are browser only.

| Source | Use it for | Cadence |
|---|---|---|
| [Newsroom](https://hsr.ca.gov/communications-outreach/newsroom/) | Structure counts, guideway miles, jobs, contract awards. The headline numbers in `metrics.json` come from here. | Several releases a month |
| [Board meeting schedule and materials](https://hsr.ca.gov/about/board-of-directors/schedule/) | Agendas, staff memos, presentations (the trainset deck came from here), resolutions, minutes | Monthly board; Finance & Audit Committee the same week |
| [CEO reports](https://hsr.ca.gov/category/ceo-reports) | Monthly narrative of progress, procurement status, risks | Monthly, posted with the board packet |
| Finance & Audit Committee capital outlay reports (PDFs under `hsr.ca.gov/wp-content/uploads/<year>/<month>/FA-Capital-Outlay-Budget-and-Expenditures-Report-*.pdf`, linked from the board materials page) | Expenditures to date and by funding source, for `money.json` | Monthly |
| [Reports](https://hsr.ca.gov/communications-outreach/reports/) | Business plans (even years), Project Update Reports (odd years), construction fact sheets, Sustainability reports | Business plan draft Feb 1 / final May 1 of even years; PUR March 1 of odd years |
| [Federal grants](https://hsr.ca.gov/about/funding/federal-grants/) | The Authority's own tally of awarded, terminated and rescinded federal money | Updated when grants change |
| [Office of the Inspector General](https://hsr.ca.gov/about/office-of-the-inspector-general/) and [IG reports](https://hsr.ca.gov/about/inspector-general/) | Reviews of each plan, investigative reports, recommendation tracker, for `oig.json` | Several reports a year; a business-plan review each cycle |
| [Newsletters](https://hsr.ca.gov/communications-outreach/newsletters/) | "All Aboard" quarterly and regional newsletters; photo-heavy summaries | Quarterly |
| [BuildHSR](https://www.buildhsr.com/) | Construction-side site: [project pages](https://www.buildhsr.com/projects/) per structure, [construction updates](https://www.buildhsr.com/construction-updates/) (seasonal video and photo roundups, latest Winter 2026), [interactive map](https://www.buildhsr.com/map/), [closures and detours](https://www.buildhsr.com/closures-detours/), [construction packages](https://www.buildhsr.com/construction-packages/) | Updates roughly twice a year; closures weekly |

Official social accounts, from the site footer: [Bluesky](https://bsky.app/profile/cahsra.bsky.social) (in use),
[YouTube](https://www.youtube.com/CAHighSpeedRail) (in use), [X](https://twitter.com/cahsra),
[Instagram](https://www.instagram.com/cahsra/), [Facebook](https://www.facebook.com/CaliforniaHighSpeedRail/),
[LinkedIn](https://www.linkedin.com/company/california-high-speed-rail-authority),
[Flickr](https://www.flickr.com/photos/hsrcagov/) (dormant since 2019), TikTok (footer link only).

## State oversight and money

| Source | Use it for | Cadence |
|---|---|---|
| [Legislative Analyst's Office: Transportation](https://lao.ca.gov/Transportation) | Independent cost, funding-gap and oversight analysis; hearing handouts (`lao2026`, `laoOversight2026`) | Each budget cycle plus hearing handouts |
| [California State Auditor](https://www.auditor.ca.gov/) | Audits of the Authority (last major one 2018-108; earlier 2009-106, 2011-504) | Rare; watch the RSS |
| [Assembly Transportation Committee](https://atrn.assembly.ca.gov/) and [Senate Transportation Committee](https://stran.senate.ca.gov/) | Oversight hearings with background papers; the Senate reviews each draft business plan in April | A few hearings a year |
| [Digital Democracy (CalMatters)](https://calmatters.digitaldemocracy.org/) | Searchable transcripts and video of those hearings | Per hearing |
| [Governor's office](https://www.gov.ca.gov/) | Milestone announcements (railhead, CP 4), budget proposals | Occasional |
| [CalSTA press releases](https://calsta.ca.gov/press-releases) | Transportation agency statements, including on federal actions | Occasional |
| [California Transportation Commission: Prop 1A program](https://catc.ca.gov/programs/proposition-1a-high-speed-passenger-train-bond-program) | Semi-annual reports on the $950M connectivity share of the bond | Twice a year |
| [California Climate Investments: High-Speed Rail](https://caclimateinvestments.ca.gov/hsr) | Cap-and-invest dollars to the project, with profiles | Annual report plus profiles |
| [CARB cap-and-invest auction notices and reports](https://ww2.arb.ca.gov/our-work/programs/cap-and-trade-program/auction-information/auction-notices-and-reports) | Quarterly auction results (relevant to the $1B/yr appropriation and the old 25% share) | Quarterly |
| [Governor's Budget, item 2665](https://ebudget.ca.gov/) | The Authority's budget by fund source; search "2665" for the year | January proposal, May revision, June enactment |
| [Peer Review Group letters](https://stran.senate.ca.gov/) | The Prop 1A-mandated review group reports to the Legislature; letters are posted with committee materials | With each business plan |

## Federal

| Source | Use it for | Cadence |
|---|---|---|
| [USDOT briefing room](https://www.transportation.gov/briefing-room) | Secretary's statements, compliance review, terminations | Occasional |
| [FRA eLibrary](https://railroads.dot.gov/elibrary) | Grant agreements, amendments, termination letters (browser only) | Occasional |
| [USAspending.gov](https://www.usaspending.gov/) | Award-level obligations and outlays per grant (`usaspendingFsp`) | Monthly refresh |
| [GAO reports](https://www.gao.gov/) | Any new federal audit; last CAHSR-specific work was 2013 to 2015 | Rare |
| [Senate Commerce Committee](https://www.commerce.senate.gov/) and [House Transportation & Infrastructure](https://transportation.house.gov/) | Federal hearings and rescission language | Occasional |
| Congressional offices: [Rep. Kevin Kiley](https://kiley.house.gov/), [Rep. Vince Fong](https://fong.house.gov/) | The loudest critics in Congress; useful for the "what opponents are doing" side of the timeline | Frequent statements |

## Press

Statewide and national:

- [CalMatters](https://calmatters.org/tag/high-speed-rail/): the most consistent policy coverage; the "legislative goals" and OIG stories came from here.
- [Streetsblog California](https://cal.streetsblog.org/category/high-speed-rail/): pro-transit, frequent, good at board-meeting and hearing recaps.
- [Los Angeles Times](https://www.latimes.com/), [San Francisco Chronicle](https://www.sfchronicle.com/), [SF Standard](https://sfstandard.com/), [Politico California](https://www.politico.com/california), [LAist](https://laist.com/), [KPBS](https://www.kpbs.org/) (republishes CalMatters), [Newsweek](https://www.newsweek.com/) (frequent but often rewrites others' reporting), [CBS News California](https://www.cbsnews.com/sacramento/) (investigations on track and trainset procurement).

Central Valley (closest to the construction):

- [Fresno Bee](https://www.fresnobee.com/) (paywalled; many stories also syndicate to Yahoo, as with `fresnoBee`), [Fresnoland](https://fresnoland.org/tag/high-speed-rail/), [GV Wire](https://gvwire.com/), [KVPR](https://www.kvpr.org/tags/high-speed-rail), [ABC30](https://abc30.com/), [YourCentralValley / KSEE24](https://www.yourcentralvalley.com/), [KMPH](https://kmph.com/), [Bakersfield Californian](https://www.bakersfield.com/), [KGET 17](https://www.kget.com/), [23ABC Bakersfield](https://www.turnto23.com/), [Hanford Sentinel](https://hanfordsentinel.com/), [Visalia Times-Delta](https://www.visaliatimesdelta.com/), [Merced Sun-Star](https://www.mercedsunstar.com/), [Madera Tribune](https://www.maderatribune.com/).

Trade press (contract awards, procurement detail, industry reaction):

- [Progressive Railroading: high-speed rail](https://www.progressiverailroading.com/high_speed_rail/), [Railway Age](https://www.railwayage.com/), [Railway Track & Structures](https://www.rtands.com/), [Trains](https://www.trains.com/), [Mass Transit](https://www.masstransitmag.com/rail), [METRO Magazine](https://www.metro-magazine.com/), [International Railway Journal](https://www.railjournal.com/), [Railway Gazette](https://www.railwaygazette.com/), [Construction Dive](https://www.constructiondive.com/), [ENR California](https://www.enr.com/california), [The Bond Buyer](https://www.bondbuyer.com/) (financing and the P3).

## Analysis, advocacy and critics

Label the viewpoint when citing these.

| Source | Viewpoint | Use it for |
|---|---|---|
| [Eno Center for Transportation](https://enotrans.org/) | Nonpartisan | Cost-estimate timeline (`eno`), federal funding analysis |
| [Transbay Coalition](https://www.transbaycoalition.org/) and Move California | Pro | Legislative campaigns to speed the project; commentary in CalMatters |
| [Californians for Electric Rail](https://calelectricrail.org/blog/) | Pro | State rail funding frameworks, rebuttals to federal claims |
| [High Speed Rail Alliance](https://www.hsrail.org/) | Pro | National advocacy, federal bills |
| [US High Speed Rail Association](https://www.ushsr.com/) | Pro | Statements on funding and legislation |
| [Rail Passengers Association](https://www.railpassengers.org/) | Pro | Blog analysis of each business plan |
| [Reason Foundation](https://reason.org/topics/transportation/) | Critical | Long-running cost and ridership critiques (2008, 2013 due-diligence reports) |
| [California Policy Center](https://californiapolicycenter.org/) (Marc Joffe) | Critical | Funding-gap and governance analysis |
| [Independent Institute](https://www.independent.org/) | Critical | Commentary on management and spending |

## Community and independent trackers

| Source | What it is | Notes |
|---|---|---|
| [r/cahsr](https://www.reddit.com/r/cahsr/) | Subreddit dedicated to the project: board-meeting threads, construction photos, drone videos, news links | Best single place to catch things early. Reddit blocks non-browser clients, so read it by hand |
| [r/highspeedrail](https://www.reddit.com/r/highspeedrail/) and [r/transit](https://www.reddit.com/r/transit/) | Broader communities; CAHSR threads are frequent | Same access caveat |
| [SkyscraperPage California HSR thread](https://skyscraperpage.com/forum/showthread.php?p=10570297) | One long thread in the Transportation forum, running since 2010, mostly news links with discussion | Cloudflare-gated; browser only |
| [Lucid Stew (YouTube)](https://www.youtube.com/@LucidStew) | Monthly US HSR news roundup plus CAHSR site visits, drone footage and renders; actively covering CAHSR as of Dec 2026 | Feed works (see table above) |
| [Alan Fisher / Armchair Urbanist (YouTube)](https://www.youtube.com/@alanthefisher) | Explainers and commentary, pro-project | Occasional CAHSR videos |
| Wolficorn (Bryan Keith) | Flew the full 119 miles in Aug 2024 and filmed it; see [Streetsblog's write-up](https://cal.streetsblog.org/2024/09/03/pilot-videographer-flies-over-high-speed-rail-construction) | One-off, not a feed |
| [Hacker News](https://hn.algolia.com/?q=%22california%20high-speed%20rail%22) | Tech-audience reaction to major stories | JSON API works |
| Bluesky accounts that post about the project | [Transbay Coalition](https://bsky.app/profile/transbaycoalition.bsky.social), [CalMatters](https://bsky.app/profile/calmatters.org), [Caltrain](https://bsky.app/profile/caltrain.com), [Rail Passengers Association](https://bsky.app/profile/railpassengers.org), [Fresnoland](https://bsky.app/profile/fresnoland.bsky.social), [GV Wire](https://bsky.app/profile/gvwire.bsky.social), [Fresno Bee](https://bsky.app/profile/fresnobee.com) | Each has a public `getAuthorFeed`; filter on "rail" |

## Reference

- [Wikipedia: California High-Speed Rail](https://en.wikipedia.org/wiki/California_High-Speed_Rail) and [Construction of California High-Speed Rail](https://en.wikipedia.org/wiki/Construction_of_California_High-Speed_Rail): well-cited history; the edit-history Atom feed above is a handy change signal.
- [hudson.tube](https://hudson.tube/): the fan-tracker format this site borrows.
- Related projects that affect the schedule story: [Caltrain](https://www.caltrain.com/) (electrified bookend), [Brightline West](https://www.brightlinewest.com/) and the High Desert Corridor Joint Powers Agency (Palmdale connection; the Authority signed an MOU with it in July 2026), [Link US](https://www.metro.net/projects/link-us/) at LA Union Station.

## Gaps worth filling

- No one publishes a machine-readable structure or track-mile count. Those stay hand-entered from news releases and the construction-update videos.
- The Authority's own RSS exists but is unreachable to scripts; if that changes, swap the Google News `site:hsr.ca.gov` query for it.
- Reddit's `.rss` endpoints may work from GitHub Actions with a descriptive User-Agent even though they refuse here; worth a try before giving up on r/cahsr as a feed.
