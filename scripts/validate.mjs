// Checks data/*.json for the mistakes that are easy to make when updating by hand.
// Exit code 1 on errors; warnings are printed but don't fail. Run: npm run validate
import { readFile, readdir } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const load = async (name) => JSON.parse(await readFile(new URL(`data/${name}.json`, root), 'utf8'));
const errors = [];
const warnings = [];
const err = (m) => errors.push(m);
const warn = (m) => warnings.push(m);

const today = new Date().toISOString().slice(0, 10);
const isoDate = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
const daysAgo = (iso) => Math.round((Date.parse(today) - Date.parse(iso)) / 86400000);

// Every file must parse.
const files = (await readdir(new URL('data/', root))).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5));
const data = {};
for (const f of files) {
  try { data[f] = await load(f); } catch (e) { err(`data/${f}.json does not parse: ${e.message}`); }
}
if (errors.length) { report(); process.exit(1); }

const { sources, site, metrics, timeline, money, oig, schedule, packages, corridor } = data;

// --- sources.json: ids are used, URLs are https, titles exist
const used = new Map(); // id -> where
function walk(node, path) {
  if (Array.isArray(node)) node.forEach((n, i) => walk(n, `${path}[${i}]`));
  else if (node && typeof node === 'object') {
    for (const [k, v] of Object.entries(node)) {
      if (k === 'sources' && Array.isArray(v)) {
        if (!v.length) warn(`${path}.sources is empty`);
        for (const id of v) {
          if (!sources[id]) err(`${path} cites unknown source id "${id}" (add it to data/sources.json)`);
          else used.set(id, [...(used.get(id) || []), path]);
        }
      } else walk(v, `${path}.${k}`);
    }
  }
}
for (const [name, doc] of Object.entries(data)) if (!['sources', 'feeds', 'site'].includes(name)) walk(doc, name);
for (const [id, s] of Object.entries(sources)) {
  if (!s.title || !s.url) err(`sources.${id} needs both title and url`);
  else if (!/^https:\/\//.test(s.url)) warn(`sources.${id} url is not https: ${s.url}`);
  if (!used.has(id)) warn(`sources.${id} is not cited anywhere (it is listed on the About page only)`);
}
// The route diagram cites these two directly in build.mjs.
for (const id of ['oct29', 'nov12']) if (!sources[id]) err(`build.mjs cites source "${id}" directly; keep it in sources.json or update corridorDiagram()`);

// --- asOf dates everywhere: valid ISO, not in the future, not stale
function checkAsOf(node, path) {
  if (Array.isArray(node)) node.forEach((n, i) => checkAsOf(n, `${path}[${i}]`));
  else if (node && typeof node === 'object') {
    for (const [k, v] of Object.entries(node)) {
      if (k === 'asOf') {
        if (!isoDate(v)) err(`${path}.asOf "${v}" is not a YYYY-MM-DD date`);
        else if (v > today) err(`${path}.asOf ${v} is in the future`);
        else if (daysAgo(v) > 120) warn(`${path}.asOf is ${daysAgo(v)} days old (${v}); check for a newer figure`);
      } else checkAsOf(v, `${path}.${k}`);
    }
  }
}
for (const name of ['metrics', 'money', 'oig']) checkAsOf(data[name], name);

// --- site.json
if (!isoDate(site.dataReviewed)) err(`site.dataReviewed "${site.dataReviewed}" is not a YYYY-MM-DD date`);
else if (site.dataReviewed > today) err('site.dataReviewed is in the future');
else if (daysAgo(site.dataReviewed) > 45) warn(`site.dataReviewed is ${daysAgo(site.dataReviewed)} days old; bump it after reviewing the numbers`);

// --- metrics.json
const t = metrics.track;
if (!(t.laid >= 0 && t.laid <= t.total)) err(`metrics.track.laid (${t.laid}) must be between 0 and total (${t.total})`);
if (t.laid > 0 && t.statusTone === 'pending') err('metrics.track.laid > 0 but statusTone is still "pending"; set it to "active" and update status/headline');
if (t.laid === 0 && /laid/i.test(t.headline) && !/no /i.test(t.headline)) warn('metrics.track.headline may not match laid = 0');
for (const c of metrics.counters) {
  if (typeof c.value !== 'number') err(`metrics.counters[${c.id}].value must be a number`);
  if (c.of != null && c.value > c.of) err(`metrics.counters[${c.id}] value ${c.value} exceeds of ${c.of}`);
  if (!c.display) err(`metrics.counters[${c.id}] needs display text`);
}
if (!(metrics.service.target >= new Date().getFullYear())) warn(`metrics.service.target ${metrics.service.target} is not in the future`);

// --- timeline.json
const statuses = new Set(['done', 'active', 'next', 'later']);
for (const c of timeline.checklist) if (!statuses.has(c.status)) err(`timeline.checklist "${c.step}" has unknown status "${c.status}" (use ${[...statuses].join('/')})`);
const recentDates = timeline.recent.map((r) => r.date);
for (const d of recentDates) if (!isoDate(d)) err(`timeline.recent date "${d}" is not YYYY-MM-DD`);
if (recentDates.some((d, i) => i && d > recentDates[i - 1])) err('timeline.recent must be sorted newest first');
if (recentDates[0] && daysAgo(recentDates[0]) > 60) warn(`timeline.recent's newest item is ${daysAgo(recentDates[0])} days old`);
for (const u of timeline.upcoming) if (!u.date || !u.label) err(`timeline.upcoming item is missing date or label: ${JSON.stringify(u)}`);

// --- money.json
if (money.gap) {
  for (const b of money.gap.bars) {
    if (b.parts) {
      const sum = b.parts.reduce((a, p) => a + p.value, 0);
      if (Math.abs(sum - b.value) > 0.01) err(`money.gap bar "${b.label}" parts sum to ${sum}, not ${b.value}`);
    }
  }
}
for (const e of money.federal?.events || []) if (!['award', 'cut', 'info'].includes(e.kind)) err(`money.federal event "${e.label}" has unknown kind "${e.kind}" (award, cut or info; styled in styles.css)`);

// --- oig.json
for (const f of oig.findings) if (!['critical', 'serious', 'warning'].includes(f.tone)) err(`oig finding "${f.headline}" has unknown tone "${f.tone}"`);

// --- schedule.json
const pts = schedule.points.filter((p) => !p.risk);
if (pts.some((p, i) => i && p.planYear < pts[i - 1].planYear)) err('schedule.points must be in plan-year order');
for (const p of schedule.points) if (p.serviceHigh && p.serviceHigh < p.service) err(`schedule point "${p.plan}" has serviceHigh below service`);

// --- packages.json
const pkgStatus = new Set(['complete', 'active', 'starting', 'procuring', 'design', 'pending', 'later', 'next', 'done']);
for (const p of packages.packages) if (!pkgStatus.has(p.status)) err(`packages "${p.name}" has unknown status "${p.status}"`);

// --- corridor.json
const stageIds = new Set(corridor.stages.map((s) => s.id));
for (const s of corridor.sections) {
  if (!stageIds.has(s.stage)) err(`corridor section "${s.name}" uses unknown stage "${s.stage}"`);
  if (!(s.from < s.to)) err(`corridor section "${s.name}" has from >= to`);
}
const secs = [...corridor.sections].sort((a, b) => a.from - b.from);
for (let i = 1; i < secs.length; i++) if (secs[i].from !== secs[i - 1].to) warn(`corridor sections "${secs[i - 1].name}" and "${secs[i].name}" do not meet (${secs[i - 1].to} vs ${secs[i].from})`);
const f = corridor.focus;
if (f && f.to - f.from !== metrics.track.total) warn(`corridor.focus spans ${f.to - f.from} mi but metrics.track.total is ${metrics.track.total}`);

// Consistency between files that quote the same number.
const structures = metrics.counters.find((c) => c.id === 'structures');
if (structures) {
  const text = `${timeline.checklist.map((c) => c.detail).join(' ')} ${corridor.sections.map((s) => s.detail).join(' ')}`;
  const nums = [...text.matchAll(/(\d+)\+? structures (?:and|done|complete)/g)].map((m) => Number(m[1]));
  for (const n of nums) if (n !== structures.value) warn(`a checklist/corridor detail says "${n} structures" but metrics says ${structures.value}; keep the prose in step`);
}

report();
process.exit(errors.length ? 1 : 0);

function report() {
  for (const w of warnings) console.log(`warn  ${w}`);
  for (const e of errors) console.log(`error ${e}`);
  console.log(errors.length ? `\n${errors.length} error(s), ${warnings.length} warning(s)` : `OK: data/ is consistent (${warnings.length} warning(s))`);
}
