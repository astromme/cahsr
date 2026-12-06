// Fetches public feeds into data/feeds.json. No API keys needed. If a source fails,
// the previously saved items for it are kept.
//
//   bluesky  CHSRA's Bluesky posts (photos, milestones)
//   youtube  CHSRA's YouTube uploads (construction updates, board meetings)
//   videos   Independent YouTube channels that cover the project (see FEEDS.videos)
//   news     Press coverage, merged from Google News and a few outlets' HSR tag feeds
//
// hsr.ca.gov and buildhsr.com block non-browser clients, so nothing here fetches them;
// their news releases arrive through the Google News `site:hsr.ca.gov` query instead.
// docs/sources.md lists every feed that was verified to work and the ones that don't.
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const OUT = new URL('../data/feeds.json', import.meta.url);
const BSKY_ACTOR = 'cahsra.bsky.social';
const YT_CHANNEL = 'UCm37ESFs9ZKyPK4ge4LW6xg';
const UA = 'hsr-watch-feeds/1.0 (+https://github.com/astromme/cahsr)';
const DAYS = (n) => n * 86400000;

export const FEEDS = {
  // Independent channels. `match` keeps only videos about this project.
  videos: [
    { channel: 'Lucid Stew', id: 'UCqV3tN3k7n09j9hRpmlK0mQ', match: /california|cahsr|high.speed rail news|merced|bakersfield|fresno|central valley/i },
  ],
  // Press. Items from Google News must also match RELEVANT; the tag feeds are already scoped.
  news: [
    { outlet: null, url: 'https://news.google.com/rss/search?q=%22california+high-speed+rail%22+when:30d&hl=en-US&gl=US&ceid=US:en', filter: true },
    { outlet: 'Streetsblog California', url: 'https://cal.streetsblog.org/category/high-speed-rail/feed/' },
    { outlet: 'KVPR', url: 'https://www.kvpr.org/tags/high-speed-rail.rss' },
    { outlet: 'Fresnoland', url: 'https://fresnoland.org/tag/high-speed-rail/feed/' },
  ],
};
const RELEVANT = /california|cahsr|chsra|merced|bakersfield|fresno|central valley|bullet train|high.speed rail (authority|chair|ceo|board)|\bhsr\b/i;
const NEWS_WINDOW_DAYS = 45;
const NEWS_MAX = 24;

async function previous() {
  try { return JSON.parse(await readFile(OUT, 'utf8')); } catch { return {}; }
}

export async function get(url, accept = '*/*') {
  const res = await fetch(url, { headers: { accept, 'user-agent': UA }, signal: AbortSignal.timeout(30000) });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.text();
}

export function decode(s) {
  return String(s ?? '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(n))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&nbsp;/g, ' ').trim();
}

const tag = (xml, name) => {
  const m = xml.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`));
  return m ? decode(m[1]) : '';
};

// Minimal RSS 2.0 / Atom parser: enough for titles, links, dates and the outlet name.
export function parseFeed(xml) {
  const items = [...xml.matchAll(/<(item|entry)(?:\s[^>]*)?>([\s\S]*?)<\/\1>/g)].map(([, , e]) => {
    const atomLink = e.match(/<link[^>]*rel="alternate"[^>]*href="([^"]+)"/) || e.match(/<link[^>]*href="([^"]+)"/);
    const date = tag(e, 'pubDate') || tag(e, 'published') || tag(e, 'updated') || tag(e, 'dc:date');
    const d = new Date(date);
    return {
      title: tag(e, 'title'),
      url: tag(e, 'link') || (atomLink ? decode(atomLink[1]) : ''),
      date: Number.isNaN(d.getTime()) ? null : d.toISOString(),
      source: tag(e, 'source'),
    };
  });
  return items.filter((i) => i.title && i.url && i.date);
}

async function fetchBluesky() {
  const url = `https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?actor=${BSKY_ACTOR}&limit=40&filter=posts_no_replies`;
  const { feed } = JSON.parse(await get(url, 'application/json'));
  return feed
    .filter((f) => !f.reason) // skip reposts
    .map(({ post }) => {
      const rkey = post.uri.split('/').pop();
      const embed = post.embed || {};
      const media = embed.media || embed; // recordWithMedia wraps media
      const images = (media.images || []).map((i) => ({ thumb: i.thumb, full: i.fullsize, alt: i.alt || '' }));
      const video = media.$type === 'app.bsky.embed.video#view' ? { thumb: media.thumbnail, alt: media.alt || '' } : null;
      return {
        source: 'bluesky',
        date: post.record.createdAt,
        text: post.record.text,
        url: `https://bsky.app/profile/${BSKY_ACTOR}/post/${rkey}`,
        images,
        video,
      };
    });
}

