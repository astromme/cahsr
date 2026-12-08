// Builds the static site into dist/ from data/*.json. No dependencies.
import { readFile, writeFile, mkdir, cp, rm } from 'node:fs/promises';
import * as gfx from './graphics.mjs';

const root = new URL('../', import.meta.url);
const dist = new URL('dist/', root);
const load = async (name, fallback) => {
  try { return JSON.parse(await readFile(new URL(`data/${name}.json`, root), 'utf8')); }
  catch (e) { if (fallback !== undefined) return fallback; throw e; }
};

const [site, sources, metrics, corridor, packages, money, schedule, oig, timeline, feeds, route, structures, systems, service] = await Promise.all([
  load('site'), load('sources'), load('metrics'), load('corridor'), load('packages'),
  load('money'), load('schedule'), load('oig'), load('timeline'), load('feeds', {}),
  load('route'), load('structures', null), load('systems', null), load('service', null),
]);
for (const k of ['bluesky', 'youtube', 'videos', 'news']) feeds[k] ||= [];

const BUILT = new Date();

// ---------- helpers ----------
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const fmtDate = (iso) => {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return `${MONTHS[m - 1]} ${d}, ${y}`;
};
const fmtShort = (iso) => {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return `${MONTHS[m - 1]} ${d}`;
};
const usedSources = new Set();
function src(ids, { label = 'Source' } = {}) {
  if (!ids || !ids.length) return '';
  const links = ids.map((id, i) => {
    const s = sources[id];
    if (!s) throw new Error(`Unknown source id: ${id}`);
    usedSources.add(id);
    return `<a href="${esc(s.url)}" title="${esc(s.title)}" target="_blank" rel="noopener">${ids.length > 1 ? i + 1 : label}</a>`;
  });
  return ids.length > 1 ? `<span class="src">Sources: ${links.join(', ')}</span>` : `<span class="src">${links[0]}</span>`;
}
const asOf = (iso) => `<span class="asof">as of ${fmtDate(iso)}</span>`;
gfx.init({ esc, src, asOf, fmtDate, data: { site, sources, metrics, corridor, packages, money, schedule, oig, timeline, route, structures, systems, service } });

// ---------- sections ----------
function hero() {
  const t = metrics.track;
  const s = metrics.service;
  const yearsAway = s.target - BUILT.getFullYear();
  // Structures: show our per-structure tally so the number matches the picture; the
  // Authority's headline count is kept in the sources list below.
  const tally = structures ? structures.structures.filter((x) => x.status === 'complete').length : null;
  const stat = (c) => {
    const isS = c.id === 'structures' && tally != null;
    const value = isS ? String(tally) : c.display;
    const of = isS ? String(structures.total) : c.ofDisplay;
    const label = isS ? 'structures complete' : c.label.replace(/^\w/, (m) => m.toLowerCase());
    return `<div class="hstat"><span class="v">${esc(value)}</span>${of ? `<span class="of"> of ${esc(of)}</span>` : ''}<span class="l">${esc(label)}</span></div>`;
  };
  // Sources for every figure in the card, as one compact line.
  const heroSources = [...new Set([
    ...(structures ? [...structures.sources, ...structures.officialCount.sources] : []),
    ...t.sources, ...metrics.counters.flatMap((c) => c.sources), ...s.sources,
  ])];
  const heroAsOf = [structures?.asOf, t.asOf, ...metrics.counters.map((c) => c.asOf)].filter(Boolean).sort().pop();
  const head = `<div class="hero-top"><h2 class="eyebrow" id="hero-h">Project Overview</h2></div>`;
  const number = `<div class="hero-number"><span class="big">${t.laid}</span><span class="of">of <strong>${t.total}</strong> ${esc(t.unit)} of mainline track</span></div>
        <p class="lede">${esc(t.detail)}</p>`;
  const service = `<aside class="service-tile" aria-label="Passenger service target">
        <p class="eyebrow">First passengers</p>
        <div class="year">${s.target}</div>
        <div class="small muted">${esc(s.officialLabel)} · about ${yearsAway} years away</div>
      </aside>`;
  const stats = `<div class="hstats">${metrics.counters.map(stat).join('')}</div>`;
  const about = `<p class="note hero-sources">Figures ${asOf(heroAsOf)} · ${src(heroSources)}</p>`;

  return `
  <section class="card hero-card hero-horiz" aria-labelledby="hero-h">
    <div class="hh-head">${head}<span class="pan-hint">← Scroll to follow the route</span></div>
    <div class="hh-fig">${gfx.heroHorizontal()}</div>
    ${gfx.heroKey()}
    <div class="hero">
      <div>${number}</div>
      ${service}
    </div>
    ${stats}
    ${about}
  </section>`;
}

