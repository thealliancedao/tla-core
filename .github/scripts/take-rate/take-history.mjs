#!/usr/bin/env node
// take-history.mjs 1.0.0 (2026-12-13) — the take rate, transaction by transaction, since the first distribution (3 Sep 2024).
// The owner (12–13 Dec 2026): "how much was earned from the LPs for the chain … what it has looked like over time" and
// "you can use the archive node for anything you need".
//
// The hashes are already known: every `distribute_take_rate` event in tla-voting/events/rewards carries its tx hash. This
// script re-reads each of those transactions ONCE for what the weekly record did not keep: the `take` attributes (asset and
// amount, per bucket) and the address the take was sent to. In this order, cheapest first:
//   1. archive/fcd/lp-*  — transactions already stored in this repo (no network);
//   2. a public node     — recent transactions (it keeps a rolling window);
//   3. ARCHIVE_LCD       — only what 1 and 2 do not have. ONE GET per transaction by hash; no block walk, no state read.
// SAFETY (the archive node is a courtesy): one request at a time, REQ_DELAY_MS apart (default 300); at most LIMIT archive
// requests a run (default 2,500 — the whole job is about 1,900); it STOPS at 8 failures in a row, at the first 429 or 5xx
// after one 30 s wait, or after MAX_MINUTES (default 40). It never retries a hash more than twice in a run and never loops:
// a re-run continues where this one stopped (parsed transactions are kept in tla-take-rate/txs.json.gz). The node's address is
// never printed.
// Writes tla-take-rate/txs.json.gz (per tx) and tla-take-rate/daily.json (per day, per asset), with a reconciliation against
// the staking contracts' own `harvested` counters when the probe fixture is present.
import fs from 'fs'; import path from 'path'; import zlib from 'zlib'; import { fileURLToPath } from 'url';
const core = process.env.CORE || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const ARCHIVE = String(process.env.ARCHIVE_LCD || '').replace(/\/+$/, ''), PUBLIC = String(process.env.PUBLIC_LCDS || 'https://terra-lcd.publicnode.com,https://phoenix-lcd.terra.dev').split(',').map((s) => s.trim().replace(/\/+$/, '')).filter(Boolean);
const LIMIT = Math.min(3000, Math.max(0, Number(process.env.LIMIT ?? 2500))), DELAY = Math.max(200, Number(process.env.REQ_DELAY_MS || 300)), MAX_MS = Math.min(120, Math.max(1, Number(process.env.MAX_MINUTES || 40))) * 60000;
const ONLY_LOCAL = process.env.ONLY_LOCAL === '1', DRY = process.env.DRY_RUN === '1', PUBLIC_DAYS = 21;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); const t0 = Date.now();
const redact = (s) => { let o = String(s); if (ARCHIVE) { o = o.split(ARCHIVE).join('<archive>'); try { o = o.split(new URL(ARCHIVE).host).join('<archive>'); } catch { } } return o; };
export const STAKING = { terra1v399cx9drllm70wxfsgvfe694tdsd9x96p9ha36w7muffe4znlusqswspq: 'stable', terra1awq6t7jfakg9wfjn40fk3wzwmd57mvrqtt3a39z9rmet7wdjj3ysgw3lpa: 'project', terra14mmvqn0kthw6sre75vku263lafn5655mkjdejqjedjga4cw0qx2qlf4arv: 'bluechip', terra1qdz5qgafx88kp5mf6m2tah8742g4u5g2cek0m3jrgssexexk7g4qw6e23k: 'single' };

// ── parse one transaction ───────────────────────────────────────────────────────────────────────────────────────────────────
const b64 = (s) => { try { const d = Buffer.from(String(s), 'base64'); return d.toString('base64').replace(/=+$/, '') === String(s).replace(/=+$/, '') && /^[\x20-\x7e]*$/.test(d.toString('utf8')) ? d.toString('utf8') : null; } catch { return null; } };
/** every event of a tx as { type, a: [[key, value], …] } — from the logs when the node gives them (always plain text), else the events (decoded when they are base64) */
export function eventsOf(tr) {
  const out = []; const logs = Array.isArray(tr.logs) ? tr.logs : [];
  if (logs.length && logs.some((l) => (l.events || []).length)) { for (const l of logs) for (const e of l.events || []) out.push({ type: e.type, a: (e.attributes || []).map((x) => [x.key, x.value]) }); return out; }
  const evs = tr.events || []; const enc = evs.length && evs.every((e) => (e.attributes || []).every((x) => b64(x.key) != null)) && evs.some((e) => (e.attributes || []).some((x) => ['action', '_contract_address', 'sender'].includes(b64(x.key))));
  for (const e of evs) out.push({ type: e.type, a: (e.attributes || []).map((x) => (enc ? [b64(x.key), b64(x.value) ?? ''] : [x.key, x.value])) });
  return out;
}
/** → { takes: [[bucket, assetKey, amountString], …], to: [addresses the staking contracts sent an LP token to] } or null when the tx holds no take */
export function parseTake(tr) {
  const evs = eventsOf(tr), takes = [], to = new Set(), assets = new Set();
  for (const e of evs) { if (e.type !== 'wasm') continue; const A = e.a, addr = (A.find((x) => x[0] === '_contract_address') || [])[1], act = (A.find((x) => x[0] === 'action') || [])[1];
    if (act !== 'asset/distribute_take_rate' || !STAKING[addr]) continue;
    for (const [k, v] of A) { if (k !== 'take') continue; const m = String(v).match(/^((?:cw20|native):.+):(\d+)$/); if (!m) throw new Error('a take attribute this script does not understand: ' + String(v).slice(0, 80)); takes.push([STAKING[addr], m[1], m[2]]); assets.add(m[1]); } }
  if (!takes.length) return null;
  for (const e of evs) { const g = (k) => (e.a.find((x) => x[0] === k) || [])[1];
    if (e.type === 'wasm' && g('action') === 'transfer' && STAKING[g('from')] && assets.has('cw20:' + g('_contract_address')) && g('to')) to.add(g('to'));
    if (e.type === 'transfer' && STAKING[g('sender')] && g('recipient') && String(g('amount') || '').split(',').some((c) => { const m = c.match(/^\d+(.+)$/); return m && assets.has('native:' + m[1]); })) to.add(g('recipient')); }
  return { takes, to: [...to].sort() };
}

