// Hand-drawn style graphics: route profile, California map, system layers,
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
    <div class="camap-wrap">
    <svg class="camap" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="map-desc">
      <desc id="map-desc">Stylized map of California with the Phase 1 route from San Francisco through the Central Valley to Los Angeles and Anaheim, colored by construction stage, and dotted Phase 2 extensions to Sacramento and San Diego.</desc>
      ${outline}
      ${phase2}${secs}${stns}${p2}
    </svg>
    </div>
    <p class="note">Phase 1, 494 miles. Dotted: Phase 2 extensions to Sacramento and San Diego, with no funding or timeline. Hover or tap a section for its status.</p>`;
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

  // Cross-section, looking down the line. Numbered badges match the rows. Status classes
  // colour each part: active = filled, pending = tinted with an outline, later = dashed outline.
  const st = Object.fromEntries(systems.layers.map((l) => [l.id, l.status]));
  const A = 120, B = 200, G = 18;            // track centres, half gauge
  const badge = (n, x, y) => `<g class="badge"><circle cx="${x}" cy="${y}" r="8.5"/><text x="${x}" y="${y + 3.6}" text-anchor="middle">${n}</text></g>`;
  const rails = (c) => [c - G, c + G].map((x) => `<rect class="rail ${st.track}" x="${x - 2.5}" y="140" width="5" height="6" rx="1"/>`).join('');
  const mast = (x, c, dir) => `
        <line x1="${x}" x2="${x}" y1="160" y2="40"/>
        <line x1="${x}" x2="${c + dir * 10}" y1="48" y2="48"/>
        <line x1="${x}" x2="${c - dir * 16}" y1="62" y2="48"/>
        <line x1="${c}" x2="${c}" y1="48" y2="74"/>
        <line class="wire" x1="${c - 7}" x2="${c + 7}" y1="74" y2="74"/>`;
  const xs = `
    <svg class="xsec" viewBox="0 0 330 222" role="img" aria-label="Cross-section of the high-speed rail line: an earth embankment (built), ballast, ties and two tracks on top (starting), overhead power masts and wires (not started), a signals and communications cabinet beside the line (not started), and a train drawing power from the wire (testing from 2030).">
      <rect class="earth" x="0" y="200" width="330" height="22"/>
      <line class="ground" x1="0" x2="330" y1="200" y2="200"/>
      <path class="part ${st.guideway}" d="M22 200 L64 160 L256 160 L298 200 Z"/>
      <path class="part ${st.track}" d="M80 160 L90 150 L230 150 L240 160 Z"/>
      <rect class="tie ${st.track}" x="${A - 30}" y="146" width="60" height="4" rx="1"/>
      <rect class="tie ${st.track}" x="${B - 30}" y="146" width="60" height="4" rx="1"/>
      ${rails(A)}${rails(B)}
      <g class="part-line ${st.power}">${mast(70, A, 1)}${mast(250, B, -1)}</g>
      <g class="part-line ${st.signals}">
        <rect x="302" y="176" width="20" height="24" rx="2"/>
        <line x1="312" x2="312" y1="176" y2="154"/><path d="M306 158 L312 154 L318 158"/>
        <line class="cable" x1="302" x2="252" y1="196" y2="168"/>
      </g>
      <g class="part ${st.testing} train">
        <path class="body" d="M${A - 27} 134 L${A - 27} 114 Q${A - 26} 92 ${A - 8} 90 L${A + 8} 90 Q${A + 26} 92 ${A + 27} 114 L${A + 27} 134 Z"/>
        <path class="win" d="M${A - 19} 110 Q${A - 17} 99 ${A - 6} 98 L${A + 6} 98 Q${A + 17} 99 ${A + 19} 110 Z"/>
        <path class="bogie" d="M${A - 22} 134 L${A + 22} 134 L${A + 18} 139 L${A - 18} 139 Z"/>
        <path class="pant" d="M${A - 8} 90 L${A} 80 L${A + 8} 90 M${A} 80 L${A} 75 M${A - 6} 75 L${A + 6} 75"/>
      </g>
      ${badge(1, 160, 182)}${badge(2, 160, 136)}${badge(3, 70, 26)}${badge(4, 312, 140)}${badge(5, A, 124)}
    </svg>`;

  return `
  <section class="card" aria-labelledby="layers-h">
    <div class="card-head"><div><p class="eyebrow">Layer by layer</p><h2 id="layers-h">What's built on the 119 miles</h2></div></div>
    <div class="layers">
      <div class="xsec-wrap">${xs}<div class="legend xsec-key"><span><i class="k-built"></i>Built</span><span><i class="k-started"></i>Starting</span><span><i class="k-later"></i>Not started</span></div><p class="small muted">Cross-section, not to scale. The numbers match the list.</p></div>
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
  const W = 640, H = 300, L = 46, R = 14, T = 18, B = 34;
  const [spent, plan, avail] = c.series;
  const years = c.series.flatMap((s) => s.points.map((p) => p.year));
  const xmin = Math.floor(Math.min(...years)), xmax = Math.ceil(Math.max(...years));
  const ymax = Math.ceil(Math.max(...c.series.flatMap((s) => s.points.map((p) => p.value))) / 5) * 5;
  const X = (v) => L + ((v - xmin) / (xmax - xmin)) * (W - L - R);
  const Y = (v) => T + (1 - v / ymax) * (H - T - B);
  const line = (pts) => pts.map((p, i) => `${i ? 'L' : 'M'}${n1(X(p.year))} ${n1(Y(p.value))}`).join(' ');
  const grid = [...Array(Math.floor(ymax / 10) + 1)].map((_, i) => i * 10).map((v) => `<line class="gridline" x1="${L}" x2="${W - R}" y1="${n1(Y(v))}" y2="${n1(Y(v))}"/><text class="tick" x="${L - 8}" y="${n1(Y(v) + 4)}" text-anchor="end">$${v}B</text>`).join('');
  const xt = [...Array(xmax - xmin + 1)].map((_, i) => xmin + i).filter((y) => y % 4 === 2).map((y) => `<text class="tick" x="${n1(X(y))}" y="${H - B + 18}" text-anchor="middle">${y}</text>`).join('');
  // invisible hover targets on each data point
  const hits = c.series.map((s) => s.points.map((p) => `<g data-tip="${esc(`<strong>${s.legend || s.label}, ${p.label || p.year}</strong>$${p.value}B${p.note ? '. ' + p.note : ''}`)}" tabindex="0"><circle class="hit" cx="${n1(X(p.year))}" cy="${n1(Y(p.value))}" r="10"/></g>`).join('')).join('');

  // where planned spending passes the money available
  const at = (pts, x) => lerp(pts.map((p) => [p.year, p.value]), x);
  let cross = null;
  for (let x = plan.points[0].year; x <= plan.points[plan.points.length - 1].year; x += 0.01) {
    if (at(plan.points, x) >= at(avail.points, x)) { cross = { x, v: at(plan.points, x) }; break; }
  }
  // money available: a shaded area under its line, from today on
  const ap = avail.points;
  const area = `<path class="avail-area" d="${line(ap)} L${n1(X(ap[ap.length - 1].year))} ${n1(Y(0))} L${n1(X(ap[0].year))} ${n1(Y(0))} Z"/>`;
  // bracket: the gap today between spent and money available is the cash on hand
  const now = spent.points[spent.points.length - 1], a0 = ap[0];
  const bx = X(now.year) - 7;
  const bracket = `<g class="bracket"><path d="M${n1(bx + 4)} ${n1(Y(a0.value))} h-4 V${n1(Y(now.value))} h4"/><text x="${n1(bx - 5)}" y="${n1((Y(a0.value) + Y(now.value)) / 2 + 4)}" text-anchor="end">$${(a0.value - now.value).toFixed(1)}B cash today</text></g>`;
  const end = (s) => s.points[s.points.length - 1];
  const mk = cross && c.marker ? `<g data-tip="${esc(`<strong>${c.marker.label}</strong>${c.marker.detail}`)}" tabindex="0">
      <line class="ref" x1="${n1(X(cross.x))}" x2="${n1(X(cross.x))}" y1="${n1(Y(cross.v) - 8)}" y2="${T + 18}"/>
      <text class="vlabel" x="${n1(X(cross.x) - 6)}" y="${T + 12}" text-anchor="end">${esc(c.marker.label)}</text>
      <circle class="cross" cx="${n1(X(cross.x))}" cy="${n1(Y(cross.v))}" r="5.5"/></g>` : '';
  const legend = `<div class="legend runway-legend">
      <span><i class="k-spent"></i>${esc(spent.legend || spent.label)}</span>
      <span><i class="k-plan"></i>${esc(plan.legend || plan.label)}</span>
      <span><i class="k-avail"></i>${esc(avail.legend || avail.label)}</span></div>`;
  return `
    <h3 class="subhead">${esc(c.title)}</h3>
    <p class="small muted runway-lede">${esc(c.lede || '')}</p>
    ${legend}
    <div class="scroll-x fit end">
      <svg class="chart runway" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(c.aria)}">
        ${grid}${area}<line class="baseline" x1="${L}" x2="${W - R}" y1="${H - B}" y2="${H - B}"/>${xt}
        <path class="series avail" d="${line(ap)}"/>
        <path class="series" d="${line(spent.points)}"/>
        <path class="series proj" d="${line(plan.points)}"/>
        <circle class="now" cx="${n1(X(now.year))}" cy="${n1(Y(now.value))}" r="4"/>
        <text class="slabel" x="${n1(X(now.year) + 8)}" y="${n1(Y(now.value) + 20)}">${esc(spent.label)}: $${now.value}B</text>
        <text class="slabel plan" x="${n1(X(end(plan).year) - 4)}" y="${n1(Y(end(plan).value) - 10)}" text-anchor="end">${esc(plan.label)}</text>
        <text class="slabel avail" x="${n1(X(end(avail).year) - 4)}" y="${n1(Y(end(avail).value) + 28)}" text-anchor="end">${esc(avail.label)}</text>
        ${bracket}${mk}${hits}
      </svg>
    </div>
    <p class="note">${esc(c.note)} ${src(c.sources)}</p>`;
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
const panJS = `(function(){document.querySelectorAll('.pan').forEach(function(p){function u(){p.classList.toggle('more-left',p.scrollLeft>4);p.classList.toggle('more-right',p.scrollLeft+p.clientWidth<p.scrollWidth-4);var h=p.closest('.hero-card');if(h&&p.dataset.moved)h.classList.add('panned');}p.scrollLeft=p.scrollWidth;p.addEventListener('touchstart',function(){p.dataset.moved=1},{passive:true});p.addEventListener('wheel',function(){p.dataset.moved=1},{passive:true});p.addEventListener('scroll',u,{passive:true});addEventListener('resize',u);u();});})();`;