function routeCard() {
  return `
  <section class="card" aria-labelledby="corr-h">
    <div class="card-head">
      <div><p class="eyebrow">The route</p><h2 id="corr-h">San Francisco to Los Angeles/Anaheim</h2></div>
      <span class="scroll-hint">Scroll sideways →</span>
    </div>
    ${gfx.profile()}
    <h3 class="subhead">Where it is</h3>
    ${gfx.caMap()}
  </section>`;
}

function checklist() {
  const items = timeline.checklist.map((c) => `
      <li class="${esc(c.status)}">
        <span class="dot" aria-hidden="true"></span>
        <div class="step">${esc(c.step)} <span class="sr-only">(${esc(c.status)})</span></div>
        <div class="when">${esc(c.when)}</div>
        <div class="detail">${esc(c.detail)} ${src(c.sources)}</div>
      </li>`).join('');
  return `
  <section class="card" aria-labelledby="check-h">
    <div class="card-head"><div><p class="eyebrow">What's left</p><h2 id="check-h">Before the first passenger rides</h2></div></div>
    <ol class="checklist">${items}</ol>
  </section>`;
}

function moneySection() {
  const m = money;
  const max = 45;
  const colors = ['var(--c1)', 'var(--c2)', 'var(--c3)'];
  const gapRows = m.gap.bars.map((b, i) => {
    const parts = b.parts || [{ label: b.label, value: b.value }];
    const segs = parts.map((p, j) => {
      const color = b.parts ? colors[1 + j] : colors[0];
      return `<div class="seg" style="width:${(p.value / b.value) * 100}%;background:${color}" data-tip="${esc(`<strong>${p.label}</strong>~$${p.value}B`)}"></div>`;
    }).join('');
    return `<div class="gaprow"><div class="name">${esc(b.label)}</div><div class="bar"><div class="segs" style="flex:0 0 calc((100% - 60px) * ${(b.value / max).toFixed(4)})">${segs}</div><span class="val">${esc(b.display)}</span></div></div>`;
  }).join('');
  const ticks = [0, 10, 20, 30, 40].map((v) => `<span${v % 20 ? ' class="minor"' : ''} style="left:calc((100% - 60px) * ${(v / max).toFixed(4)})">$${v}B</span>`).join('');
  const gapLegend = [
    ['Available (all sources)', colors[0]], ['Construction', colors[1]], ['Borrowing costs', colors[2]],
  ].map(([l, c]) => `<span><i style="background:${c}"></i>${l}</span>`).join('');

  const funds = m.sourcesOfFunds.items.map((f, i) => `
      <div class="fund" style="border-top-color:${colors[i]}">
        <div class="status">${esc(f.name)}</div>
        <div class="amt">${esc(f.amount)}</div>
        <div class="small"><strong>${esc(f.status)}</strong></div>
        <p>${esc(f.detail)} ${src(f.sources)}</p>
      </div>`).join('');

  const fed = m.federal.events.map((e) => `
      <li class="${e.kind}">
        <span class="d">${esc(e.date)}</span>
        <span class="amt">${e.display ?? `$${Math.abs(e.amount).toFixed(2)}B`}</span>
        <span class="what"><strong>${esc(e.label)}.</strong> ${esc(e.detail)}</span>
      </li>`).join('');

  return `
  <section class="card" aria-labelledby="money-h">
    <div class="card-head"><div><p class="eyebrow">Money</p><h2 id="money-h">What it costs and who pays</h2></div></div>
    <div class="stat-row">
      <div class="stat"><div class="label">${esc(m.spent.label)}</div><div class="value">${esc(m.spent.display)}</div><div class="sub">${asOf(m.spent.asOf)} · ${src(m.spent.sources)}</div></div>
      <div class="stat"><div class="label">${esc(m.segmentCost.label)}</div><div class="value">${esc(m.segmentCost.display)}</div><div class="sub">${esc(m.segmentCost.detail)} ${src(m.segmentCost.sources)}</div></div>
      <div class="stat"><div class="label">${esc(m.phase1.label)}</div><div class="value">${esc(m.phase1.rightSized)} <small>to ${esc(m.phase1.full)}</small></div><div class="sub">${esc(m.phase1.detail)} ${src(m.phase1.sources)}</div></div>
    </div>
    ${gfx.costLadder()}

    <h3 class="subhead">${esc(m.gap.title)}</h3>
    <div class="legend">${gapLegend}</div>
    <div class="gapchart" role="img" aria-label="About $39 billion available versus about $40 billion needed: $36 billion construction plus $4 billion borrowing costs.">
      ${gapRows}
      <div class="axis"><span></span><div class="ticks">${ticks}</div></div>
    </div>
    <p class="note">${esc(m.gap.note)} ${src(m.gap.sources)}</p>
    ${gfx.cashRunway()}

    <h3 class="subhead">${esc(m.sourcesOfFunds.title)}</h3>
    <div class="funds">${funds}</div>

    ${gfx.grantFlow()}
    <ul class="fedlist">${fed}</ul>
    <p class="note">${src(m.federal.sources)}</p>
  </section>`;
}

