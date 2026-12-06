// What has happened since the data was last reviewed? Pulls the feeds that work from a
// script (see docs/sources.md), lists items newer than site.dataReviewed, and prints the
// hand-entered figures with their ages. Nothing is written; this is the first step of the
// monthly update described in docs/updating.md.
//
//   node scripts/check-sources.mjs                 # since site.dataReviewed
//   node scripts/check-sources.mjs --since 2026-11-01
//   node scripts/check-sources.mjs --markdown      # for an issue or PR body
//   node scripts/check-sources.mjs --json
import { readFile } from 'node:fs/promises';
import { get, parseFeed, decode } from './fetch-feeds.mjs';

const root = new URL('../', import.meta.url);
const load = async (name) => JSON.parse(await readFile(new URL(`data/${name}.json`, root), 'utf8'));
const [site, metrics, money, oig, timeline] = await Promise.all([load('site'), load('metrics'), load('money'), load('oig'), load('timeline')]);

const args = process.argv.slice(2);
const flag = (f) => args.includes(f);
const sinceArg = args[args.indexOf('--since') + 1];
const since = args.includes('--since') && /^\d{4}-\d{2}-\d{2}$/.test(sinceArg || '') ? sinceArg : site.dataReviewed;
const sinceMs = Date.parse(since);
const today = new Date().toISOString().slice(0, 10);
const daysAgo = (iso) => Math.round((Date.parse(today) - Date.parse(iso.slice(0, 10))) / 86400000);

// Feeds grouped by how they should be read. `relevant` filters general feeds down to this project.
const PROJECT = /high.speed rail|hsr|bullet train|cahsr|chsra/i;
const GROUPS = [
  {
    name: 'Authority (official)',
    hint: 'Primary documents. Any news release here usually changes metrics.json and timeline.recent.',
    feeds: [
      { label: 'hsr.ca.gov pages indexed by Google News', url: 'https://news.google.com/rss/search?q=site:hsr.ca.gov&hl=en-US&gl=US&ceid=US:en', google: true, relevant: /release|report|plan|board|update|complete|award|contract/i },
      { label: 'CHSRA YouTube', url: 'https://www.youtube.com/feeds/videos.xml?channel_id=UCm37ESFs9ZKyPK4ge4LW6xg' },
      { label: 'CHSRA Bluesky', bluesky: 'cahsra.bsky.social' },
    ],
  },
  {
    name: 'Oversight and state government',
    hint: 'LAO, State Auditor and Governor items change money.json, oig.json, schedule.json.',
    feeds: [
      { label: 'Legislative Analyst\'s Office: transportation', url: 'https://lao.ca.gov/laoapp/rss/LAORSSFeedNew.aspx?laofeed=11', relevant: PROJECT },
      { label: 'California State Auditor', url: 'https://www.auditor.ca.gov/rss', relevant: PROJECT },
      { label: 'Governor\'s office', url: 'https://www.gov.ca.gov/feed/', relevant: PROJECT },
      { label: 'GAO reports', url: 'https://www.gao.gov/rss/reports.xml', relevant: /high.speed|california.*rail|intercity passenger rail/i },
    ],
  },
  {
    name: 'Press',
    hint: 'Context for timeline.recent; cite the underlying document when there is one.',
    feeds: [
      { label: 'Google News', url: `https://news.google.com/rss/search?q=%22california+high-speed+rail%22&hl=en-US&gl=US&ceid=US:en`, google: true },
      { label: 'CalMatters', url: 'https://calmatters.org/feed/', relevant: PROJECT },
      { label: 'Streetsblog California', url: 'https://cal.streetsblog.org/category/high-speed-rail/feed/' },
      { label: 'KVPR', url: 'https://www.kvpr.org/tags/high-speed-rail.rss' },
      { label: 'Fresnoland', url: 'https://fresnoland.org/tag/high-speed-rail/feed/' },
      { label: 'Bakersfield Californian', url: 'https://www.bakersfield.com/search/?f=rss&q=high-speed+rail' },
      { label: 'Hanford Sentinel', url: 'https://hanfordsentinel.com/search/?f=rss&q=high-speed+rail' },
      { label: 'Railway Track & Structures', url: 'https://www.rtands.com/feed/', relevant: /california|chsra/i },
      { label: 'Trains', url: 'https://www.trains.com/feed/', relevant: /california high|chsra|california.*high-speed/i },
    ],
  },
  {
    name: 'Analysis, advocacy and community',
    hint: 'Viewpoints, not primary sources. Useful for spotting stories the press missed.',
    feeds: [
      { label: 'Lucid Stew (YouTube)', url: 'https://www.youtube.com/feeds/videos.xml?channel_id=UCqV3tN3k7n09j9hRpmlK0mQ', relevant: /california|cahsr|high speed rail news/i },
      { label: 'Eno Center', url: 'https://enotrans.org/feed/', relevant: PROJECT },
      { label: 'High Speed Rail Alliance', url: 'https://www.hsrail.org/feed/', relevant: /california/i },
      { label: 'Californians for Electric Rail', url: 'https://calelectricrail.org/feed/', relevant: PROJECT },
      { label: 'Hacker News', hn: true },
      { label: 'Wikipedia article edits', url: 'https://en.wikipedia.org/w/index.php?title=California_High-Speed_Rail&action=history&feed=atom' },
    ],
  },
];

