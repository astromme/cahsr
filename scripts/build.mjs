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
// HERO=vertical builds the map variant of the hero graphic; the default is the panorama.
const HERO_VARIANT = process.env.HERO === 'vertical' ? 'vertical' : 'horizontal';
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
  const notes = [
    `<li><strong>The graphic:</strong> the ${corridor.focus.to - corridor.focus.from} miles from Madera to Poplar Avenue. Each tick or dot is one major structure at its mile; rivers are placed at the viaducts that cross them. Mountains, towns and the Tulare Lake bed are schematic. ${asOf(structures.asOf)} · ${src(structures.sources)}</li>`,
    `<li><strong>Track:</strong> Contractor: ${esc(t.contractor)}. ${asOf(t.asOf)} · ${src(t.sources)}</li>`,
    tally != null ? `<li><strong>Structures:</strong> ${tally} of ${structures.total} by our count of each structure. The Authority's headline was "${esc(structures.officialCount.display)} complete, ${structures.officialCount.underway} underway". ${src(structures.officialCount.sources)}</li>` : '',
    ...metrics.counters.filter((c) => !(c.id === 'structures' && tally != null)).map((c) =>
      `<li><strong>${esc(c.label)}:</strong> ${esc(c.note)}. ${asOf(c.asOf)} · ${src(c.sources)}</li>`),
    `<li><strong>First passengers:</strong> ${esc(s.officialLabel)}, ${esc(s.segment)}. ${esc(s.riskLabel)} ${esc(s.risk)}. ${src(s.sources)}</li>`,
  ].join('');
  const head = `<div class="hero-top">
          <p class="eyebrow" id="hero-h">Track laid · Merced – Bakersfield</p>
          <span class="pill ${esc(t.statusTone)}">${esc(t.status)}</span>
        </div>`;
  const number = `<div class="hero-number"><span class="big">${t.laid}</span><span class="of">of <strong>${t.total}</strong> ${esc(t.unit)} of mainline track</span></div>
        <p class="lede">${esc(t.detail)}</p>`;
  const service = `<aside class="service-tile" aria-label="Passenger service target">
        <p class="eyebrow">First passengers</p>
        <div class="year">${s.target}</div>
        <div class="small muted">${esc(s.officialLabel)} · about ${yearsAway} years away</div>
        <div class="risk">IG: could slip to <strong>${esc(s.risk)}</strong></div>
      </aside>`;
  const stats = `<div class="hstats">${metrics.counters.map(stat).join('')}</div>`;
  const about = `<details class="about-graphic hero-sources"><summary>About this graphic, dates and sources</summary><ul>${notes}</ul></details>`;

  if (HERO_VARIANT === 'vertical') {
    return `
  <section class="card hero-card hero-vert" aria-labelledby="hero-h">
    <div class="hv-map">${gfx.heroVertical()}${gfx.heroKey()}</div>
    <div class="hv-text">
      ${head}
      ${number}
      ${service}
      ${stats}
      ${about}
    </div>
  </section>`;
  }
  return `
  <section class="card hero-card hero-horiz" aria-labelledby="hero-h">
    <div class="hh-head">${head}<span class="pan-hint">Scroll to follow the route →</span></div>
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

function corridorDiagram() {
  const W = 1000, x0 = 28, x1 = 972;
  const maxMi = Math.max(...corridor.stations.map((s) => s.mi));
  const X = (mi) => x0 + (mi / maxMi) * (x1 - x0);
  const lineY = 86;
  const stageVar = (id) => `var(--st-${id})`;

  const secs = corridor.sections.map((s) => {
    const a = X(s.from) + (s.from === 0 ? 0 : 1.5), b = X(s.to) - 1.5;
    const tip = `<strong>${esc(s.name)}</strong>${esc(corridor.stages.find((g) => g.id === s.stage).label)}. ${esc(s.detail)}`;
    return `<g class="sec" tabindex="0" data-tip="${esc(tip)}">
      <rect class="hit" x="${a}" y="${lineY - 16}" width="${b - a}" height="32"/>
      <line x1="${a}" y1="${lineY}" x2="${b}" y2="${lineY}" stroke="${stageVar(s.stage)}" stroke-width="12" stroke-linecap="butt"/>
    </g>`;
  }).join('');

  // station labels: major above the line, bumped up a level when they'd overlap; minor below
  const placed = [[], []];
  const stns = corridor.stations.map((s) => {
    const x = X(s.mi);
    const tip = esc(`<strong>${s.name}</strong>Planned station`);
    if (s.minor) {
      return `<g data-tip="${tip}"><circle class="station-minor" cx="${x}" cy="${lineY}" r="4"/>
        <text class="lbl-minor" x="${x}" y="${lineY + 26}" text-anchor="middle">${esc(s.name)}</text></g>`;
    }
    const w = s.name.length * 7.8;
    const anchor = s.mi === 0 ? 'start' : s.mi === maxMi ? 'end' : 'middle';
    const tx = anchor === 'start' ? x - 6 : anchor === 'end' ? x + 6 : x;
    const l = anchor === 'start' ? tx : anchor === 'end' ? tx - w : tx - w / 2;
    const r = l + w;
    let level = placed.findIndex((row) => row.every(([a, b]) => r + 8 < a || l - 8 > b));
    if (level < 0) level = placed.length - 1;
    placed[level].push([l, r]);
    const ly = lineY - 20 - level * 17;
    const leader = level ? `<line class="guide" x1="${x}" y1="${lineY - 8}" x2="${x}" y2="${ly + 4}"/>` : '';
    return `<g data-tip="${tip}">${leader}<circle class="station" cx="${x}" cy="${lineY}" r="6"/>
      <text class="lbl" x="${tx}" y="${ly}" text-anchor="${anchor}">${esc(s.name)}</text></g>`;
  }).join('');

  // focus (zoomed) band
  const f = corridor.focus;
  const fy = 210, fx0 = x0, fx1 = x1;
  const FX = (mi) => fx0 + ((mi - f.from) / (f.to - f.from)) * (fx1 - fx0);
  const laidMi = metrics.track.laid;
  const pkgs = f.packages.map((p) => {
    const a = FX(p.from) + (p.from === f.from ? 0 : 1.5), b = FX(p.to) - (p.to === f.to ? 0 : 1.5);
    const pk = packages.packages.find((q) => q.name.endsWith(p.name.replace('CP ', 'Package ')));
    const tip = `<strong>${esc(p.name)}</strong>${pk ? `${esc(pk.scope)}. ${esc(pk.contractor)}. ${esc(pk.statusLabel)}.` : ''}`;
    return `<g class="sec" tabindex="0" data-tip="${esc(tip)}">
      <rect class="hit" x="${a}" y="${fy - 20}" width="${b - a}" height="40"/>
      <line x1="${a}" y1="${fy}" x2="${b}" y2="${fy}" stroke="var(--st-construction)" stroke-width="20"/>
      <text class="lbl-muted" x="${(a + b) / 2}" y="${fy + 34}" text-anchor="middle">${esc(p.name)} · ${p.to - p.from} mi</text>
    </g>`;
  }).join('');
  // track laid grows north from the southern railhead (Poplar Ave end)
  const trackW = (laidMi / (f.to - f.from)) * (fx1 - fx0);
  const track = laidMi > 0
    ? `<line x1="${fx1 - trackW}" y1="${fy}" x2="${fx1}" y2="${fy}" stroke="var(--st-track)" stroke-width="20"/>`
    : '';
  const places = f.places.map((p) => {
    const x = FX(p.mi);
    const anchor = p.mi === f.from ? 'start' : p.mi === f.to ? 'end' : 'middle';
    return `<line class="guide" x1="${x}" y1="${fy - 14}" x2="${x}" y2="${fy - 22}"/>
      <text class="lbl-minor" x="${x}" y="${fy - 28}" text-anchor="${anchor}">${esc(p.name)}</text>`;
  }).join('');
  const railheadX = FX(280);
  const railhead = `<g data-tip="${esc('<strong>Southern railhead (Wasco)</strong>Rail and equipment staging yard, completed Feb 2026. Track laying starts here.')}">
      <path d="M${railheadX} ${fy + 12} l-6 10 h12 z" fill="var(--accent)"/>
      <text class="mono" x="${railheadX}" y="${fy + 52}" text-anchor="middle">railhead</text></g>`;

  const zoom = `<path class="zoom" d="M${X(f.from)} ${lineY + 8} L${X(f.to)} ${lineY + 8} L${fx1} ${fy - 44} L${fx0} ${fy - 44} Z"/>`;
  const H = 280;
  const legend = corridor.stages.map((s) => `<span><i style="background:${stageVar(s.id)}"></i>${esc(s.label)}</span>`).join('');

  return `
  <section class="card" aria-labelledby="corr-h">
    <div class="card-head">
      <div><p class="eyebrow">The route</p><h2 id="corr-h">San Francisco to Los Angeles/Anaheim</h2></div>
      <span class="scroll-hint">Scroll sideways →</span>
    </div>
    ${gfx.profile()}
    <h3 class="subhead">Schematic, with the 119 miles zoomed</h3>
    <div class="scroll-x">
      <svg class="diagram" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="corr-desc">
        <desc id="corr-desc">Schematic of the 494-mile Phase 1 route. San Francisco to San Jose shares Caltrain's electrified tracks. The 119 miles from Madera to Poplar Avenue are under construction, the Merced and Bakersfield extensions are in design and procurement, and all other sections are environmentally cleared but not funded. ${laidMi} miles of track have been laid.</desc>
        ${zoom}
        ${secs}
        ${stns}
        <text class="mono" x="${(X(f.from) + X(f.to)) / 2}" y="${lineY + 44}" text-anchor="middle">▼ zoomed below</text>
        <text class="lbl" x="${fx0}" y="${fy - 52}" style="font-size:12px">${esc(f.label)}</text>
        ${places}
        ${pkgs}
        ${track}
        ${railhead}
        <text class="lbl" x="${fx1}" y="${fy - 52}" text-anchor="end" style="font-size:12px;fill:var(--accent-text)">Track laid: ${laidMi} of ${f.to - f.from} mi</text>
      </svg>
    </div>
    <p class="note">${esc(corridor.note)} Hover or tap a section for details. ${src(['oct29', 'nov12'])}</p>
    ${gfx.structuresStrip()}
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