function scheduleChart() {
  const W = 760, H = 300, L = 44, R = 20, T = 26, B = 36;
  const xmin = 2006, xmax = 2030, ymin = 2018, ymax = 2036;
  const X = (v) => L + ((v - xmin) / (xmax - xmin)) * (W - L - R);
  const Y = (v) => T + (1 - (v - ymin) / (ymax - ymin)) * (H - T - B);
  const pts = schedule.points;
  const main = pts.filter((p) => !p.risk);
  const yTicks = [2020, 2024, 2028, 2032, 2036];
  const xTicks = [2008, 2012, 2016, 2020, 2024, 2028];
  const grid = yTicks.map((y) => `<line class="gridline" x1="${L}" x2="${W - R}" y1="${Y(y)}" y2="${Y(y)}"/><text class="tick" x="${L - 8}" y="${Y(y) + 4}" text-anchor="end">${y}</text>`).join('');
  const xt = xTicks.map((x) => `<text class="tick" x="${X(x)}" y="${H - B + 18}" text-anchor="middle">${x}</text>`).join('');
  const path = main.map((p, i) => `${i ? 'L' : 'M'}${X(p.planYear)} ${Y(p.service)}`).join(' ');
  const label = (p) => p.serviceHigh ? `${p.service}–${p.serviceHigh}` : p.risk ? 'Sep 2034' : `${p.service}`;
  // A plan that gave a range ("2030 to 2033") gets a bar from its earliest to its latest year.
  const ranges = main.filter((p) => p.serviceHigh).map((p) => `<line class="range" x1="${X(p.planYear)}" x2="${X(p.planYear)}" y1="${Y(p.service)}" y2="${Y(p.serviceHigh)}"/>`).join('');
  const latest = main[main.length - 1];
  const dots = pts.map((p) => {
    const tip = `<strong>${esc(p.plan)}</strong>First service: ${label(p)}<br>${esc(p.segment)}`;
    const x = X(p.planYear);
    let text;
    if (p.risk) text = `<text class="vlabel" x="${x + 10}" y="${Y(p.service) + 4}">${label(p)}, worst case</text>`;
    else if (p === latest) text = `<text class="vlabel" x="${x + 10}" y="${Y(p.service) + 4}">${label(p)}</text>`;
    else if (p.serviceHigh) text = `<text class="vlabel" x="${x + 4}" y="${Y(p.service) + 20}">${p.service}–${String(p.serviceHigh).slice(2)}</text>`;
    else text = `<text class="vlabel" x="${x}" y="${Y(p.service) - 12}" text-anchor="middle">${label(p)}</text>`;
    return `<g data-tip="${esc(tip)}" tabindex="0">
      <circle class="hit" cx="${x}" cy="${Y(p.service)}" r="14"/>
      ${p.serviceHigh ? `<circle class="pt" cx="${x}" cy="${Y(p.serviceHigh)}" r="5"/>` : ''}
      <circle class="pt${p.risk ? ' risk' : ''}" cx="${x}" cy="${Y(p.service)}" r="5"/>
      ${text}
    </g>`;
  }).join('');
  const rows = pts.map((p) => `<tr><td>${esc(p.plan)}</td><td class="num">${label(p)}</td><td>${esc(p.segment)}</td><td>${src(p.sources)}</td></tr>`).join('');
  return `
  <section class="card" aria-labelledby="sched-h">
    <div class="card-head"><div><p class="eyebrow">Schedule</p><h2 id="sched-h">${esc(schedule.title)}</h2></div></div>
    <p class="lede">${esc(schedule.subtitle)}. Across 18 years of plans, the first passenger date has moved 13 years later.</p>
    <div class="legend sched-legend">
      <span><svg viewBox="0 0 14 14"><circle class="k-pt" cx="7" cy="7" r="4.5"/></svg>Date the plan promised</span>
      <span><svg viewBox="0 0 14 14"><line class="k-range" x1="7" x2="7" y1="1" y2="13"/></svg>Plan gave a range of years</span>
      <span><svg viewBox="0 0 14 14"><circle class="k-risk" cx="7" cy="7" r="4.5"/></svg>Worst case in the Authority's risk analysis</span>
    </div>
    <div class="scroll-x fit end">
      <svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Promised first-service year by plan year, rising from 2020 in the 2008 plan to 2033 in the 2026 plan.">
        ${grid}
        <line class="baseline" x1="${L}" x2="${W - R}" y1="${H - B}" y2="${H - B}"/>
        ${xt}
        <text class="tick" x="${(W + L) / 2}" y="${H - 2}" text-anchor="middle">year the plan was published</text>
        ${ranges}
        <path class="series" d="${path}"/>
        ${dots}
      </svg>
    </div>
    <p class="note">${esc(schedule.note)} The worst case is from the Inspector General's review of the 2026 plan. Hover or tap a point for the plan and segment.</p>
    <details class="table-view"><summary>Show as table</summary>
      <table class="data-table"><thead><tr><th>Plan</th><th class="num">First service</th><th>Segment</th><th>Source</th></tr></thead><tbody>${rows}</tbody></table>
    </details>
  </section>`;
}

