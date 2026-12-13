#!/usr/bin/env node
// take-now.mjs 1.0.0 (2026-12-13) — the take rate TODAY, from a PUBLIC node (never the archive node): each staking contract's
// counters per LP token (`taken`, `harvested`), who the address book names as TAKE_RECIPIENT, and what that address holds —
// every LP token on the lists (cw20 balances and bank denoms), its coins, and whether it staked anything back.
// About 110 paced GETs. Writes tla-take-rate/now.json; and when the round it is read in has no row yet in
// tla-take-rate/counters.json, it adds one — so the weekly history goes on from here without the archive node.
import fs from 'fs'; import zlib from 'zlib'; import path from 'path'; import { fileURLToPath } from 'url';
const core = process.env.CORE || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const LCDS = (process.env.LCDS || 'https://terra-lcd.publicnode.com,https://phoenix-lcd.terra.dev').split(',');
for (const k of Object.keys(process.env)) if (/^ARCHIVE_/.test(k) && process.env[k]) { console.error('an archive setting is present — this script reads public nodes only'); process.exit(1); }
const GC = 'terra1hwxg6s732eparz3ys7sa4t5f64ngpd2w8syrca6z7ckv3fs9uqnsvrpcqa';
export const BUCKETS = { stable: 'terra1v399cx9drllm70wxfsgvfe694tdsd9x96p9ha36w7muffe4znlusqswspq', project: 'terra1awq6t7jfakg9wfjn40fk3wzwmd57mvrqtt3a39z9rmet7wdjj3ysgw3lpa', bluechip: 'terra14mmvqn0kthw6sre75vku263lafn5655mkjdejqjedjga4cw0qx2qlf4arv', single: 'terra1qdz5qgafx88kp5mf6m2tah8742g4u5g2cek0m3jrgssexexk7g4qw6e23k' };
const EPOCH0 = Date.UTC(2022, 9, 24); export const roundOf = (iso) => Math.floor((Date.parse(iso) - EPOCH0) / (7 * 864e5));
let requests = 0; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(p) { let last; for (let a = 0; a < 3; a++) for (const base of LCDS) { await sleep(350 + a * 800); requests++; try { const r = await fetch(base + p, { headers: { accept: 'application/json', 'user-agent': 'tla-take-now/1.0' }, signal: AbortSignal.timeout(20000) }); const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = null; } if (r.ok && j) return j; last = { __err: `HTTP ${r.status}` }; if (r.status === 400 || r.status === 404 || (j && /query wasm contract failed|unknown variant|not found/.test(j.message || ''))) return last;   /* the chain's own answer is not retried */ } catch (e) { last = { __err: String(e.message || e).slice(0, 120) }; } } return last; }
const smart = async (addr, msg) => { const r = await get(`/cosmwasm/wasm/v1/contract/${addr}/smart/${Buffer.from(JSON.stringify(msg)).toString('base64')}`); return r.__err ? r : r.data; };
const keyOf = (i) => (i && i.cw20 ? 'cw20:' + i.cw20 : i && i.native ? 'native:' + i.native : null);
/** [{info, config:{taken, harvested, yearly_take_rate}, whitelisted}] → { key: [taken, harvested, listed 0|1, rate] } — refused if a row is not understood */
export function parseDetails(data) { if (!Array.isArray(data)) throw new Error('counters: not a list'); const out = {}; for (const w of data) { const k = keyOf(w && (w.info || w.asset)), c = (w && w.config) || {}; if (!k || !/^\d+$/.test(String(c.taken)) || !/^\d+$/.test(String(c.harvested))) throw new Error('counters: a row without an asset or its counters'); out[k] = [String(c.taken), String(c.harvested), w.whitelisted ? 1 : 0, c.yearly_take_rate != null ? String(c.yearly_take_rate) : null]; } return out; }
/** add this read to the weekly counters when its round has no complete row yet */
export function foldIntoCounters(counters, now) { const n = roundOf(now.at); counters.epochs ??= {}; const E = counters.epochs[n]; if (E && Object.keys(E.rows || {}).length + Object.keys(E.no || {}).length >= 4) return false; if (Date.parse(now.at) - (EPOCH0 + n * 7 * 864e5) > 36 * 3600e3) return false;   /* a row stands for the START of a round: only a read in its first day and a half may fill it */ counters.epochs[n] = { height: now.height, start: new Date(EPOCH0 + n * 7 * 864e5).toISOString().slice(0, 19) + 'Z', read_at: now.at, rows: now.counters, no: {}, via: 'public node (take-now)' }; return true; }