// Town skylines: a small vocabulary of shapes (houses, trees, blocks, towers, water towers,
// silos) composed per town. Stylized, not portraits of real buildings.
const SHAPES = {
  house: (x, b) => [10, `M${x} ${b}v-6l5-5l5 5v6z`],
  house2: (x, b) => [13, `M${x} ${b}v-8l6.5-5l6.5 5v8z`],
  tree: (x, b) => [9, `M${x + 4} ${b}v-5h1v5z M${x + 4.5} ${b - 4}a4.5 4.5 0 1 1 0.01 0z`],
  block: (x, b, w = 12, h = 10) => [w + 1, `M${x} ${b}v-${h}h${w}v${h}z`],
  tower: (x, b, w = 9, h = 26) => [w + 1, `M${x} ${b}v-${h}h${w}v${h}z M${x + 2} ${b - h}v-3h${w - 4}v3z`],
  spire: (x, b, w = 11, h = 34) => [w + 1, `M${x} ${b}v-${h}h${w}v${h}z M${x + 2} ${b - h}v-4h${w - 4}v4z M${x + w / 2 - 0.6} ${b - h - 4}v-7h1.2v7z`],
  water: (x, b) => [12, `M${x + 2} ${b}l2.4-12h1.2l-2 12z M${x + 10} ${b}l-2.4-12h-1.2l2 12z M${x + 1} ${b - 12}h10v-6l-5-3l-5 3z`],
  silo: (x, b, h = 16) => [8, `M${x} ${b}v-${h}a3.5 3 0 0 1 7 0v${h}z`],
  elevator: (x, b) => [12, `M${x} ${b}v-16h6v-6h5v22z`],
  dome: (x, b) => [18, `M${x} ${b}v-10h17v10z M${x + 4} ${b - 10}a4.5 5 0 0 1 9 0z M${x + 8} ${b - 15}v-4h1v4z`],
  gap: (x) => [3, ''],
};
const TOWN_SKY = {
  Madera: ['tree', 'house', 'house2', 'water', 'block', 'tree', 'house'],
  Fresno: ['tree', 'house', ['block', 14, 8], ['tower', 9, 20], ['block', 10, 14], ['spire', 11, 36], ['tower', 9, 27], ['block', 14, 12], ['tower', 8, 17], 'tree', 'house2', 'tree'],
  Hanford: ['tree', 'house', 'dome', 'house2', 'tree'],
  Corcoran: ['house', 'tree', ['silo', 18], ['silo', 18], 'elevator', 'gap', 'house'],
  Wasco: ['tree', 'house', 'water', 'house2', 'tree'],
};
function skyline(name, cx, base) {
  const spec = TOWN_SKY[name] || ['house', 'tree', 'house'];
  const parts = spec.map((s) => (Array.isArray(s) ? s : [s]));
  const width = parts.reduce((a, [k, ...r]) => a + SHAPES[k](0, 0, ...r)[0], 0);
  let x = cx - width / 2, d = '', top = 0;
  for (const [k, ...r] of parts) {
    const [w, p] = SHAPES[k](x, base, ...r);
    d += p + ' ';
    x += w;
  }
  const H = { Fresno: 47, Madera: 21, Hanford: 19, Corcoran: 24, Wasco: 21 };
  top = base - (H[name] || 14);
  return { d, top };
}