function packagesTable() {
  const rows = packages.packages.map((p) => `
      <tr>
        <td><div class="pkg">${esc(p.name)}</div><div class="scope">${esc(p.scope)}</div></td>
        <td>${esc(p.contractor)}</td>
        <td><span class="pill ${esc(p.status)}">${esc(p.statusLabel)}</span></td>
        <td class="num">${esc(p.value ?? '—')}</td>
        <td>${src(p.sources)}</td>
      </tr>`).join('');
  return `
  <section class="card" aria-labelledby="pkg-h">
    <div class="card-head"><div><p class="eyebrow">Contracts</p><h2 id="pkg-h">Who's building what</h2></div></div>
    <div class="table-wrap">
      <table class="data-table">
        <thead><tr><th>Package</th><th>Contractor</th><th>Status</th><th class="num">Value</th><th></th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
    <p class="note">${esc(packages.note)}</p>
  </section>`;
}

function media() {
  const vids = feeds.youtube.filter((v) => !/board|meeting|committee/i.test(v.title)).slice(0, 3);
  // One image per post, skipping the text-graphic "Get the Facts" carousels.
  const photos = feeds.bluesky
    .filter((p) => !/^get the facts|newsletter|meeting|join us|webinar|scoping/i.test(p.text.trim()))
    .map((p) => {
      const i = p.images[0] || (p.video?.thumb ? { thumb: p.video.thumb, alt: p.video.alt } : null);
      return i && { ...i, url: p.url, date: p.date };
    })
    .filter(Boolean)
    .slice(0, 14);
  const indie = feeds.videos.slice(0, 3);
  if (!vids.length && !photos.length && !indie.length) return '';
  const videoCard = (x, by) => `
      <a class="video" href="${esc(x.url)}" target="_blank" rel="noopener">
        <div class="thumb"><img src="${esc(x.thumb)}" alt="" loading="lazy"></div>
        <div class="t">${esc(x.title)}</div><div class="d">${fmtDate(x.date)} · ${esc(by)}</div>
      </a>`;
  const v = vids.map((x) => videoCard(x, 'CHSRA on YouTube')).join('');
  const iv = indie.map((x) => videoCard(x, `${x.channel} on YouTube`)).join('');
  const channels = [...new Set(indie.map((x) => x.channel))].join(', ');
  const ph = photos.map((p) => `<a href="${esc(p.url)}" target="_blank" rel="noopener" title="${esc(p.alt || 'Construction photo')} (${fmtShort(p.date)})"><img src="${esc(p.thumb)}" alt="${esc(p.alt || 'Construction photo from CHSRA')}" loading="lazy"></a>`).join('');
  return `
  <section class="card" aria-labelledby="media-h">
    <div class="card-head"><div><p class="eyebrow">From the field</p><h2 id="media-h">Progress videos & photos</h2></div>
      <a class="small" href="https://www.youtube.com/@cahsra" target="_blank" rel="noopener">All videos →</a></div>
    ${v ? `<div class="videos">${v}</div>` : ''}
    ${ph ? `<h3 class="subhead">Latest construction photos</h3><div class="photos">${ph}</div>` : ''}
    ${iv ? `<h3 class="subhead">Independent coverage</h3><div class="videos">${iv}</div>` : ''}
    <p class="note">Photos and the first row of videos are the California High-Speed Rail Authority's, via its public Bluesky and YouTube accounts.${channels ? ` Independent videos are by ${esc(channels)}, not affiliated with the Authority or with this site.` : ''}</p>
  </section>`;
}