async function main() {
  const blk = await get('/cosmos/base/tendermint/v1beta1/blocks/latest'); if (blk.__err) throw new Error('no block: ' + blk.__err);
  const out = { schemaVersion: 1, version: 'take-now-1.0.0', at: blk.block.header.time, height: Number(blk.block.header.height), counters: {}, recipient: null, holdings: {}, coins: [], staked_back: {} };
  for (const [b, addr] of Object.entries(BUCKETS)) { const d = await smart(addr, { whitelisted_asset_details: {} }); if (!d || d.__err) throw new Error(`${b}: counters not read (${d && d.__err})`); out.counters[b] = parseDetails(d); }
  const book = await smart(GC, { all_addresses: { limit: 100 } }); const rows = Array.isArray(book) ? book : (book && book.addresses) || []; const tr = rows.find((r) => Array.isArray(r) && r[0] === 'TAKE_RECIPIENT');
  if (!tr || typeof tr[1] !== 'string') throw new Error('the address book names no TAKE_RECIPIENT'); const R = tr[1];
  const info = await get(`/cosmwasm/wasm/v1/contract/${R}`), ds = await smart(R, { dump_state: {} });
  out.recipient = { address: R, is_contract: !info.__err, name: ds && !ds.__err && ds.config ? ds.config.name : null, code_id: info.contract_info ? info.contract_info.code_id : null, also_admin_of_the_staking_contracts: null };
  { const i = await get(`/cosmwasm/wasm/v1/contract/${BUCKETS.stable}`); out.recipient.also_admin_of_the_staking_contracts = i.contract_info ? i.contract_info.admin === R : null; }
  const assets = new Set(); for (const r of Object.values(out.counters)) for (const k of Object.keys(r)) assets.add(k);
  const bank = {}; { let key = ''; for (let p = 0; p < 6; p++) { const r = await get(`/cosmos/bank/v1beta1/balances/${R}?pagination.limit=200${key ? `&pagination.key=${encodeURIComponent(key)}` : ''}`); if (r.__err) throw new Error('recipient coins not read: ' + r.__err); for (const c of r.balances || []) bank['native:' + c.denom] = c.amount; key = r.pagination && r.pagination.next_key; if (!key) break; } }
  for (const k of assets) { if (k.startsWith('cw20:')) { const r = await smart(k.slice(5), { balance: { address: R } }); if (!r || r.__err || !/^\d+$/.test(String(r.balance))) { (out.balances_not_read ??= []).push(k); continue; }   /* one listed asset is a pair contract, not a token: it has no balance to ask for */ if (BigInt(r.balance) > 0n) out.holdings[k] = r.balance; } else if (bank[k] && BigInt(bank[k]) > 0n) out.holdings[k] = bank[k]; }
  out.coins = Object.entries(bank).filter(([k]) => !assets.has(k) && !/\/uLP$/.test(k)).map(([k, v]) => ({ denom: k.slice(7), amount: v }));
  out.other_lp_tokens = Object.entries(bank).filter(([k]) => !assets.has(k) && /\/uLP$/.test(k)).map(([k, v]) => ({ denom: k.slice(7), amount: v }));
  for (const [b, addr] of Object.entries(BUCKETS)) { const r = await smart(addr, { all_staked_balances: { address: R } }); out.staked_back[b] = Array.isArray(r) ? r.length : null; }
  // the titles of the proposals behind the kept trace transactions — each asked ONCE, then kept (public record; the title only, as the DAO wrote it)
  let titles = 0; try { const tr = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(core, 'tla-take-rate/trace-txs.json.gz'))).toString('utf8')), f = path.join(core, 'tla-take-rate/trace-proposals.json'); let P; try { P = JSON.parse(fs.readFileSync(f, 'utf8')); } catch { P = { schemaVersion: 1, module: null, proposals: {} }; }
    if (tr.proposal_module && /^terra1[0-9a-z]{58}$/.test(tr.proposal_module)) { P.module = tr.proposal_module; const want = [...new Set(Object.values(tr.txs || {}).flatMap((x) => x.proposals || []))].filter((id) => /^\d+$/.test(id) && !P.proposals[id]).slice(0, 30);
      for (const id of want) { const r = await smart(P.module, { proposal: { proposal_id: Number(id) } }); const pr = r && !r.__err && (r.proposal || r); if (pr && typeof pr.title === 'string') { P.proposals[id] = { title: pr.title.replace(/\s+/g, ' ').trim().slice(0, 200), status: typeof pr.status === 'string' ? pr.status : null }; titles++; } }
      if (titles) fs.writeFileSync(f, JSON.stringify(P)); } } catch (e) { console.error('proposal titles not read: ' + e.message); }
  out.requests = requests;
  fs.mkdirSync(path.join(core, 'tla-take-rate'), { recursive: true }); fs.writeFileSync(path.join(core, 'tla-take-rate/now.json'), JSON.stringify(out));
  let folded = false; try { const f = path.join(core, 'tla-take-rate/counters.json'); const c = JSON.parse(fs.readFileSync(f, 'utf8')); folded = foldIntoCounters(c, out); if (folded) fs.writeFileSync(f, JSON.stringify(c)); } catch { }
  console.log(JSON.stringify({ at: out.at, height: out.height, recipient: out.recipient, assets: assets.size, holdings: Object.keys(out.holdings).length, coins: out.coins.length, staked_back: out.staked_back, round: roundOf(out.at), added_to_weekly_counters: folded, proposal_titles_read: titles, requests }));
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch((e) => { console.error(e.message); process.exit(1); });
