#!/usr/bin/env node
// take-counters.mjs 1.0.0 (2026-12-13) — the take rate, week by week, from the staking contracts' OWN counters.
// Why: the weekly record holds under half of the distribution transactions (the keeper distributes every four hours; the record
// kept about 2.8 a day), so adding up transactions gives 45% of what the contracts say was sent. The contracts keep a running
// total per LP token — `taken` (accrued) and `harvested` (sent to the take recipient). Reading that total as it stood at the
// start of every round gives the exact curve, with 4 reads a round instead of thousands of transactions.
//
// Reads, at the height of each round start already listed in dex-data/state-history/index.json (Sept 2024 →):
//   each of the four staking contracts · { whitelisted_asset_details: {} } · header x-cosmos-block-height
// → tla-take-rate/counters.json. About 119 rounds × 4 = 476 state reads for the whole history.
// SAFETY (the archive node is a courtesy): one request at a time, REQ_DELAY_MS apart (default 300); at most LIMIT requests a run
// (default 600); stops at 8 failures in a row, at a second 429 / 5xx after one 30 s wait, or after MAX_MINUTES (default 30).
// A chain answer ("not found", "unknown variant", pruned height) is recorded and NEVER retried. Rounds already read are skipped,
// so a second run only reads what is left. The node's address is never printed.
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const core = process.env.CORE || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const ARCHIVE = String(process.env.ARCHIVE_LCD || '').replace(/\/+$/, '');
const LIMIT = Math.min(800, Math.max(0, Number(process.env.LIMIT ?? 600))), DELAY = Math.max(200, Number(process.env.REQ_DELAY_MS || 300)), MAX_MS = Math.min(60, Math.max(1, Number(process.env.MAX_MINUTES || 30))) * 60000, DRY = process.env.DRY_RUN === '1';
const ONLY = String(process.env.EPOCHS || '').split(',').map((s) => Number(s.trim())).filter((n) => n > 0);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); const t0 = Date.now();
const redact = (s) => { let o = String(s); if (ARCHIVE) { o = o.split(ARCHIVE).join('<archive>'); try { o = o.split(new URL(ARCHIVE).host).join('<archive>'); } catch { } } return o; };
export const BUCKETS = { stable: 'terra1v399cx9drllm70wxfsgvfe694tdsd9x96p9ha36w7muffe4znlusqswspq', project: 'terra1awq6t7jfakg9wfjn40fk3wzwmd57mvrqtt3a39z9rmet7wdjj3ysgw3lpa', bluechip: 'terra14mmvqn0kthw6sre75vku263lafn5655mkjdejqjedjga4cw0qx2qlf4arv', single: 'terra1qdz5qgafx88kp5mf6m2tah8742g4u5g2cek0m3jrgssexexk7g4qw6e23k' };
/** the contract's answer → { assetKey: [taken, harvested, whitelisted 0|1, yearly rate] }; anything else is refused, not guessed */
export function parseDetails(data) {
  if (!Array.isArray(data)) throw new Error('not a list'); const out = {};
  for (const w of data) { const i = w && (w.info || w.asset), c = (w && w.config) || w || {}; const k = i && i.cw20 ? 'cw20:' + i.cw20 : i && i.native ? 'native:' + i.native : null;
    if (!k || !/^\d+$/.test(String(c.taken)) || !/^\d+$/.test(String(c.harvested))) throw new Error('a row without an asset or its counters'); out[k] = [String(c.taken), String(c.harvested), w.whitelisted ? 1 : 0, c.yearly_take_rate != null ? String(c.yearly_take_rate) : null]; }
  return out;
}
const FILE = 'tla-take-rate/counters.json';
async function main() {
  if (!ARCHIVE) { console.error('ARCHIVE_LCD is not set'); process.exit(1); }
  const ix = JSON.parse(fs.readFileSync(path.join(core, 'dex-data/state-history/index.json'), 'utf8'));
  let doc; try { doc = JSON.parse(fs.readFileSync(path.join(core, FILE), 'utf8')); } catch { doc = { schemaVersion: 1, version: 'take-counters-1.0.0', epochs: {} }; }
  const q = encodeURIComponent(Buffer.from(JSON.stringify({ whitelisted_asset_details: {} })).toString('base64'));
  const stats = { rounds_listed: ix.epochs.length, read: 0, chain_said_no: 0, failed: 0, requests: 0, stopped: null }; let streak = 0, waited = false;
  outer: for (const e of ix.epochs.filter((x) => x.height && (!ONLY.length || ONLY.includes(x.epoch))).sort((a, b) => b.epoch - a.epoch)) {   // newest first
    const E = (doc.epochs[e.epoch] ??= { height: e.height, start: e.start_time, rows: {}, no: {} });
    for (const [b, addr] of Object.entries(BUCKETS)) { if (E.rows[b] || E.no[b]) continue;
      if (Date.now() - t0 > MAX_MS) { stats.stopped = 'time limit of this run'; break outer; } if (stats.requests >= LIMIT) { stats.stopped = `request limit of this run (${LIMIT})`; break outer; }
      await sleep(DELAY); stats.requests++;
      try { const r = await fetch(`${ARCHIVE}/cosmwasm/wasm/v1/contract/${addr}/smart/${q}`, { headers: { Accept: 'application/json', 'User-Agent': 'tla-take-counters/1.0', 'x-cosmos-block-height': String(e.height) }, signal: AbortSignal.timeout(30000) });
        const text = await r.text(); let j = null; try { j = JSON.parse(text); } catch { }
        if (r.status === 200 && j && j.data) { E.rows[b] = parseDetails(j.data); stats.read++; streak = 0; continue; }
        if (r.status === 429 || r.status >= 502) { if (waited) { stats.stopped = `the archive node answered ${r.status} twice — stopped so as not to press it`; break outer; } waited = true; await sleep(30000); stats.failed++; streak++; }
        else { E.no[b] = redact((j && j.message) || text).slice(0, 160); stats.chain_said_no++; streak = 0; }   // the chain's own answer (contract not there yet, old code without this query, pruned height): kept, not retried
      } catch (err) { stats.failed++; streak++; console.log('  read failed: ' + redact(err.message).slice(0, 120)); }
      if (streak >= 8) { stats.stopped = '8 failures in a row — stopped'; break outer; } } }
  for (const k of Object.keys(doc.epochs)) if (!Object.keys(doc.epochs[k].rows).length && !Object.keys(doc.epochs[k].no).length) delete doc.epochs[k];
  doc.builtAt = new Date().toISOString(); const done = Object.values(doc.epochs).filter((x) => Object.keys(x.rows).length + Object.keys(x.no).length === 4).length;
  const sample = Object.entries(doc.epochs).sort((a, b) => a[0] - b[0]).filter((_, i, a) => i === 0 || i === a.length - 1).map(([n, x]) => ({ round: Number(n), height: x.height, buckets: Object.fromEntries(Object.entries(x.rows).map(([b, r]) => [b, Object.keys(r).length])), no: x.no }));
  console.log(JSON.stringify({ stats, rounds_complete: done, sample }, null, 1));
  if (DRY) { console.log('dry run — nothing written'); return; }
  fs.mkdirSync(path.join(core, 'tla-take-rate'), { recursive: true }); fs.writeFileSync(path.join(core, FILE), JSON.stringify(doc));
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch((e) => { console.error(redact(e.stack || e.message)); process.exit(1); });