function sidebar() {
  const up = timeline.upcoming.map((m) => `<li class="${m.risk ? 'risk' : ''}"><span class="d">${esc(m.date)}</span><span class="l">${esc(m.label)}</span></li>`).join('');
  // One feed: hand-checked milestones, news headlines and the Authority's Bluesky posts, newest first.
  const items = [
    ...timeline.recent.map((m) => ({ date: m.date, kind: 'milestone', html: `
        <div class="meta"><span class="via">Milestone</span><span>${fmtDate(m.date)}</span></div>
        <div class="milestone">${esc(m.label)} ${src(m.sources)}</div>` })),
    ...feeds.news.map((n) => ({ date: n.date, kind: 'news', html: `
        <div class="meta"><span class="via">${esc(n.outlet || 'News')}</span><span>${fmtDate(n.date)}</span></div>
        <a class="headline" href="${esc(n.url)}" target="_blank" rel="noopener">${esc(n.title)}</a>` })),
    ...feeds.bluesky.slice(0, 14).map((p) => {
      const img = p.images[0]?.thumb || p.video?.thumb;
      const text = p.text.replace(/\s+/g, ' ').trim();
      return { date: p.date, kind: 'post', html: `
        <div class="meta"><span class="via">CHSRA · Bluesky</span><span>${fmtDate(p.date)}</span></div>
        <div class="post${img ? '' : ' noimg'}"><div><div class="text">${esc(text)}</div><a class="more" href="${esc(p.url)}" target="_blank" rel="noopener">View post →</a></div>${img ? `<img src="${esc(img)}" alt="" loading="lazy">` : ''}</div>` };
    }),
  ].sort((x, y) => (x.date < y.date ? 1 : x.date > y.date ? -1 : 0))
    .map((i) => `<li class="u-${i.kind}">${i.html}</li>`);
  const SHOW = 8;
  return `
    <section class="card" aria-labelledby="up-h">
      <div class="card-head"><h2 class="eyebrow" id="up-h">Upcoming milestones</h2></div>
      <ul class="miles">${up}</ul>
    </section>
    <section class="card" aria-labelledby="feed-h">
      <div class="card-head"><h2 class="eyebrow" id="feed-h">Updates</h2></div>
      <ul class="feed updates">${items.slice(0, SHOW).join('')}</ul>
      ${items.length > SHOW ? `<details class="more-feed"><summary>Show more updates</summary><ul class="feed updates">${items.slice(SHOW).join('')}</ul></details>` : ''}
      <p class="note">Milestones are checked by hand and link to their source. News headlines come from Google News and outlets' own feeds, and the Authority's posts from its Bluesky account; both refresh daily and are not edited, so opinion pieces and aggregators can appear.</p>
    </section>`;
}