// Pages that only render in a browser. Always worth opening by hand.
const MANUAL = [
  ['Newsroom', 'https://hsr.ca.gov/communications-outreach/newsroom/', 'structure and guideway counts, jobs, contract awards'],
  ['Board materials', 'https://hsr.ca.gov/about/board-of-directors/schedule/', 'CEO report, Finance & Audit capital outlay PDF, presentations'],
  ['Inspector General', 'https://hsr.ca.gov/about/inspector-general/', 'new reviews and investigative reports'],
  ['Federal grants', 'https://hsr.ca.gov/about/funding/federal-grants/', 'awarded / terminated totals'],
  ['BuildHSR construction updates', 'https://www.buildhsr.com/construction-updates/', 'seasonal video roundups with counts'],
  ['r/cahsr', 'https://www.reddit.com/r/cahsr/', 'early sightings, drone footage, board-meeting threads'],
];

async function readFeed(f) {
  if (f.bluesky) {
    const { feed } = JSON.parse(await get(`https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?actor=${f.bluesky}&limit=40&filter=posts_no_replies`, 'application/json'));
    return feed.filter((x) => !x.reason).map(({ post }) => ({
      title: post.record.text.replace(/\s+/g, ' ').slice(0, 140), date: post.record.createdAt,
      url: `https://bsky.app/profile/${f.bluesky}/post/${post.uri.split('/').pop()}`,
    }));
  }
  if (f.hn) {
    const { hits } = JSON.parse(await get('https://hn.algolia.com/api/v1/search_by_date?query=%22california%20high-speed%20rail%22&tags=story&hitsPerPage=20', 'application/json'));
    return hits.map((h) => ({ title: `${h.title} (${h.points} points)`, date: h.created_at, url: h.url || `https://news.ycombinator.com/item?id=${h.objectID}` }));
  }
  const items = parseFeed(await get(f.url, 'application/rss+xml, application/atom+xml, application/xml, text/xml'));
  return items.map((i) => {
    if (f.google) {
      const outlet = i.source || '';
      const title = outlet && i.title.endsWith(` - ${outlet}`) ? i.title.slice(0, -outlet.length - 3) : i.title;
      return { ...i, title: outlet ? `${title} (${outlet})` : title };
    }
    return i;
  });
}

const results = [];
for (const g of GROUPS) {
  const group = { name: g.name, hint: g.hint, feeds: [] };
  await Promise.all(g.feeds.map(async (f) => {
    const entry = { label: f.label, items: [], error: null };
    try {
      const items = await readFeed(f);
      entry.items = items
        .filter((i) => i.date && Date.parse(i.date) >= sinceMs)
        .filter((i) => !f.relevant || f.relevant.test(i.title))
        .sort((a, b) => b.date.localeCompare(a.date))
        .map((i) => ({ date: i.date.slice(0, 10), title: decode(i.title), url: i.url }));
    } catch (e) { entry.error = e.message; }
    group.feeds.push(entry);
  }));
  group.feeds.sort((a, b) => g.feeds.findIndex((f) => f.label === a.label) - g.feeds.findIndex((f) => f.label === b.label));
  results.push(group);
}

// The hand-entered figures and when they were last confirmed.
const figures = [
  ['metrics.track.laid', `${metrics.track.laid} of ${metrics.track.total} ${metrics.track.unit}`, metrics.track.asOf],
  ...metrics.counters.map((c) => [`metrics.counters.${c.id}`, c.display + (c.ofDisplay ? ` of ${c.ofDisplay}` : ''), c.asOf]),
  ['money.spent', money.spent.display, money.spent.asOf],
  ['oig (findings)', oig.title, oig.asOf],
  ['timeline.recent (newest)', timeline.recent[0]?.label, timeline.recent[0]?.date],
  ['site.dataReviewed', 'last full review', site.dataReviewed],
];
const nextUp = timeline.upcoming.slice(0, 3);

if (flag('--json')) {
  console.log(JSON.stringify({ since, today, figures, results, manual: MANUAL }, null, 2));
  process.exit(0);
}

const md = flag('--markdown');
const h = (s) => console.log(md ? `\n## ${s}\n` : `\n${s}\n${'-'.repeat(s.length)}`);
const li = (s) => console.log(md ? `- ${s}` : `  ${s}`);
const sub = (s) => console.log(md ? `  - ${s}` : `    ${s}`);
const link = (t, u) => (md ? `[${t}](${u})` : `${t}\n      ${u}`);

console.log(md ? `# Source check: ${since} to ${today}` : `Source check: items since ${since} (data last reviewed ${site.dataReviewed})`);

h('Figures on the site and their age');
for (const [key, val, asOf] of figures) li(`${md ? `\`${key}\`` : key.padEnd(32)} ${val} ${md ? '·' : ''} as of ${asOf} (${daysAgo(asOf)} days ago)`);
if (nextUp.length) { console.log(md ? '\nNext expected milestones:' : '\n  Next expected milestones:'); for (const u of nextUp) li(`${u.date}: ${u.label}`); }

let total = 0;
for (const g of results) {
  h(g.name);
  console.log(md ? `_${g.hint}_\n` : `  ${g.hint}\n`);
  for (const f of g.feeds) {
    if (f.error) { li(`${f.label}: could not fetch (${f.error})`); continue; }
    if (!f.items.length) { li(`${f.label}: nothing new`); continue; }
    total += f.items.length;
    li(`${md ? `**${f.label}**` : f.label} (${f.items.length})`);
    for (const i of f.items.slice(0, 12)) sub(`${i.date} ${link(i.title, i.url)}`);
    if (f.items.length > 12) sub(`… ${f.items.length - 12} more`);
  }
}

h('Open by hand (these sites block scripts)');
for (const [name, url, why] of MANUAL) li(`${link(name, url)}${md ? '' : '\n     '} · ${why}`);

h('Next');
li(`${total} new item(s) across the feeds. Follow docs/updating.md: update the affected data/*.json, add sources, bump site.dataReviewed to ${today}, then run npm run validate && npm run build.`);
