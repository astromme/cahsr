// Hand-drawn style graphics: route profile, California map, structures strip, system layers,
// service card, money charts. Each function returns an HTML fragment. No dependencies.
let ctx;
export function init(c) { ctx = c; }
const esc = (s) => ctx.esc(s);
const src = (ids, o) => ctx.src(ids, o);
const n1 = (v) => (Math.round(v * 10) / 10).toFixed(1);

// ---------- helpers ----------
const lerp = (pts, x) => {
  // pts: [[x, y], ...] sorted by x
  if (x <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) {
    if (x <= pts[i][0]) {
      const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
      return y0 + ((x - x0) / (x1 - x0)) * (y1 - y0);
    }
  }
  return pts[pts.length - 1][1];
};
// Catmull-Rom → cubic bezier path for a gently hand-drawn look
const smooth = (pts, tension = 1) => {
  if (pts.length < 3) return pts.map((p, i) => `${i ? 'L' : 'M'}${n1(p[0])} ${n1(p[1])}`).join(' ');
  let d = `M${n1(pts[0][0])} ${n1(pts[0][1])}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    const c1 = [p1[0] + ((p2[0] - p0[0]) / 6) * tension, p1[1] + ((p2[1] - p0[1]) / 6) * tension];
    const c2 = [p2[0] - ((p3[0] - p1[0]) / 6) * tension, p2[1] - ((p3[1] - p1[1]) / 6) * tension];
    d += ` C${n1(c1[0])} ${n1(c1[1])} ${n1(c2[0])} ${n1(c2[1])} ${n1(p2[0])} ${n1(p2[1])}`;
  }
  return d;
};
const stageVar = (id) => `var(--st-${id})`;
const aboutBox = (id, html) => `<details class="about-graphic"><summary>About this graphic</summary><div>${html}</div></details>`;

// ---------- 1. Elevation profile ----------
// Rows of labels that must not overlap: returns the row index for a [left,right] span.
function placeRow(rows, l, r, gap = 6) {
  let i = rows.findIndex((row) => row.every(([a, b]) => r + gap < a || l - gap > b));
  if (i < 0) { i = rows.length; rows.push([]); }
  rows[i].push([l, r]);
  return i;
}

export function profile() {
  const { corridor, metrics, route } = ctx.data;
  const P = route.profile;
  const W = 1000, H = 310, x0 = 24, x1 = 976;
  const maxMi = Math.max(...corridor.stations.map((s) => s.mi));
  const X = (mi) => x0 + (mi / maxMi) * (x1 - x0);
  const SEA = 232, TOP = 40, MAXFT = 7000;
  const Y = (ft) => SEA - (ft / MAXFT) * (SEA - TOP);
  const spans = P.tunnels.flatMap((t) => t.spans.map(([from, to]) => ({ from, to, t })));
  const tunnelAt = (mi) => spans.find((sp) => mi > sp.from && mi < sp.to);
  const terrainFt = (mi) => lerp(P.terrain, mi);
  // in a tunnel the line runs straight between the two portals, which sit on the surface
  const railFt = (mi) => {
    const sp = tunnelAt(mi);
    if (!sp) return terrainFt(mi);
    const a = terrainFt(sp.from), b = terrainFt(sp.to);
    return Math.min(terrainFt(mi), a + ((mi - sp.from) / (sp.to - sp.from)) * (b - a));
  };
  const STEP = 0.5;
  const samples = (from, to, fn) => { const out = []; for (let mi = from; mi <= to + 1e-9; mi += STEP) out.push([X(mi), Y(fn(mi))]); return out; };

  const land = `<path class="land" d="${smooth(samples(0, maxMi, terrainFt), 0.5)} L${n1(X(maxMi))} ${SEA + 2} L${n1(X(0))} ${SEA + 2} Z"/>`;
  const sea = `<line class="sea" x1="${x0}" x2="${x1}" y1="${SEA + 2}" y2="${SEA + 2}"/>`;

  // under-construction band, like hudson.tube's green band
  const f = corridor.focus;
  const up = samples(f.from, f.to, railFt).map(([x, y]) => [x, y - 10]);
  const down = samples(f.from, f.to, railFt).map(([x, y]) => [x, y + 10]).reverse();
  const band = `<path class="band" d="${smooth(up, 0.5)} ${smooth(down, 0.5).replace(/^M/, 'L')} Z"/>`;

  // rail line per corridor section; tunnel stretches dashed
  const rail = corridor.sections.map((s) => {
    const runs = [];
    for (let mi = s.from; mi <= s.to + 1e-9; mi += STEP) {
      const inT = !!tunnelAt(mi);
      let cur = runs[runs.length - 1];
      if (!cur || cur.tunnel !== inT) { const prev = cur ? cur.pts[cur.pts.length - 1] : null; cur = { tunnel: inT, pts: prev ? [prev] : [] }; runs.push(cur); }
      cur.pts.push([X(mi), Y(railFt(mi))]);
    }
    const stage = corridor.stages.find((g) => g.id === s.stage).label;
    const tip = `<strong>${esc(s.name)}</strong>${esc(stage)}. ${esc(s.detail)}`;
    const paths = runs.map((r) => `<path d="${smooth(r.pts, 0.5)}" stroke="${stageVar(s.stage)}" class="rail${r.tunnel ? ' tunnel' : ''}"/>`).join('');
    const hit = `<path class="hit" d="${smooth(samples(s.from, s.to, railFt), 0.5)}"/>`;
    return `<g class="sec" tabindex="0" data-tip="${esc(tip)}">${hit}${paths}</g>`;
  }).join('');

  // landform names above the peaks, with the tunnel note beneath each
  const forms = P.landforms.map((l) => {
    const t = P.tunnels.find((t) => t.landform === l.label);
    const x = X(l.mi), y = Y(l.ft);
    const tip = t ? `<strong>${esc(t.name)}</strong>${esc(t.detail)}` : `<strong>${esc(l.label)}</strong>${esc(l.detail || '')}`;
    return `<g data-tip="${esc(tip)}" tabindex="0">
      <text class="form" x="${n1(x)}" y="${n1(y)}" text-anchor="middle">${esc(l.label.toUpperCase())}</text>
      ${t ? `<text class="tun" x="${n1(x)}" y="${n1(y + 15)}" text-anchor="middle">${esc(t.label)}</text>` : ''}</g>`;
  }).join('');
  // tunnel hit areas inside the mountains
  const tunnels = P.tunnels.map((t) => {
    const from = Math.min(...t.spans.map((s) => s[0])), to = Math.max(...t.spans.map((s) => s[1]));
    const peak = Math.max(...P.terrain.filter(([mi]) => mi >= from && mi <= to).map(([, ft]) => ft));
    return `<rect class="hit-area" tabindex="0" data-tip="${esc(`<strong>${t.name}</strong>${t.detail}`)}" x="${n1(X(from))}" y="${n1(Y(peak))}" width="${n1(X(to) - X(from))}" height="${n1(SEA - Y(peak))}"/>`;
  }).join('');

  // station labels below the sea line, in rows that avoid overlap; majors serif, minors small
  const rows = [];
  const rowY = (i) => SEA + 22 + i * 17;
  const stns = corridor.stations.map((s) => {
    const x = X(s.mi), y = Y(railFt(s.mi));
    const w = s.minor ? s.name.length * 5.8 : s.name.length * 9.2;
    const anchor = s.mi === 0 ? 'start' : s.mi === maxMi ? 'end' : 'middle';
    const l = anchor === 'start' ? x : anchor === 'end' ? x - w : x - w / 2;
    const row = placeRow(rows, l, l + w);
    const ly = rowY(row);
    const tip = esc(`<strong>${s.name}</strong>Planned station · mile ${s.mi}`);
    return `<g data-tip="${tip}">
      <line class="leader" x1="${n1(x)}" x2="${n1(x)}" y1="${n1(y + 5)}" y2="${n1(ly - 11)}"/>
      <circle class="${s.minor ? 'stn-minor' : 'stn'}" cx="${n1(x)}" cy="${n1(y)}" r="${s.minor ? 3 : 4.5}"/>
      <text class="${s.minor ? 'lbl-minor' : 'stn-lbl'}" x="${n1(x)}" y="${n1(ly)}" text-anchor="${anchor}">${esc(s.name)}</text></g>`;
  }).join('');
  const Hfinal = Math.max(H, rowY(rows.length - 1) + 12);

  // track-laying marker in the style of hudson.tube's "TBM 1 · 13%", above the line at the railhead
  const laid = metrics.track.laid, total = metrics.track.total;
  const headMi = 280 - laid;
  const hx = X(headMi), hy = Y(railFt(headMi));
  const marker = `<g class="marker" data-tip="${esc(`<strong>Track laying</strong>${laid} of ${total} miles of mainline track laid. Starts at the Wasco railhead and works north.`)}" tabindex="0">
      <line class="leader" x1="${n1(hx)}" x2="${n1(hx)}" y1="${n1(hy - 6)}" y2="${n1(hy - 26)}"/>
      <rect x="${n1(hx - 50)}" y="${n1(hy - 46)}" width="100" height="20" rx="4" class="tag"/>
      <text x="${n1(hx)}" y="${n1(hy - 32)}" text-anchor="middle" class="tag-text">TRACK · ${Math.round((laid / total) * 100)}%</text></g>`;

  const legend = corridor.stages.map((s) => `<span><i style="background:${stageVar(s.id)}"></i>${esc(s.label)}</span>`).join('') + `<span><i class="dash"></i>Tunnel</span>`;

  return `
    <div class="legend">${legend}</div>
    <div class="scroll-x">
      <svg class="profile" viewBox="0 0 ${W} ${Hfinal}" role="img" aria-labelledby="prof-desc">
        <desc id="prof-desc">Side view of the Phase 1 route from San Francisco to Anaheim, showing the flat Central Valley where construction is underway and the mountain crossings, with tunnels through the Diablo Range, the Tehachapis and the San Gabriels, that are cleared but not yet funded.</desc>
        ${land}${sea}${band}${tunnels}${forms}${rail}${stns}${marker}
      </svg>
    </div>
    ${aboutBox('profile', `${esc(route.note)} The mountains are why the Central Valley came first: every unfunded section crosses a range, and Phase 1 needs 40 to 50 miles of tunnel in all. Hover or tap a section, a mountain range or a station. ${src(route.sources)}`)}`;
}

// ---------- 2. Stylized California map ----------
export function caMap() {
  const { corridor, route } = ctx.data;
  const M = route.map;
  const W = 320, H = 372, pad = 10, padL = 58;
  const lons = M.outline.map((p) => p[0]), lats = M.outline.map((p) => p[1]);
  const lonMin = Math.min(...lons), lonMax = Math.max(...lons), latMin = Math.min(...lats), latMax = Math.max(...lats);
  const k = Math.min((W - pad - padL) / ((lonMax - lonMin) * Math.cos((37 * Math.PI) / 180)), (H - pad * 2) / (latMax - latMin));
  const PX = (lat, lon) => [padL + (lon - lonMin) * Math.cos((37 * Math.PI) / 180) * k, pad + (latMax - lat) * k];
  const pt = (name) => { const p = M.points[name]; if (!p) throw new Error(`map point: ${name}`); return PX(p[0], p[1]); };
  const outline = `<path class="state" d="${M.outline.map(([lon, lat], i) => `${i ? 'L' : 'M'}${PX(lat, lon).map(n1).join(' ')}`).join(' ')} Z"/>`;

  // phase 1 polyline, split per corridor section by endpoint names
  const names = M.phase1;
  const idx = (n) => { const i = names.indexOf(n); if (i < 0) throw new Error(`map waypoint: ${n}`); return i; };
  const secs = corridor.sections.map((s) => {
    const [a, b] = s.name.split(' – ').map((x) => x.trim());
    const pts = names.slice(idx(a), idx(b) + 1).map(pt);
    const stage = corridor.stages.find((g) => g.id === s.stage).label;
    const tip = `<strong>${esc(s.name)}</strong>${esc(stage)}. ${esc(s.detail)}`;
    return `<g class="sec" tabindex="0" data-tip="${esc(tip)}"><path class="hit" d="${smooth(pts, 0.8)}"/><path class="route" d="${smooth(pts, 0.8)}" stroke="${stageVar(s.stage)}"/></g>`;
  }).join('');
  const phase2 = M.phase2.map((chain) => `<path class="phase2" d="${smooth(chain.map(pt), 0.8)}"/>`).join('');

  const stns = corridor.stations.map((s) => {
    const [x, y] = pt(s.name);
    const side = M.labels[s.name] || 'start';
    const dx = side === 'end' ? -8 : 8;
    return s.minor
      ? `<g data-tip="${esc(`<strong>${s.name}</strong>Planned station`)}"><circle class="stn-minor" cx="${n1(x)}" cy="${n1(y)}" r="2.5"/></g>`
      : `<g data-tip="${esc(`<strong>${s.name}</strong>Planned station`)}"><circle class="stn" cx="${n1(x)}" cy="${n1(y)}" r="4"/>
         <text class="stn-lbl" x="${n1(x + dx)}" y="${n1(y + 4)}" text-anchor="${side}">${esc(s.name)}</text></g>`;
  }).join('');
  const p2 = ['Sacramento', 'San Diego'].map((n) => { const [x, y] = pt(n); const side = M.labels[n] || 'start'; return `<g data-tip="${esc(`<strong>${n}</strong>Phase 2, not yet planned in detail`)}"><circle class="stn-p2" cx="${n1(x)}" cy="${n1(y)}" r="3"/><text class="lbl-p2" x="${n1(x + (side === 'end' ? -7 : 7))}" y="${n1(y + 4)}" text-anchor="${side}">${esc(n)}</text></g>`; }).join('');

  return `
  <section class="card" aria-labelledby="map-h">
    <div class="card-head"><h2 class="eyebrow" id="map-h">Where it is</h2></div>
    <svg class="camap" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="map-desc">
      <desc id="map-desc">Stylized map of California with the Phase 1 route from San Francisco through the Central Valley to Los Angeles and Anaheim, colored by construction stage, and dotted Phase 2 extensions to Sacramento and San Diego.</desc>
      ${outline}
      ${phase2}${secs}${stns}${p2}
    </svg>
    <p class="note">Phase 1, 494 miles. Dotted: Phase 2 extensions to Sacramento and San Diego, with no funding or timeline. Hover for each section's status.</p>
  </section>`;
}

// ---------- 3. Layer by layer: guideway cross-section + system bars ----------
export function layersCard() {
  const { systems } = ctx.data;
  if (!systems) return '';
  const total = systems.total;
  const rows = systems.layers.map((l, i) => {
    const pct = Math.min(100, (l.done / total) * 100);
    return `<div class="layer ${esc(l.status)}" data-tip="${esc(`<strong>${l.label}</strong>${l.detail}`)}">
      <div class="num">${i + 1}</div>
      <div class="name">${esc(l.label)} <span class="pill ${esc(l.status)}">${esc(l.statusLabel)}</span></div>
      <div class="bar"><span style="width:${pct.toFixed(1)}%"></span></div>
      <div class="val">${esc(l.display)} <span class="of">of ${total} mi</span></div>
      <div class="sub">${esc(l.detail)} ${ctx.asOf(l.asOf)} · ${src(l.sources)}</div>
    </div>`;
  }).join('');

  // cross-section: numbers match the rows. Status classes colour each part.
  const st = Object.fromEntries(systems.layers.map((l) => [l.id, l.status]));
  const xs = `
    <svg class="xsec" viewBox="0 0 300 230" role="img" aria-label="Cross-section of the high-speed rail guideway: an embankment carrying ballast, ties and two tracks, with overhead power poles and wire, a signals cabinet beside the line, and a train on top.">
      <line class="ground" x1="0" x2="300" y1="196" y2="196"/>
      <path class="part ${st.guideway}" d="M20 196 L78 150 L222 150 L280 196 Z"/>
      <text class="pn" x="150" y="186" text-anchor="middle">1</text>
      <rect class="part ${st.track}" x="86" y="138" width="128" height="12" rx="1"/>
      ${[100, 123, 146, 169, 192].map((x) => `<rect class="tie ${st.track}" x="${x - 2}" y="134" width="4" height="4"/>`).join('')}
      ${[104, 128, 172, 196].map((x) => `<rect class="railbar ${st.track}" x="${x - 2}" y="128" width="4" height="6"/>`).join('')}
      <text class="pn" x="150" y="148" text-anchor="middle">2</text>
      <g class="part-line ${st.power}">
        <line x1="70" x2="70" y1="150" y2="40"/><line x1="230" x2="230" y1="150" y2="40"/>
        <path d="M70 48 L116 52 M230 48 L184 52" /><path d="M70 60 L116 56 M230 60 L184 56"/>
        <line x1="116" x2="116" y1="56" y2="70"/><line x1="184" x2="184" y1="56" y2="70"/>
        <line class="wire" x1="116" x2="116" y1="70" y2="70"/>
      </g>
      <text class="pn" x="60" y="36" text-anchor="middle">3</text>
      <g class="part-line ${st.signals}"><rect x="256" y="176" width="22" height="20" rx="2"/><line x1="256" x2="214" y1="186" y2="186" stroke-dasharray="3 3"/></g>
      <text class="pn" x="267" y="172" text-anchor="middle">4</text>
      <g class="part ${st.testing}">
        <path class="train" d="M98 128 L98 96 Q98 86 110 84 L180 76 Q196 74 202 84 L202 128 Z"/>
        <rect class="win" x="112" y="94" width="78" height="12" rx="3"/>
        <path class="pant" d="M150 84 L158 70 L166 70" />
      </g>
      <text class="pn" x="150" y="118" text-anchor="middle">5</text>
    </svg>`;

  return `
  <section class="card" aria-labelledby="layers-h">
    <div class="card-head"><div><p class="eyebrow">Layer by layer</p><h2 id="layers-h">What's built on the 119 miles</h2></div></div>
    <div class="layers">
      <div class="xsec-wrap">${xs}<p class="small muted">Cross-section, not to scale. Filled parts are built or underway; outlined parts are still to come.</p></div>
      <div class="layer-rows">${rows}</div>
    </div>
    <p class="note">${esc(systems.note)}</p>
  </section>`;
}

// ---------- 4. The service: trainsets + trip comparison ----------
const TRAIN = 'M1 19 L1 9 Q1 5 5 5 L28 5 Q38 5 45 11 L51 17 Q52 19 49 19 Z';
export function serviceCard() {
  const { service, metrics } = ctx.data;
  if (!service) return '';
  const t = service.trainsets;
  const trains = [...Array(t.ordered + t.options)].map((_, i) => {
    const cls = i < t.delivered ? 'delivered' : i < t.ordered ? 'ordered' : 'option';
    const tip = cls === 'delivered' ? 'Delivered' : cls === 'ordered' ? `Ordered, delivery ${t.milestones[1].date}` : 'Option, not exercised';
    return `<svg class="train ${cls}" viewBox="0 0 52 22" data-tip="${esc(`<strong>Trainset ${i + 1}</strong>${tip}`)}" role="img" aria-label="Trainset ${i + 1}: ${tip}"><path d="${TRAIN}"/><rect x="6" y="8" width="26" height="5" rx="1.5" class="win"/><rect x="35" y="9" width="6" height="4" rx="1" class="win"/></svg>`;
  }).join('');
  const ms = t.milestones.map((m) => `<li class="${m.done ? 'done' : ''}"><span class="d">${esc(m.date)}</span><span class="l">${esc(m.label)}</span></li>`).join('');

  const tr = service.trip;
  const max = Math.max(...tr.modes.map((m) => m.minutes));
  const modes = tr.modes.map((m) => `
      <div class="mode${m.hsr ? ' hsr' : ''}">
        <div class="name">${esc(m.label)}</div>
        <div class="bar"><span style="width:${((m.minutes / max) * 100).toFixed(1)}%"></span><b>${esc(m.display)}</b></div>
      </div>`).join('');

  return `
  <section class="card" aria-labelledby="svc-h">
    <div class="card-head"><div><p class="eyebrow">The service</p><h2 id="svc-h">What riders will get in ${metrics.service.target}</h2></div></div>
    <div class="svc">
      <div>
        <h3 class="subhead" style="margin-top:0">Trainsets: ${t.ordered} ordered, ${t.delivered} delivered, options for ${t.options} more</h3>
        <div class="trains" role="img" aria-label="${t.ordered} trainsets ordered, ${t.delivered} delivered, ${t.options} options">${trains}</div>
        <div class="legend"><span><i class="tr-delivered"></i>Delivered</span><span><i class="tr-ordered"></i>Ordered</span><span><i class="tr-option"></i>Option</span></div>
        <p class="small muted">${esc(t.maker)} ${esc(t.model)}, ${esc(t.speed)}. ${esc(t.detail)} ${esc(t.value)}. ${ctx.asOf(t.asOf)} · ${src(t.sources)}</p>
        <ul class="miles">${ms}</ul>
      </div>
      <div>
        <h3 class="subhead" style="margin-top:0">${esc(tr.title)}</h3>
        <div class="trip">${modes}</div>
        <p class="small muted">${esc(tr.frequency)}. ${esc(tr.note)} ${src([...new Set(tr.modes.flatMap((m) => m.sources))])}</p>
      </div>
    </div>
  </section>`;
}

// ---------- 5. Money: cost ladder, federal waterfall, cash runway ----------
export function costLadder() {
  const m = ctx.data.money;
  const steps = [
    { label: 'Merced – Bakersfield', sub: '2026 Business Plan', value: m.segmentCost.value, display: m.segmentCost.display, sources: m.segmentCost.sources },
    { label: 'Merced – Bakersfield, all-in', sub: m.segmentCost.oigAllInLabel, value: m.segmentCost.oigAllInValue, display: m.segmentCost.oigAllIn, sources: ['oig2026'] },
    { label: 'Merced – Bakersfield, full scope', sub: m.segmentCost.fullScopeLabel, value: m.segmentCost.fullScopeValue, display: m.segmentCost.fullScope, sources: ['oig2026', 'bp2026'] },
    { label: 'San Francisco – LA/Anaheim, "right-sized"', sub: 'Shares track with Caltrain and Metrolink', value: m.phase1.rightSizedValue, display: m.phase1.rightSized, sources: m.phase1.sources },
    { label: 'San Francisco – LA/Anaheim, original scope', sub: 'Dedicated 220 mph track end to end', value: m.phase1.fullValue, display: m.phase1.full, sources: m.phase1.sources },
  ];
  const max = Math.max(...steps.map((s) => s.value));
  const rows = steps.map((s, i) => `
      <div class="rung" style="--i:${i}">
        <div class="name"><strong>${esc(s.label)}</strong><span>${esc(s.sub)}</span></div>
        <div class="bar"><span style="width:${((s.value / max) * 100).toFixed(1)}%"></span><b>${esc(s.display)}</b></div>
      </div>`).join('');
  return `
    <h3 class="subhead">How the cost estimates nest</h3>
    <div class="ladder" role="img" aria-label="Cost estimates: ${steps.map((s) => `${s.label} ${s.display}`).join('; ')}">${rows}</div>
    <p class="note">Each bar is a different scope, not the same project over time. ${src(['bp2026', 'oig2026', 'ktvuCost'])}</p>`;
}

export function grantFlow() {
  const m = ctx.data.money;
  const ev = m.federal.events.filter((e) => e.kind === 'award' || e.kind === 'cut');
  const W = 760, H = 230, L = 16, R = 16, T = 26, B = 56;
  const n = ev.length + 1, slot = (W - L - R) / n, bw = Math.min(64, slot * 0.62);
  const maxV = ev.reduce((acc, e) => Math.max(acc, acc + e.amount), 0) * 1.02;
  let run = 0;
  const bars = ev.map((e, i) => {
    const from = run, to = run + e.amount; run = to;
    const y1 = T + (1 - Math.max(from, to) / maxV) * (H - T - B), y2 = T + (1 - Math.min(from, to) / maxV) * (H - T - B);
    const x = L + slot * i + (slot - bw) / 2;
    const conn = i < ev.length - 1 ? `<line class="conn" x1="${n1(x + bw)}" x2="${n1(x + slot)}" y1="${n1(T + (1 - to / maxV) * (H - T - B))}" y2="${n1(T + (1 - to / maxV) * (H - T - B))}"/>` : '';
    const amt = `${e.amount > 0 ? '+' : '−'}$${Math.abs(e.amount).toFixed(2)}B`;
    return `<g class="${e.kind}" data-tip="${esc(`<strong>${e.label} (${e.date})</strong>${e.detail}`)}" tabindex="0">
      <rect class="wbar" x="${n1(x)}" y="${n1(y1)}" width="${n1(bw)}" height="${n1(Math.max(2, y2 - y1))}" rx="2"/>
      <text class="amt" x="${n1(x + bw / 2)}" y="${n1(y1 - 6)}" text-anchor="middle">${amt}</text>
      <text class="wl" x="${n1(x + bw / 2)}" y="${H - B + 16}" text-anchor="middle">${esc(e.date)}</text>
      <text class="wl2" x="${n1(x + bw / 2)}" y="${H - B + 30}" text-anchor="middle">${esc(e.short || e.label)}</text>
      ${conn}</g>`;
  }).join('');
  const fx = L + slot * ev.length + (slot - bw) / 2, fy = T + (1 - run / maxV) * (H - T - B);
  const awarded = ev.filter((e) => e.amount > 0).reduce((a, e) => a + e.amount, 0);
  const cut = -ev.filter((e) => e.amount < 0).reduce((a, e) => a + e.amount, 0);
  const final = `<g class="final" data-tip="${esc(`<strong>What's left: $${run.toFixed(2)}B</strong>Mostly the 2009 stimulus grant, which was spent on construction by 2017, plus the RAISE and CRISI grants still being drawn down.`)}" tabindex="0">
      <rect class="wbar" x="${n1(fx)}" y="${n1(fy)}" width="${n1(bw)}" height="${n1(H - B - fy)}" rx="2"/>
      <text class="amt" x="${n1(fx + bw / 2)}" y="${n1(fy - 6)}" text-anchor="middle">$${run.toFixed(2)}B</text>
      <text class="wl" x="${n1(fx + bw / 2)}" y="${H - B + 16}" text-anchor="middle">Today</text>
      <text class="wl2" x="${n1(fx + bw / 2)}" y="${H - B + 30}" text-anchor="middle">Kept</text></g>`;
  return `
    <h3 class="subhead">${esc(m.federal.title)}</h3>
    <div class="scroll-x">
      <svg class="chart waterfall" viewBox="0 0 ${W} ${H}" role="img" aria-label="Federal grants: awards totalling about $${awarded.toFixed(1)} billion, then about $${cut.toFixed(1)} billion withdrawn in 2025, leaving about $${run.toFixed(1)} billion, most of it spent years ago.">
        <line class="baseline" x1="${L}" x2="${W - R}" y1="${H - B}" y2="${H - B}"/>
        ${bars}${final}
      </svg>
    </div>`;
}

export function cashRunway() {
  const m = ctx.data.money;
  const c = m.cashflow;
  if (!c) return '';
  const W = 760, H = 280, L = 48, R = 16, T = 20, B = 40;
  const years = c.series.flatMap((s) => s.points.map((p) => p.year));
  const xmin = Math.min(...years), xmax = Math.max(...years, c.marker?.year || 0);
  const ymax = Math.ceil(Math.max(...c.series.flatMap((s) => s.points.map((p) => p.value))) / 5) * 5;
  const X = (v) => L + ((v - xmin) / (xmax - xmin)) * (W - L - R);
  const Y = (v) => T + (1 - v / ymax) * (H - T - B);
  const grid = [...Array(Math.floor(ymax / 5) + 1)].map((_, i) => i * 5).map((v) => `<line class="gridline" x1="${L}" x2="${W - R}" y1="${n1(Y(v))}" y2="${n1(Y(v))}"/><text class="tick" x="${L - 8}" y="${n1(Y(v) + 4)}" text-anchor="end">$${v}B</text>`).join('');
  const xt = [...Array(xmax - xmin + 1)].map((_, i) => xmin + i).filter((y) => y % 2 === 0).map((y) => `<text class="tick" x="${n1(X(y))}" y="${H - B + 18}" text-anchor="middle">${y}</text>`).join('');
  const series = c.series.map((s) => {
    const pts = s.points.map((p) => [X(p.year), Y(p.value)]);
    const d = pts.map((p, i) => `${i ? 'L' : 'M'}${n1(p[0])} ${n1(p[1])}`).join(' ');
    const dots = s.points.map((p) => `<g data-tip="${esc(`<strong>${s.label}, ${p.label || p.year}</strong>$${p.value}B${p.note ? '. ' + p.note : ''}`)}" tabindex="0"><circle class="hit" cx="${n1(X(p.year))}" cy="${n1(Y(p.value))}" r="12"/><circle class="pt" style="fill:${s.color}" cx="${n1(X(p.year))}" cy="${n1(Y(p.value))}" r="3.5"/></g>`).join('');
    const last = pts[pts.length - 1];
    return `<path class="series${s.dashed ? ' proj' : ''}" style="stroke:${s.color}" d="${d}"/>${dots}<text class="slabel" style="fill:${s.color}" x="${n1(last[0] + 8)}" y="${n1(last[1] + 4)}">${esc(s.label)}</text>`;
  }).join('');
  const mk = c.marker ? `<g data-tip="${esc(`<strong>${c.marker.label}</strong>${c.marker.detail}`)}" tabindex="0"><line class="ref" x1="${n1(X(c.marker.year))}" x2="${n1(X(c.marker.year))}" y1="${T}" y2="${H - B}" stroke-dasharray="4 4"/><text class="vlabel" x="${n1(X(c.marker.year) - 8)}" y="${T + 12}" text-anchor="end">${esc(c.marker.label)}</text></g>` : '';
  return `
    <h3 class="subhead">${esc(c.title)}</h3>
    <div class="scroll-x">
      <svg class="chart runway" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(c.aria)}">
        ${grid}<line class="baseline" x1="${L}" x2="${W - R}" y1="${H - B}" y2="${H - B}"/>${xt}${mk}${series}
      </svg>
    </div>
    <p class="note">${esc(c.note)} ${src(c.sources)}</p>`;
}

// ---------- 6. Structures strip: every major structure on the 119 miles ----------
const GLYPH = {
  viaduct: 'M-7 -2 h14 M-5 -2 v7 M0 -2 v7 M5 -2 v7',   // deck on legs
  over: 'M-6 4 v-4 a6 5 0 0 1 12 0 v4',               // road arching over the rail
  under: 'M-6 -4 v4 a6 5 0 0 0 12 0 v-4',             // road dipping under the rail
  trench: 'M-7 -5 v9 h14 v-9',                        // open cut
  other: 'M0 -6 l6 6 l-6 6 l-6 -6 z',
};
export function structuresStrip() {
  const { structures, corridor } = ctx.data;
  if (!structures) return '';
  const S = structures.structures;
  const f = corridor.focus;
  const len = f.to - f.from;
  const W = 1000, x0 = 24, x1 = 976, LINE = 96;
  const X = (mi) => x0 + (mi / len) * (x1 - x0);
  const LANE = 15, GW = 16;
  const above = [], below = [], labels = [];
  let maxUp = 0, maxDown = 0;
  const glyphs = S.map((st) => {
    const x = X(st.mi);
    const up = st.type !== 'under';
    const lane = placeRow(up ? above : below, x - GW / 2, x + GW / 2, 1);
    if (up) maxUp = Math.max(maxUp, lane); else maxDown = Math.max(maxDown, lane);
    const y = up ? LINE - 9 - lane * LANE : LINE + 9 + lane * LANE;
    const when = st.status === 'complete' ? `Complete${st.done ? ', ' + st.done : ''}` : `Underway${st.expected ? ', expected ' + st.expected : ''}`;
    const type = structures.types.find((t) => t.id === st.type)?.label || st.type;
    const tip = `<strong>${esc(st.name)}</strong>${esc(type)}. ${esc(st.where)}.<br>${esc(when)}${st.ft ? ` · ${st.ft.toLocaleString()} ft` : ''} · ${esc(st.package)}${st.uncertain ? '<br>Status not yet confirmed by the Authority.' : ''}`;
    const lm = st.landmark ? `<text class="lm" data-x="${n1(x)}" data-y="${n1(y - 10)}">${esc(st.name)}</text>` : '';
    if (st.landmark) labels.push({ x, y: y - 9, name: st.name });
    return `<g class="st ${esc(st.status)}" tabindex="0" data-tip="${esc(tip)}" transform="translate(${n1(x)} ${n1(y)})"><circle class="hit" r="9"/><path d="${GLYPH[st.type] || GLYPH.other}"/></g>`;
  }).join('');

  // landmark labels in rows above the strip, with leaders
  const topY = LINE - 9 - (maxUp + 1) * LANE;
  const rows = [];
  const lms = labels.map((l) => {
    const w = l.name.length * 6.3;
    const anchor = l.x + w / 2 > x1 ? 'end' : l.x - w / 2 < x0 ? 'start' : 'middle';
    const left = anchor === 'start' ? l.x : anchor === 'end' ? l.x - w : l.x - w / 2;
    const row = placeRow(rows, left, left + w, 8);
    const ly = topY - 6 - row * 14;
    return `<line class="leader" x1="${n1(l.x)}" x2="${n1(l.x)}" y1="${n1(l.y)}" y2="${n1(ly + 3)}"/><text class="lm" x="${n1(l.x)}" y="${n1(ly)}" text-anchor="${anchor}">${esc(l.name)}</text>`;
  }).join('');
  const T = topY - 6 - rows.length * 14 - 6;

  // places and packages along the bottom
  const botY = LINE + 9 + (maxDown + 1) * LANE + 6;
  const places = f.places.map((p) => {
    const x = X(p.mi - f.from);
    const anchor = p.mi === f.from ? 'start' : p.mi === f.to ? 'end' : 'middle';
    return `<line class="guide" x1="${n1(x)}" x2="${n1(x)}" y1="${LINE - 4}" y2="${LINE + 4}"/><text class="place" x="${n1(x)}" y="${botY + 10}" text-anchor="${anchor}">${esc(p.name)}</text>`;
  }).join('');
  const pkgs = f.packages.map((p) => {
    const a = X(p.from - f.from) + 1, b = X(p.to - f.from) - 1;
    return `<line class="pkg" x1="${n1(a)}" x2="${n1(b)}" y1="${botY + 24}" y2="${botY + 24}"/><text class="pkg-lbl" x="${n1((a + b) / 2)}" y="${botY + 38}" text-anchor="middle">${esc(p.name)}</text>`;
  }).join('');
  const H = botY + 46;

  const nC = S.filter((s) => s.status === 'complete').length, nU = S.filter((s) => s.status === 'underway').length;
  const legend = structures.types.map((t) => `<span><svg class="st-key" viewBox="-9 -9 18 18"><path d="${GLYPH[t.id]}"/></svg>${esc(t.label)}</span>`).join('')
    + `<span><i style="background:var(--st-track)"></i>Complete</span><span><i style="background:var(--accent)"></i>Underway</span>`;
  const table = S.map((st) => `<tr><td>${esc(st.name)}${st.landmark ? '' : ''}</td><td>${esc(structures.types.find((t) => t.id === st.type)?.label || st.type)}</td><td class="num">${st.mi}</td><td>${esc(st.package)}</td><td><span class="pill ${st.status === 'complete' ? 'complete' : 'active'}">${st.status === 'complete' ? 'Complete' : 'Underway'}</span></td><td class="num">${st.status === 'complete' ? esc(st.done || '') : esc(st.expected || '')}</td></tr>`).join('');

  return `
    <h3 class="subhead">Every major structure: ${nC} of ${structures.total} complete, ${nU} underway</h3>
    <div class="legend strip-legend">${legend}</div>
    <div class="scroll-x">
      <svg class="strip" viewBox="0 ${n1(T)} ${W} ${n1(H - T)}" role="img" aria-label="Track chart of the 119 miles with one symbol per structure: ${nC} complete and ${nU} underway, clustered around Fresno and Hanford.">
        <line class="line" x1="${x0}" x2="${x1}" y1="${LINE}" y2="${LINE}"/>
        ${places}${pkgs}${lms}${glyphs}
      </svg>
    </div>
    <p class="note">${esc(structures.note)} The Authority's own headline was "${esc(structures.officialCount.display)} complete" on ${ctx.fmtDate('2026-11-12')}; our tally adds structures it has since announced. Hover or tap any symbol. ${src(structures.sources)}</p>
    <details class="table-view"><summary>Show all ${S.length} as a table</summary>
      <div class="table-wrap"><table class="data-table"><thead><tr><th>Structure</th><th>Type</th><th class="num">Mile</th><th>Package</th><th>Status</th><th class="num">Date</th></tr></thead><tbody>${table}</tbody></table></div>
    </details>`;
}

// ---------- 7. Hero: the 119 miles in their landscape ----------
// Two variants of the same picture. Horizontal: a panorama looking east across the valley to
// the Sierra, pannable on phones. Vertical: a north-up schematic map.
// Geography is placed from the structure records (each river at the viaduct that crosses it),
// so nothing here is a new figure. Mountains and the lake bed are drawn schematically.
const RIVERS = [
  ['Fresno River Viaduct', 'Fresno R.'],
  ['San Joaquin River Viaduct', 'San Joaquin R.'],
  ['Kings River Bridge', 'Kings R.'],
  ['Tule River Viaduct', 'Tule R.'],
  ['Poso Creek Viaduct', 'Poso Cr.'],
];
function heroGeo() {
  const { structures, corridor, metrics } = ctx.data;
  const f = corridor.focus, len = f.to - f.from;
  const S = structures ? structures.structures : [];
  const at = (name) => S.find((x) => x.name === name)?.mi;
  const rivers = RIVERS.map(([n, label]) => ({ mi: at(n), label, big: !/Cr\.$/.test(label) })).filter((r) => r.mi != null);
  const towns = f.places.filter((p) => p.mi !== f.to).map((p) => ({ name: p.name, mi: p.mi - f.from, big: p.name === 'Fresno' }));
  const wasco = at('State Route 46 Underpass');
  const railheadMi = 280 - f.from; // Wasco railhead, as in the corridor diagram
  if (wasco != null) towns.push({ name: 'Wasco', mi: wasco });
  const t = metrics.track;
  // track grows north from the railhead
  const laidFrom = Math.max(0, railheadMi - t.laid), laidTo = Math.min(len, railheadMi + Math.max(0, t.laid - railheadMi));
  const tip = (st) => {
    const type = structures.types.find((ty) => ty.id === st.type)?.label || st.type;
    const when = st.status === 'complete' ? `Complete${st.done ? ', ' + st.done : ''}` : `Underway${st.expected ? ', expected ' + st.expected : ''}`;
    return `<strong>${esc(st.name)}</strong>${esc(type)}. ${esc(st.where)}.<br>${esc(when)}${st.ft ? ` · ${st.ft.toLocaleString()} ft` : ''}`;
  };
  const nC = S.filter((x) => x.status === 'complete').length;
  const railheadTip = esc(`<strong>Southern railhead (Wasco)</strong>Rail and equipment staging yard, completed Feb 2026. ${t.laid} of ${t.total} miles of track laid; laying starts here and works north.`);
  return { f, len, S, rivers, towns, railheadMi, t, laidFrom, laidTo, tip, nC, nU: S.length - nC, railheadTip };
}
// a deterministic ragged ridge: height (0..1) of the Sierra skyline at mile m, highest
// east of Tulare County (around Sequoia), lower near Madera and toward the Tehachapis
const ridge = (m, len) => {
  const u = m / len;
  const massif = 0.35 + 0.65 * Math.exp(-((u - 0.62) ** 2) / 0.08);
  const jag = 0.1 * Math.sin(m * 0.42) + 0.06 * Math.sin(m * 1.05 + 1) + 0.03 * Math.sin(m * 2.6 + 2);
  return Math.max(0.12, massif + jag);
};
const panJS = `(function(){document.querySelectorAll('.pan').forEach(function(p){function u(){p.classList.toggle('more-left',p.scrollLeft>4);p.classList.toggle('more-right',p.scrollLeft+p.clientWidth<p.scrollWidth-4);var h=p.closest('.hero-card');if(h&&p.scrollLeft>40)h.classList.add('panned');}p.addEventListener('scroll',u,{passive:true});addEventListener('resize',u);u();});})();`;

export function heroHorizontal() {
  const g = heroGeo();
  const W = 960, H = 320, x0 = 34, x1 = 926;
  const X = (mi) => x0 + (mi / g.len) * (x1 - x0);
  const HOR = 150, TRACK = 222, LBL = 30;

  // Sierra skyline on the horizon
  const pts = [];
  for (let m = -6; m <= g.len + 6; m += 1) pts.push([X(m), HOR - 8 - ridge(m, g.len) * 70]);
  const sierra = `<path class="mtn" d="M0 ${HOR} L${smooth(pts, 0.6).slice(1)} L${W} ${HOR} Z"/>`;
  // rivers run out of the mountains toward the viewer, widening as they come
  const rivers = g.rivers.map((r, i) => {
    const x = X(r.mi), w0 = r.big ? 1.5 : 1, w1 = r.big ? 9 : 5, wig = (i % 2 ? 1 : -1) * 10;
    const d = `M${n1(x - 4 - w0)} ${HOR} C${n1(x - 10 - w0 + wig)} ${HOR + 30} ${n1(x + 6 - w1 - wig)} ${H - 50} ${n1(x - w1)} ${H} L${n1(x + w1)} ${H} C${n1(x + 6 + w1 - wig)} ${H - 50} ${n1(x - 10 + w0 + wig)} ${HOR + 30} ${n1(x - 4 + w0)} ${HOR} Z`;
    return `<path class="river" d="${d}"/><text class="river-lbl" x="${n1(x + w1 + 4)}" y="${H - 10}">${esc(r.label)}</text>`;
  }).join('');
  // towns: a few blocks behind the line, labelled hudson.tube-style along the top
  const rows = [];
  const towns = g.towns.map((tw, i) => {
    const x = X(tw.mi);
    const n = tw.big ? 9 : 4, blocks = [];
    for (let k = 0; k < n; k++) {
      const bw = 5 + ((k * 7 + i) % 4), bh = (tw.big ? 8 : 4) + ((k * 13 + i * 5) % (tw.big ? 14 : 6));
      const bx = x - (n * 6) / 2 + k * 6;
      blocks.push(`<rect x="${n1(bx)}" y="${n1(TRACK - 10 - bh)}" width="${bw}" height="${bh}"/>`);
    }
    const name = tw.name === 'Wasco' ? 'Wasco railhead' : tw.name;
    const w = name.length * 9.5;
    const anchor = tw.mi === 0 ? 'start' : 'middle';
    const l = anchor === 'start' ? x - 4 : x - w / 2;
    const row = placeRow(rows, l, l + w, 14);
    const ly = LBL + row * 22;
    return `<g class="town">${blocks.join('')}</g><line class="leader" x1="${n1(x)}" x2="${n1(x)}" y1="${ly + 6}" y2="${TRACK - 12}"/><text class="callout" x="${n1(anchor === 'start' ? x - 4 : x)}" y="${ly}" text-anchor="${anchor}">${esc(name)}</text>`;
  }).join('');

  // track: ghost rails, laid stretch solid
  const laid = g.t.laid > 0 ? `<line class="rail laid" x1="${n1(X(g.laidFrom))}" x2="${n1(X(g.laidTo))}" y1="${TRACK}" y2="${TRACK}"/>` : '';
  // structures as a quiet rug beneath the line; underway ones as orange dots above it
  const rug = g.S.map((st) => {
    const x = X(st.mi);
    return st.status === 'complete'
      ? `<g class="s done" tabindex="0" data-tip="${esc(g.tip(st))}"><rect class="hit" x="${n1(x - 3)}" y="${TRACK + 6}" width="6" height="14"/><line x1="${n1(x)}" x2="${n1(x)}" y1="${TRACK + 8}" y2="${TRACK + 16}"/></g>`
      : `<g class="s wip" tabindex="0" data-tip="${esc(g.tip(st))}"><circle class="hit" cx="${n1(x)}" cy="${TRACK + 13}" r="6"/><circle cx="${n1(x)}" cy="${TRACK + 13}" r="3.2"/></g>`;
  }).join('');
  // track-laying pill at the railhead, like a TBM marker
  const rx = X(g.railheadMi);
  const pillTxt = `TRACK · ${g.t.laid} MI`;
  const pw = pillTxt.length * 7 + 16;
  const marker = `<g class="marker" tabindex="0" data-tip="${g.railheadTip}">
      ${g.t.laid === 0 ? `<circle class="pulse" cx="${n1(rx)}" cy="${TRACK}" r="6"/>` : ''}<circle class="dot" cx="${n1(rx)}" cy="${TRACK}" r="4.5"/>
      <rect class="pill-bg" x="${n1(rx - pw - 8)}" y="${TRACK - 36}" width="${pw}" height="20" rx="4"/>
      <text class="pill-txt" x="${n1(rx - pw / 2 - 8)}" y="${TRACK - 22}" text-anchor="middle">${pillTxt}</text></g>`;

  return `
    <div class="pan" tabindex="0" role="group" aria-label="The 119 miles under construction">
      <svg class="hero-h" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(g.t.headline)}. Panorama of the ${g.len} miles from Madera to Poplar Avenue, looking east to the Sierra Nevada, crossing the San Joaquin, Kings and Tule rivers. ${g.nC} of ${g.S.length} major structures complete, ${g.nU} underway.">
        <rect class="sky" x="0" y="0" width="${W}" height="${HOR}"/>
        ${sierra}
        <text class="region" x="${n1(X(g.len * 0.8))}" y="${HOR - 18}" text-anchor="middle">SIERRA NEVADA</text>
        <rect class="floor" x="0" y="${HOR}" width="${W}" height="${H - HOR}"/>
        <text class="region" x="${n1(X(33))}" y="${H - 30}" text-anchor="middle">SAN JOAQUIN VALLEY</text>
        ${rivers}${towns}
        <line class="rail" x1="${x0}" x2="${x1}" y1="${TRACK}" y2="${TRACK}"/>
        ${laid}${rug}${marker}
        <text class="end-lbl" x="${x0}" y="${TRACK + 38}">← North</text>
        <text class="end-lbl" x="${x1}" y="${TRACK + 38}" text-anchor="end">Poplar Ave</text>
      </svg>
    </div>
    <script>${panJS}</script>`;
}

export function heroVertical() {
  const g = heroGeo();
  const W = 360, H = 700, LX = 150, y0 = 34, y1 = 672;
  const Y = (mi) => y0 + (mi / g.len) * (y1 - y0);
  // Sierra foothills along the east edge
  const pts = [];
  for (let m = -4; m <= g.len + 4; m += 1) pts.push([W - 20 - ridge(m, g.len) * 70, Y(m)]);
  const sierra = `<path class="mtn" d="M${W} 0 L${smooth(pts, 0.6).slice(1)} L${W} ${H} Z"/>`;
  // Tulare Lake bed, west of the line between the Kings and Tule rivers
  const kings = g.rivers.find((r) => r.label === 'Kings R.'), tule = g.rivers.find((r) => r.label === 'Tule R.');
  const lakeCy = kings && tule ? (Y(kings.mi) + Y(tule.mi)) / 2 + 6 : Y(70);
  const lake = `<ellipse class="lake" cx="52" cy="${n1(lakeCy)}" rx="44" ry="${n1(kings && tule ? (Y(tule.mi) - Y(kings.mi)) / 2 + 4 : 60)}"/>
    <text class="lake-lbl" x="52" y="${n1(lakeCy - 4)}" text-anchor="middle">Tulare</text><text class="lake-lbl" x="52" y="${n1(lakeCy + 9)}" text-anchor="middle">Lake bed</text>`;
  // rivers run west out of the Sierra; Kings and Tule end in the lake bed
  const rivers = g.rivers.map((r, i) => {
    const y = Y(r.mi);
    const toLake = r === kings || r === tule;
    const ex = toLake ? 92 : 0, ey = toLake ? lakeCy + (r === kings ? -18 : 18) : y + (i % 2 ? 14 : -10);
    const d = `M${W - 20 - ridge(r.mi, g.len) * 70 + 4} ${n1(y - 8)} C${W - 120} ${n1(y + 10)} ${LX + 40} ${n1(y - 8)} ${LX} ${n1(y)} S${n1(ex + 30)} ${n1(ey)} ${n1(ex)} ${n1(ey)}`;
    return `<path class="river-v${r.big ? '' : ' small'}" d="${d}"/><text class="river-lbl" x="8" y="${n1(!toLake ? y - 14 : r === kings ? y - 14 : y + 22)}">${esc(r.label)}</text>`;
  }).join('');
  // towns to the east of the line
  const towns = g.towns.map((tw) => {
    const y = Y(tw.mi);
    const name = tw.name === 'Wasco' ? 'Wasco' : tw.name;
    const blob = tw.big ? `<circle class="city" cx="${LX + 6}" cy="${n1(y)}" r="16"/>` : `<circle class="city" cx="${LX + 4}" cy="${n1(y)}" r="7"/>`;
    return `${blob}<text class="callout" x="${LX + 26}" y="${n1(y + 6)}">${esc(name)}</text>`;
  }).join('');
  // track: rails down the page
  const laid = g.t.laid > 0 ? `<line class="rail laid" y1="${n1(Y(g.laidFrom))}" y2="${n1(Y(g.laidTo))}" x1="${LX}" x2="${LX}"/>` : '';
  const rug = g.S.map((st) => {
    const y = Y(st.mi);
    return st.status === 'complete'
      ? `<g class="s done" tabindex="0" data-tip="${esc(g.tip(st))}"><rect class="hit" x="${LX - 22}" y="${n1(y - 2.5)}" width="14" height="5"/><line x1="${LX - 16}" x2="${LX - 10}" y1="${n1(y)}" y2="${n1(y)}"/></g>`
      : `<g class="s wip" tabindex="0" data-tip="${esc(g.tip(st))}"><circle class="hit" cx="${LX - 14}" cy="${n1(y)}" r="5"/><circle cx="${LX - 14}" cy="${n1(y)}" r="3.2"/></g>`;
  }).join('');
  const ry = Y(g.railheadMi);
  const pillTxt = `TRACK · ${g.t.laid} MI`;
  const pw = pillTxt.length * 7 + 16;
  const marker = `<g class="marker" tabindex="0" data-tip="${g.railheadTip}">
      ${g.t.laid === 0 ? `<circle class="pulse" cx="${LX}" cy="${n1(ry)}" r="6"/>` : ''}<circle class="dot" cx="${LX}" cy="${n1(ry)}" r="4.5"/>
      <line class="leader" x1="${LX + 6}" x2="${LX + 26}" y1="${n1(ry)}" y2="${n1(ry - 22)}"/>
      <rect class="pill-bg" x="${LX + 26}" y="${n1(ry - 34)}" width="${pw}" height="20" rx="4"/>
      <text class="pill-txt" x="${LX + 26 + pw / 2}" y="${n1(ry - 20)}" text-anchor="middle">${pillTxt}</text></g>`;
  return `
      <svg class="hero-v" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(g.t.headline)}. Map of the ${g.len} miles from Madera south to Poplar Avenue, between the Sierra Nevada and the Tulare Lake bed. ${g.nC} of ${g.S.length} major structures complete, ${g.nU} underway.">
        <rect class="floor" x="0" y="0" width="${W}" height="${H}"/>
        ${sierra}
        <text class="region" transform="translate(${W - 26} ${n1(Y(g.len * 0.62))}) rotate(90)" text-anchor="middle">SIERRA NEVADA</text>
        ${lake}${rivers}
        <line class="rail" x1="${LX}" x2="${LX}" y1="${y0}" y2="${y1}"/>
        ${laid}${rug}${towns}${marker}
        <text class="end-lbl" x="${LX}" y="${y1 + 18}" text-anchor="middle">Poplar Ave</text>
        <text class="end-lbl" x="14" y="22">N ↑</text>
      </svg>`;
}

export function heroKey() {
  return `<div class="hero-key">
      <span><svg viewBox="0 0 16 16"><line x1="8" x2="8" y1="3" y2="13" class="k-done"/></svg>Structure complete</span>
      <span><svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="3.5" class="k-wip"/></svg>Structure underway</span>
      <span><i class="k-ghost"></i>Track not yet laid</span>
      <span><i class="k-laid"></i>Track laid</span>
    </div>`;
}