// ---------- page shell ----------
const TIP_JS = `
(function(){var t=document.createElement('div');t.className='tip';t.setAttribute('role','tooltip');document.body.appendChild(t);
function show(el,x,y){t.innerHTML=el.getAttribute('data-tip');t.classList.add('show');var r=t.getBoundingClientRect();
var nx=Math.min(x+14,innerWidth-r.width-8),ny=y+16;if(ny+r.height>innerHeight-8)ny=y-r.height-12;t.style.left=nx+'px';t.style.top=ny+'px';}
function hide(){t.classList.remove('show');}
document.addEventListener('pointermove',function(e){var el=e.target.closest&&e.target.closest('[data-tip]');if(el)show(el,e.clientX,e.clientY);else hide();});
document.addEventListener('focusin',function(e){var el=e.target.closest&&e.target.closest('[data-tip]');if(el){var r=el.getBoundingClientRect();show(el,r.left+r.width/2,r.bottom);}});
document.addEventListener('focusout',hide);document.addEventListener('scroll',hide,{passive:true});
document.querySelectorAll('.scroll-x.end').forEach(function(s){s.scrollLeft=s.scrollWidth;});})();`;

const LOGO = `<svg width="30" height="30" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="15" fill="#c4500f"/><path d="M5 20h22M5 24h22" stroke="#f3efe6" stroke-width="2" stroke-linecap="round"/><path d="M8 18c1-6 5-9 12-9 3 0 5 1 6 3l-3 6z" fill="#f3efe6"/><circle cx="21" cy="13" r="1.6" fill="#c4500f"/></svg>`;

function shell({ title, description, body, current, path = '' }) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta name="theme-color" content="#1f2b30">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:type" content="website">
<link rel="icon" href="${path}favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,600;9..144,700&family=Inter:wght@400;500;600;650;700&family=JetBrains+Mono:wght@500;600&display=swap" rel="stylesheet">
<link rel="stylesheet" href="${path}styles.css">
</head>
<body>
<header class="site-header"><div class="inner">
  <a class="brand" href="${path || './'}">${LOGO}<span><span class="brand-name">${esc(site.name)}</span><br><span class="brand-sub">${esc(site.tagline)}</span></span></a>
  <nav class="site-nav" aria-label="Main">
    <a href="${path || './'}"${current === 'home' ? ' aria-current="page"' : ''}>Overview</a>
    <a href="${path}about.html"${current === 'about' ? ' aria-current="page"' : ''}>What is this?</a>
  </nav>
</div></header>
${body}
<footer class="site-footer"><div class="inner">
  <h2>Built by rail fans</h2>
  <p>This is an <strong>unofficial fan site</strong>, not affiliated with the California High-Speed Rail Authority. Figures come from the Authority's releases and reports, the Inspector General, the Legislative Analyst's Office and news coverage; every number links to its source. <a href="${path}about.html">How this works</a> · <a href="${esc(site.repo)}">Source on GitHub</a> · Inspired by <a href="https://hudson.tube/" target="_blank" rel="noopener">hudson.tube</a></p>
  <p class="muted">Data last reviewed ${fmtDate(site.dataReviewed)} · Feeds refreshed ${fmtDate(feeds.fetchedAt || BUILT.toISOString())} · Built ${fmtDate(BUILT.toISOString())}</p>
</div></footer>
<script>${TIP_JS}</script>
</body>
</html>
`;
}

function homePage() {
  const body = `
<main class="page">
  <div class="layout">
    <div class="main-col">
      ${hero()}
      ${media()}
      ${routeCard()}
      ${gfx.layersCard()}
      ${checklist()}
      ${gfx.serviceCard()}
      ${moneySection()}
      ${scheduleChart()}
      ${packagesTable()}
    </div>
    <aside class="side-col" aria-label="Milestones and updates">
      ${sidebar()}
    </aside>
  </div>