// ── the job ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────
const rd = (rel) => JSON.parse(fs.readFileSync(path.join(core, rel), 'utf8'));
function hashes() { const m = new Map(), dir = path.join(core, 'tla-voting/events/rewards');
  for (const y of fs.readdirSync(dir).filter((x) => /^\d{4}$/.test(x)).sort()) for (const f of fs.readdirSync(path.join(dir, y)).filter((x) => /^\d{2}\.json$/.test(x)).sort()) { const d = rd(`tla-voting/events/rewards/${y}/${f}`); for (const e of (Array.isArray(d) ? d : d.events) || []) if (e.type === 'distribute_take_rate' && e.tx_hash && !m.has(e.tx_hash)) m.set(e.tx_hash, { t: e.timestamp, h: e.height }); }
  return m; }
const TXS = 'tla-take-rate/txs.json.gz';
const loadTxs = () => { try { return JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(core, TXS))).toString('utf8')); } catch { return { schemaVersion: 1, txs: {} }; } };
async function get(url) { const r = await fetch(url, { headers: { Accept: 'application/json', 'User-Agent': 'tla-take-history/1.0' }, signal: AbortSignal.timeout(30000) }); const text = await r.text(); let j = null; try { j = JSON.parse(text); } catch { } return { status: r.status, j }; }

export function buildDaily(store, counters) {
  const assets = [], ai = new Map(), recips = [], ri = new Map(), days = {}; const idx = (arr, map, k) => { if (!map.has(k)) { map.set(k, arr.length); arr.push(k); } return map.get(k); };
  const life = {};   // `${bucket}|${asset}` → BigInt
  for (const [, x] of Object.entries(store.txs).sort((a, b) => (a[1].t < b[1].t ? -1 : 1))) { const d = String(x.t).slice(0, 10), D = (days[d] ??= { n: 0, take: {}, to: [] }); D.n++;
    for (const [b, a, amt] of x.takes) { const k = `${b}|${idx(assets, ai, a)}`; D.take[k] = String(BigInt(D.take[k] || 0) + BigInt(amt)); const L = `${b}|${a}`; life[L] = (life[L] || 0n) + BigInt(amt); }
    for (const r of x.to || []) { const i = idx(recips, ri, r); if (!D.to.includes(i)) D.to.push(i); } }
  let recon = null;
  if (counters) { recon = { read_at: counters.at, rows: 0, equal: 0, within_1pct: 0, off: [] };
    for (const [L, want] of Object.entries(counters.harvested)) { const have = life[L] || 0n, w = BigInt(want); if (w === 0n && have === 0n) continue; recon.rows++; const diff = have > w ? have - w : w - have;
      if (diff === 0n) recon.equal++; else if (diff * 100n <= (w > have ? w : have)) recon.within_1pct++; else recon.off.push({ asset: L, from_transactions: String(have), contract_harvested: String(w) }); } }
  const first = Object.keys(days).sort()[0] || null, last = Object.keys(days).sort().pop() || null;
  return { schemaVersion: 1, version: 'take-history-1.0.0', txs: Object.keys(store.txs).length, first_day: first, last_day: last, assets, recipients: recips, days, lifetime: Object.fromEntries(Object.entries(life).map(([k, v]) => [k, String(v)])), reconciliation: recon,
    how: 'one row a day: n = distribution transactions; take = "bucket|asset index" → LP-token units sent that day (the contracts\' own `take` attributes); to = indexes of the addresses they were sent to. lifetime = the sum per bucket and asset. reconciliation = that sum against each staking contract\'s `harvested` counter as read on read_at.' };
}