// Structures: one short tick per structure below the track, dark when complete, orange
// while underway.
function structureMarks(g, X, TRACK) {
  return [...g.S].sort((a, b) => a.mi - b.mi).map((st) => {
    const x = n1(X(st.mi));
    return `<g class="s ${st.status === 'complete' ? 'done' : 'wip'}" tabindex="0" data-tip="${esc(g.tip(st))}"><rect class="hit" x="${n1(X(st.mi) - 2.5)}" y="${TRACK + 5}" width="5" height="14"/><line x1="${x}" x2="${x}" y1="${TRACK + 7}" y2="${TRACK + 17}"/></g>`;
  }).join('');
}

export function heroHorizontal() {
  const g = heroGeo();
  const W = 960, H = 320, x0 = 70, x1 = 890;
  const X = (mi) => x0 + (mi / g.len) * (x1 - x0);
  const HOR = 150, TRACK = 222, LBL = 30;

  // Sierra skyline on the horizon (continues past both ends of the 119 miles)
  const pts = [];
  for (let m = -14; m <= g.len + 14; m += 1) pts.push([X(m), HOR - 8 - ridge(m, g.len) * 70]);
  const sierra = `<path class="mtn" d="M0 ${HOR} L${smooth(pts, 0.6).slice(1)} L${W} ${HOR} Z"/>`;
  // rivers run out of the mountains toward the viewer, widening as they come
  const rivers = g.rivers.map((r, i) => {
    const x = X(r.mi), w0 = r.big ? 1.5 : 1, w1 = r.big ? 9 : 5, wig = (i % 2 ? 1 : -1) * 10;
    const d = `M${n1(x - 4 - w0)} ${HOR} C${n1(x - 10 - w0 + wig)} ${HOR + 30} ${n1(x + 6 - w1 - wig)} ${H - 50} ${n1(x - w1)} ${H} L${n1(x + w1)} ${H} C${n1(x + 6 + w1 - wig)} ${H - 50} ${n1(x - 10 + w0 + wig)} ${HOR + 30} ${n1(x - 4 + w0)} ${HOR} Z`;
    return `<path class="river" d="${d}"/><text class="river-lbl" x="${n1(x + w1 + 4)}" y="${H - 10}">${esc(r.label)}</text>`;
  }).join('');
  // towns: skylines behind the line, labelled along the top
  const rows = [];
  const towns = g.towns.map((tw) => {
    const x = X(tw.mi);
    const sky = skyline(tw.name, x, TRACK - 6);
    const name = tw.name === 'Wasco' ? 'Wasco railhead' : tw.name;
    const w = name.length * 9.5;
    const l = x - w / 2;
    const row = placeRow(rows, l, l + w, 14);
    const ly = LBL + row * 22;
    return `<path class="town" d="${sky.d}"/><line class="leader" x1="${n1(x)}" x2="${n1(x)}" y1="${ly + 6}" y2="${n1(sky.top - 3)}"/><text class="callout" x="${n1(x)}" y="${ly}" text-anchor="middle">${esc(name)}</text>`;
  }).join('');

  // the line continues beyond the 119 miles toward San Francisco and Los Angeles
  const ends = `<line class="beyond" x1="8" x2="${x0 - 6}" y1="${TRACK}" y2="${TRACK}"/><line class="beyond" x1="${x1 + 6}" x2="${W - 8}" y1="${TRACK}" y2="${TRACK}"/>
    <line class="endcap" x1="${x0}" x2="${x0}" y1="${TRACK - 6}" y2="${TRACK + 6}"/><line class="endcap" x1="${x1}" x2="${x1}" y1="${TRACK - 6}" y2="${TRACK + 6}"/>
    <text class="end-lbl" x="8" y="${TRACK + 18}">← to SF</text><text class="end-lbl" x="${W - 8}" y="${TRACK + 18}" text-anchor="end">to LA →</text>`;
  const laid = g.t.laid > 0 ? `<line class="rail laid" x1="${n1(X(g.laidFrom))}" x2="${n1(X(g.laidTo))}" y1="${TRACK}" y2="${TRACK}"/>` : '';
  // track-laying pill at the railhead, like a TBM marker
  const rx = X(g.railheadMi);
  const pillTxt = `TRACK · ${g.t.laid} MI`;
  const pw = pillTxt.length * 7 + 16;
  const marker = `<g class="marker" tabindex="0" data-tip="${g.railheadTip}">
      ${g.t.laid === 0 ? `<circle class="pulse" cx="${n1(rx)}" cy="${TRACK}" r="6"/>` : ''}<circle class="dot" cx="${n1(rx)}" cy="${TRACK}" r="4.5"/>
      <line class="stem" x1="${n1(rx)}" x2="${n1(rx)}" y1="${TRACK - 46}" y2="${TRACK - 6}"/>
      <rect class="pill-bg" x="${n1(rx - pw + 12)}" y="${TRACK - 66}" width="${pw}" height="20" rx="4"/>
      <text class="pill-txt" x="${n1(rx - pw / 2 + 12)}" y="${TRACK - 52}" text-anchor="middle">${pillTxt}</text></g>`;

  return `
    <div class="pan" tabindex="0" role="group" aria-label="The 119 miles under construction">
      <svg class="hero-h" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(g.t.headline)}. Panorama of the ${g.len} miles from Madera to Poplar Avenue, on the way from San Francisco to Los Angeles, looking east to the Sierra Nevada, crossing the San Joaquin, Kings and Tule rivers. ${g.nC} of ${g.S.length} major structures complete, ${g.nU} underway.">
        <rect class="sky" x="0" y="0" width="${W}" height="${HOR}"/>
        ${sierra}
        <text class="region" x="${n1(X(g.len * 0.8))}" y="${HOR - 18}" text-anchor="middle">SIERRA NEVADA</text>
        <rect class="floor" x="0" y="${HOR}" width="${W}" height="${H - HOR}"/>
        <text class="region" x="${n1(X(33))}" y="${H - 30}" text-anchor="middle">SAN JOAQUIN VALLEY</text>
        ${rivers}${towns}
        ${ends}
        <line class="rail" x1="${x0}" x2="${x1}" y1="${TRACK}" y2="${TRACK}"/>
        ${laid}${structureMarks(g, X, TRACK)}${marker}
      </svg>
    </div>
    <script>${panJS}</script>`;
}

export function heroKey() {
  const sample = (cls) => `<svg viewBox="0 0 16 16"><line x1="8" x2="8" y1="2" y2="14" class="${cls}"/></svg>`;
  return `<div class="hero-key">
      <span>${sample('k-done')}Structure complete</span>
      <span>${sample('k-wip')}Structure underway</span>
      <span><i class="k-ghost"></i>Track not yet laid</span>
      <span><i class="k-laid"></i>Track laid</span>
    </div>`;
}