</main>`;
  return shell({ title: `${site.name}: tracking California High-Speed Rail`, description: site.description, body, current: 'home' });
}

function aboutPage() {
  const list = Object.entries(sources)
    .sort(([, a], [, b]) => a.title.localeCompare(b.title))
    .map(([id, s]) => `<li><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.title)}</a></li>`).join('');
  const body = `
<main class="page">
  <article class="card prose">
    <h2>What is this?</h2>
    <p>${esc(site.name)} is an unofficial, fan-made tracker for <strong>California High-Speed Rail</strong>, the 494-mile line planned to link San Francisco and Los Angeles/Anaheim in under three hours. It tries to answer one question at a glance: <em>how far along is it, really?</em></p>
    <p>The idea comes from <a href="https://hudson.tube/" target="_blank" rel="noopener">hudson.tube</a>, a progress tracker for the new Hudson River rail tunnel. We wanted the same kind of at-a-glance page for California.</p>
    <p>Construction began in 2015 on 119 miles in the Central Valley. The first passenger service is planned between Merced and Bakersfield (171 miles), with the rest of the route environmentally cleared but not yet funded.</p>

    <h2>What we track</h2>
    <ul>
      <li><strong>Track laid</strong> is the headline number. Civil works (the bridges, viaducts and roadbed) are mostly done; laying rail is the next big phase and the clearest sign of progress over the next few years.</li>
      <li><strong>Structures, guideway and jobs</strong> come from the Authority's construction updates. The panorama at the top marks every one of the 92 major structures the Authority counts, from its monthly Central Valley Status Report.</li>
      <li><strong>The route graphics</strong> (the elevation profile, the map, the cross-section) are drawn by hand from the Authority's environmental documents and fact sheets. They are schematic: elevations are exaggerated, alignments simplified, and tunnels placed approximately.</li>
      <li><strong>Money and risks</strong> come from the Authority's business plans, its independent Inspector General and the Legislative Analyst's Office. We summarize warnings as written and link to the original reports, including the Authority's responses.</li>
      <li><strong>Schedule history</strong> compares the first passenger-service date promised in each plan.</li>
    </ul>

    <h2>How it's updated</h2>
    <p>The Authority's posts, photos and videos refresh automatically every day from its public Bluesky and YouTube accounts. The news headlines in the "Updates" list come from Google News and from the high-speed rail feeds of Streetsblog California, KVPR and Fresnoland; the independent videos come from YouTube channels that follow the project. None of that is edited by hand, so expect the occasional opinion piece or aggregator. Construction counts, costs and milestones are updated by hand from official releases and reports, usually monthly. Every figure shows an "as of" date and links to its source. The diagrams are drawn by hand and are schematic, not maps or engineering drawings.</p>
    <p>The full list of places we check, official and otherwise, is in <a href="${esc(site.repo)}/blob/main/docs/sources.md">docs/sources.md</a> in the repository.</p>
    <p>Spotted something out of date or wrong? <a href="${esc(site.repo)}/issues">Open an issue</a> with a link to the source.</p>

    <h2>Not official</h2>
    <p>This site isn't affiliated with or endorsed by the California High-Speed Rail Authority or the State of California. Photos and videos are the Authority's, shown with credit.</p>

    <h2>Sources</h2>
    <ul class="sources-list">${list}</ul>
  </article>
</main>`;
  return shell({ title: `What is this? · ${site.name}`, description: site.description, body, current: 'about' });
}

// ---------- write ----------
await rm(dist, { recursive: true, force: true });
await mkdir(dist, { recursive: true });
await writeFile(new URL('index.html', dist), homePage());
await writeFile(new URL('about.html', dist), aboutPage());
await cp(new URL('src/styles.css', root), new URL('styles.css', dist));
await cp(new URL('public/', root), dist, { recursive: true });
const unused = Object.keys(sources).filter((id) => !usedSources.has(id));
console.log(`Built dist/ (${usedSources.size} sources cited${unused.length ? `; listed on about page only: ${unused.join(', ')}` : ''})`);