async function main() {
  const want = hashes(), store = loadTxs(); const stats = { known: want.size, had: 0, local: 0, public: 0, archive: 0, no_take: 0, failed: 0, stopped: null };
  const todo = new Map(); for (const [h, v] of want) { if (store.txs[h]) stats.had++; else todo.set(h, v); }
  const put = (h, tr, src) => { const p = parseTake(tr); if (!p) { store.txs[h] = { t: tr.timestamp || todo.get(h).t, h: Number(tr.height) || todo.get(h).h, takes: [], to: [], src }; stats.no_take++; } else store.txs[h] = { t: tr.timestamp || todo.get(h).t, h: Number(tr.height) || todo.get(h).h, takes: p.takes, to: p.to, src }; todo.delete(h); stats[src]++; };
  // 1. stored transactions
  const fcd = path.join(core, 'archive/fcd');
  if (todo.size && fs.existsSync(fcd)) for (const d of fs.readdirSync(fcd).filter((x) => /^lp-(stable|bluechip|project|single)$/.test(x))) for (const f of fs.readdirSync(path.join(fcd, d)).filter((x) => x.endsWith('.json.gz')).sort()) { if (!todo.size) break;
    let j; try { j = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(fcd, d, f))).toString('utf8')); } catch { continue; }
    for (const t of Array.isArray(j) ? j : j.txs || j.items || []) { const h = t.txhash || t.hash; if (todo.has(h)) put(h, t, 'local'); } }
  // 2 + 3. the network, one at a time
  if (!ONLY_LOCAL && todo.size) { let streak = 0, used = 0, waited = false; const cutoff = new Date(Date.now() - PUBLIC_DAYS * 864e5).toISOString();
    for (const [h, v] of [...todo].sort((a, b) => (a[1].t < b[1].t ? 1 : -1))) {   // newest first: the public node covers those
      if (Date.now() - t0 > MAX_MS) { stats.stopped = 'time limit of this run'; break; }
      const viaPublic = String(v.t) >= cutoff; let done = false;
      if (viaPublic) for (const base of PUBLIC) { await sleep(DELAY); try { const r = await get(`${base}/cosmos/tx/v1beta1/txs/${h}`); if (r.status === 200 && r.j && r.j.tx_response) { put(h, r.j.tx_response, 'public'); done = true; break; } } catch { } }
      if (done) continue;
      if (!ARCHIVE) { stats.failed++; continue; }
      if (used >= LIMIT) { stats.stopped = `archive request limit of this run (${LIMIT})`; break; }
      await sleep(DELAY); used++;
      try { const r = await get(`${ARCHIVE}/cosmos/tx/v1beta1/txs/${h}`);
        if (r.status === 200 && r.j && r.j.tx_response) { put(h, r.j.tx_response, 'archive'); streak = 0; continue; }
        if (r.status === 429 || r.status >= 500) { if (waited) { stats.stopped = `the archive node answered ${r.status} twice — stopped so as not to press it`; break; } waited = true; await sleep(30000); }
        stats.failed++; streak++; } catch (e) { stats.failed++; streak++; console.log('  read failed: ' + redact(e.message).slice(0, 120)); }
      if (streak >= 8) { stats.stopped = '8 failures in a row — stopped'; break; } }
    stats.archive_requests = used; }
  stats.left = todo.size;
  let counters = null; try { const p = rd('docs/fixtures/2026-12-13/take-rate-probe.json'); counters = { at: p.block_time, harvested: {} }; for (const [b, s] of Object.entries(p.staking)) for (const w of s.whitelisted_asset_details || []) { const k = w.info.cw20 ? 'cw20:' + w.info.cw20 : 'native:' + w.info.native; counters.harvested[`${b}|${k}`] = w.config.harvested; } } catch { }
  const daily = buildDaily(store, counters); daily.builtAt = new Date().toISOString(); daily.coverage = { transactions_on_the_weekly_record: want.size, read: Object.keys(store.txs).length, still_to_read: todo.size };
  console.log(JSON.stringify({ stats, days: Object.keys(daily.days).length, first: daily.first_day, last: daily.last_day, assets: daily.assets.length, recipients: daily.recipients, reconciliation: daily.reconciliation && { rows: daily.reconciliation.rows, equal: daily.reconciliation.equal, within_1pct: daily.reconciliation.within_1pct, off: daily.reconciliation.off.length } }, null, 1));
  if (DRY) { console.log('dry run — nothing written'); return; }
  fs.mkdirSync(path.join(core, 'tla-take-rate'), { recursive: true });
  fs.writeFileSync(path.join(core, TXS), zlib.gzipSync(Buffer.from(JSON.stringify(store)), { level: 9 })); fs.writeFileSync(path.join(core, 'tla-take-rate/daily.json'), JSON.stringify(daily));
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch((e) => { console.error(redact(e.stack || e.message)); process.exit(1); });
