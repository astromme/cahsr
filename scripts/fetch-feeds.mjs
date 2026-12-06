// Fetches CHSRA's public Bluesky posts and YouTube uploads into data/feeds.json.
// No API keys needed. If a source fails, the previously saved items are kept.
import { readFile, writeFile } from 'node:fs/promises';

const OUT = new URL('../data/feeds.json', import.meta.url);
const BSKY_ACTOR = 'cahsra.bsky.social';
const YT_CHANNEL = 'UCm37ESFs9ZKyPK4ge4LW6xg';

async function previous() {
  try { return JSON.parse(await readFile(OUT, 'utf8')); } catch { return {}; }
}

async function fetchBluesky() {
  const url = `https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?actor=${BSKY_ACTOR}&limit=40&filter=posts_no_replies`;
  const res = await fetch(url, { headers: { accept: 'application/json' } });
  if (!res.ok) throw new Error(`Bluesky HTTP ${res.status}`);
  const { feed } = await res.json();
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

function decode(s) {
  return s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
}

async function fetchYouTube() {
  const res = await fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${YT_CHANNEL}`);
  if (!res.ok) throw new Error(`YouTube HTTP ${res.status}`);
  const xml = await res.text();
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

const prev = await previous();
const out = { fetchedAt: new Date().toISOString(), bluesky: prev.bluesky || [], youtube: prev.youtube || [] };
let failures = 0;
for (const [key, fn] of [['bluesky', fetchBluesky], ['youtube', fetchYouTube]]) {
  try {
    out[key] = await fn();
    console.log(`${key}: ${out[key].length} items`);
  } catch (err) {
    failures++;
    console.warn(`${key}: fetch failed (${err.message}); keeping ${out[key].length} saved items`);
  }
}
await writeFile(OUT, JSON.stringify(out, null, 2) + '\n');
if (failures === 2 && !prev.fetchedAt) process.exitCode = 1;