function igSection() {
  const tag = { critical: 'Critical', serious: 'Serious', warning: 'Warning' };
  const items = oig.findings.map((f) => `
      <div class="finding ${f.tone}">
        <h3><span class="tag">${tag[f.tone]}</span>${esc(f.headline)}</h3>
        <p>${esc(f.detail)}</p>
      </div>`).join('');
  return `
  <section class="card ig" aria-labelledby="ig-h">
    <div class="card-head"><div><p class="eyebrow">Risks</p><h2 id="ig-h">${esc(oig.title)}</h2></div>${asOf(oig.asOf)}</div>
    <p class="lede">${esc(oig.intro)}</p>
    <div class="findings">${items}</div>
    <p class="note">Summarized from the report; see the source for the full findings and the Authority's response. ${src(oig.sources)}</p>
  </section>`;
}

function scheduleChart() {
  const W = 760, H = 300, L = 44, R = 20, T = 18, B = 36;
  const xmin = 2006, xmax = 2028, ymin = 2018, ymax = 2036;
  const X = (v) => L + ((v - xmin) / (xmax - xmin)) * (W - L - R);
  const Y = (v) => T + (1 - (v - ymin) / (ymax - ymin)) * (H - T - B);
  const pts = schedule.points;
  const main = pts.filter((p) => !p.risk);
  const yTicks = [2020, 2024, 2028, 2032, 2036];
  const xTicks = [2008, 2012, 2016, 2020, 2024, 2028];
  const grid = yTicks.map((y) => `<line class="gridline" x1="${L}" x2="${W - R}" y1="${Y(y)}" y2="${Y(y)}"/><text class="tick" x="${L - 8}" y="${Y(y) + 4}" text-anchor="end">${y}</text>`).join('');
  const xt = xTicks.map((x) => `<text class="tick" x="${X(x)}" y="${H - B + 18}" text-anchor="middle">${x}</text>`).join('');
  const ref = '';
  const path = main.map((p, i) => `${i ? 'L' : 'M'}${X(p.planYear)} ${Y(p.service)}`).join(' ');
  const ranges = main.filter((p) => p.serviceHigh).map((p) => `<line class="range" x1="${X(p.planYear)}" x2="${X(p.planYear)}" y1="${Y(p.service)}" y2="${Y(p.serviceHigh)}"/>`).join('');
  const label = (p) => p.serviceHigh ? `${p.service}–${p.serviceHigh}` : p.risk ? 'Sep 2034' : `${p.service}`;
  const dots = pts.map((p) => {
    const tip = `<strong>${esc(p.plan)}</strong>First service: ${label(p)}<br>${esc(p.segment)}`;
    // label selectively: ranges live in the tooltip/table; the latest plan and the risk case label to the left/right
    const latest = p === main[main.length - 1];
    const text = p.serviceHigh ? '' : p.risk
      ? `<text class="vlabel" x="${X(p.planYear) - 10}" y="${Y(p.service) + 4}" text-anchor="end">${label(p)}, worst case</text>`
      : `<text class="vlabel" x="${X(p.planYear) + (latest ? 10 : 0)}" y="${Y(p.service) + (latest ? 4 : -12)}" text-anchor="${latest ? 'start' : 'middle'}">${label(p)}</text>`;
    return `<g data-tip="${esc(tip)}" tabindex="0">
      <circle class="hit" cx="${X(p.planYear)}" cy="${Y(p.service)}" r="14"/>
      <circle class="pt${p.risk ? ' risk' : ''}" cx="${X(p.planYear)}" cy="${Y(p.service)}" r="5"/>
      ${p.serviceHigh ? `<circle class="pt" cx="${X(p.planYear)}" cy="${Y(p.serviceHigh)}" r="4"/>` : ''}
      ${text}
    </g>`;
  }).join('');
  const rows = pts.map((p) => `<tr><td>${esc(p.plan)}</td><td class="num">${label(p)}</td><td>${esc(p.segment)}</td><td>${src(p.sources)}</td></tr>`).join('');
  return `
  <section class="card" aria-labelledby="sched-h">
    <div class="card-head"><div><p class="eyebrow">Schedule</p><h2 id="sched-h">${esc(schedule.title)}</h2></div></div>
    <p class="lede">${esc(schedule.subtitle)}. Across 18 years of plans, the first passenger date has moved 13 years later.</p>
    <div class="scroll-x">
      <svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Promised first-service year by plan year, rising from 2020 in the 2008 plan to 2033 in the 2026 plan.">
        ${grid}
        <line class="baseline" x1="${L}" x2="${W - R}" y1="${H - B}" y2="${H - B}"/>
        ${xt}
        <text class="tick" x="${(W + L) / 2}" y="${H - 2}" text-anchor="middle">year the plan was published</text>
        ${ref}
        ${ranges}
        <path class="series" d="${path}"/>
        ${dots}
      </svg>
    </div>
    <p class="note">${esc(schedule.note)} Bars show a range; the hollow marker is the Inspector General's worst case.</p>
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
  const recent = timeline.recent.slice(0, 7).map((m) => `<li class="past"><span class="d">${fmtShort(m.date)}<br>${m.date.slice(0, 4)}</span><span class="l">${esc(m.label)} ${src(m.sources)}</span></li>`).join('');
  const posts = feeds.bluesky.slice(0, 14).map((p) => {
    const img = p.images[0]?.thumb || p.video?.thumb;
    const text = p.text.replace(/\s+/g, ' ').trim();
    return `<li>
        <div class="meta"><span class="via">Bluesky</span><span>${fmtDate(p.date)}</span></div>
        <div class="post${img ? '' : ' noimg'}"><div><div class="text">${esc(text)}</div><a class="more" href="${esc(p.url)}" target="_blank" rel="noopener">View post →</a></div>${img ? `<img src="${esc(img)}" alt="" loading="lazy">` : ''}</div>
      </li>`;
  });
  const newsItems = feeds.news.map((n) => `<li>
        <div class="meta"><span class="via">${esc(n.outlet || 'News')}</span><span>${fmtDate(n.date)}</span></div>
        <a class="headline" href="${esc(n.url)}" target="_blank" rel="noopener">${esc(n.title)}</a>
      </li>`);
  const newsHtml = newsItems.length ? `
    <section class="card" aria-labelledby="news-h">
      <div class="card-head"><h2 class="eyebrow" id="news-h">In the news</h2></div>
      <ul class="feed news">${newsItems.slice(0, 6).join('')}</ul>
      ${newsItems.length > 6 ? `<details class="more-feed"><summary>Show more coverage</summary><ul class="feed news">${newsItems.slice(6).join('')}</ul></details>` : ''}
      <p class="note">Headlines from Google News and outlets' own feeds, refreshed daily. Opinion pieces and aggregators appear alongside reporting; the headline links to the outlet.</p>
    </section>` : '';
  const feedHtml = posts.length ? `
    <section class="card" aria-labelledby="feed-h">
      <div class="card-head"><h2 class="eyebrow" id="feed-h">Updates from CHSRA</h2></div>
      <ul class="feed">${posts.slice(0, 5).join('')}</ul>
      ${posts.length > 5 ? `<details class="more-feed"><summary>Show more updates</summary><ul class="feed">${posts.slice(5).join('')}</ul></details>` : ''}
    </section>` : '';
  return `
    ${gfx.caMap()}
    <section class="card" aria-labelledby="up-h">
      <div class="card-head"><h2 class="eyebrow" id="up-h">Upcoming milestones</h2></div>
      <ul class="miles">${up}</ul>
    </section>
    <section class="card" aria-labelledby="recent-h">
      <div class="card-head"><h2 class="eyebrow" id="recent-h">Recently</h2></div>
      <ul class="miles">${recent}</ul>
    </section>
    ${newsHtml}
    ${feedHtml}`;
}

// ---------- page shell ----------
const TIP_JS = `
(function(){var t=document.createElement('div');t.className='tip';t.setAttribute('role','tooltip');document.body.appendChild(t);
function show(el,x,y){t.innerHTML=el.getAttribute('data-tip');t.classList.add('show');var r=t.getBoundingClientRect();
var nx=Math.min(x+14,innerWidth-r.width-8),ny=y+16;if(ny+r.height>innerHeight-8)ny=y-r.height-12;t.style.left=nx+'px';t.style.top=ny+'px';}
function hide(){t.classList.remove('show');}
document.addEventListener('pointermove',function(e){var el=e.target.closest&&e.target.closest('[data-tip]');if(el)show(el,e.clientX,e.clientY);else hide();});
document.addEventListener('focusin',function(e){var el=e.target.closest&&e.target.closest('[data-tip]');if(el){var r=el.getBoundingClientRect();show(el,r.left+r.width/2,r.bottom);}});
document.addEventListener('focusout',hide);document.addEventListener('scroll',hide,{passive:true});})();`;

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
      ${corridorDiagram()}
      ${gfx.layersCard()}
      ${checklist()}
      ${gfx.serviceCard()}
      ${moneySection()}
      ${igSection()}
      ${scheduleChart()}
      ${packagesTable()}
      ${media()}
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
      <li><strong>Structures, guideway and jobs</strong> come from the Authority's construction updates. The structures strip lists every one of the 92 major structures the Authority counts, from its monthly Central Valley Status Report.</li>
      <li><strong>The route graphics</strong> (the elevation profile, the map, the cross-section) are drawn by hand from the Authority's environmental documents and fact sheets. They are schematic: elevations are exaggerated, alignments simplified, and tunnels placed approximately.</li>
      <li><strong>Money and risks</strong> come from the Authority's business plans, its independent Inspector General and the Legislative Analyst's Office. We summarize warnings as written and link to the original reports, including the Authority's responses.</li>
      <li><strong>Schedule history</strong> compares the first passenger-service date promised in each plan.</li>
    </ul>

    <h2>How it's updated</h2>
    <p>The Authority's posts, photos and videos refresh automatically every day from its public Bluesky and YouTube accounts. The "In the news" list comes from Google News and from the high-speed rail feeds of Streetsblog California, KVPR and Fresnoland; the independent videos come from YouTube channels that follow the project. None of that is edited by hand, so expect the occasional opinion piece or aggregator. Construction counts, costs and milestones are updated by hand from official releases and reports, usually monthly. Every figure shows an "as of" date and links to its source. The diagrams are drawn by hand and are schematic, not maps or engineering drawings.</p>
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