async function youtubeChannel(channelId) {
  const xml = await get(`https://www.youtube.com/feeds/videos.xml?channel_id=${channelId}`);
  return [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map(([, e]) => {
    const id = e.match(/<yt:videoId>([^<]+)/)[1];
    return {
      source: 'youtube',
      id,
      title: decode(e.match(/<title>([^<]+)/)[1]),
      date: e.match(/<published>([^<]+)/)[1],
      url: `https://www.youtube.com/watch?v=${id}`,
      thumb: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
    };
  });
}

const fetchYouTube = () => youtubeChannel(YT_CHANNEL);

async function fetchVideos() {
  const all = [];
  for (const ch of FEEDS.videos) {
    const vids = await youtubeChannel(ch.id);
    all.push(...vids.filter((v) => ch.match.test(v.title)).map((v) => ({ ...v, channel: ch.channel })));
  }
  return all.sort((a, b) => b.date.localeCompare(a.date));
}

// Google News titles end in " - Outlet"; the <source> element names the outlet too.
function splitGoogleTitle(item) {
  if (item.source && item.title.endsWith(` - ${item.source}`)) {
    return { title: item.title.slice(0, -item.source.length - 3).trim(), outlet: item.source };
  }
  const m = item.title.match(/^(.*\S)\s+-\s+(.{2,60})$/);
  return { title: m ? m[1] : item.title, outlet: item.source || (m ? m[2] : '') };
}

const normalize = (t) => t.toLowerCase().replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();

async function fetchNews() {
  const since = Date.now() - DAYS(NEWS_WINDOW_DAYS);
  const items = [];
  const errors = [];
  for (const f of FEEDS.news) {
    try {
      for (const raw of parseFeed(await get(f.url, 'application/rss+xml, application/atom+xml, application/xml, text/xml'))) {
        if (new Date(raw.date).getTime() < since) continue;
        const { title, outlet } = f.outlet ? { title: raw.title, outlet: f.outlet } : splitGoogleTitle(raw);
        if (f.filter && !RELEVANT.test(title)) continue;
        items.push({ source: 'news', title, outlet, date: raw.date, url: raw.url });
      }
    } catch (err) {
      errors.push(`${f.outlet || 'Google News'}: ${err.message}`);
    }
  }
  if (!items.length) throw new Error(errors.join('; ') || 'no items');
  if (errors.length) console.warn(`news: partial (${errors.join('; ')})`);
  // Dedupe on title (the outlets' own feeds and Google News often carry the same story).
  const seen = new Set();
  return items
    .sort((a, b) => b.date.localeCompare(a.date))
    .filter((i) => { const k = normalize(i.title).slice(0, 60); if (seen.has(k)) return false; seen.add(k); return true; })
    .slice(0, NEWS_MAX);
}

const SOURCES = [['bluesky', fetchBluesky], ['youtube', fetchYouTube], ['videos', fetchVideos], ['news', fetchNews]];

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const prev = await previous();
  const out = { fetchedAt: new Date().toISOString() };
  for (const [key] of SOURCES) out[key] = prev[key] || [];
  let failures = 0;
  for (const [key, fn] of SOURCES) {
    try {
      out[key] = await fn();
      console.log(`${key}: ${out[key].length} items`);
    } catch (err) {
      failures++;
      console.warn(`${key}: fetch failed (${err.message}); keeping ${out[key].length} saved items`);
    }
  }
  await writeFile(OUT, JSON.stringify(out, null, 2) + '\n');
  if (failures === SOURCES.length && !prev.fetchedAt) process.exitCode = 1;
}
