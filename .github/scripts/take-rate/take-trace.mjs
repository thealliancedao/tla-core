#!/usr/bin/env node
// take-trace.mjs 1.0.1 (2026-12-13) — what the take-rate recipient did with what it received.
// The Take Rate tab says of 22 pools "moved out": the LP the take sent is no longer held there. That is read from balances. This
// job reads the transactions behind it: every transaction in which the recipient contract itself acted (a DAO acts only when a
// passed proposal is executed), and from each one what left the recipient, what came in, and which contracts were called.
// The owner (13 Dec 2026): "you can use the archive node for anything you need … let's try and get everything we can".
//
// ONE search, paged: wasm._contract_address='<recipient>' oldest first. No block walk, no state read, no per-hash reads.
// SAFETY (the archive node is a courtesy): one request at a time, REQ_DELAY_MS apart (default 500); the first request only asks
// how many there are, and the job STOPS THERE if that is more than MAX_TXS (default 3,000) — a size nobody expected is not
// paged through; at most LIMIT requests a run (default 80, ceiling 200); it stops at the second 429 / 5xx (after one 30 s wait),
// at 3 failures in a row, or after MAX_MINUTES (default 20). No retry loop: a re-run continues from the pages already kept.
// The node's address is never printed. Memos are never read or stored; the wallet that pressed "execute" is not stored.
// Writes tla-take-rate/trace-txs.json.gz.
import fs from 'fs'; import path from 'path'; import zlib from 'zlib'; import { fileURLToPath } from 'url';
import { eventsOf } from './take-history.mjs';
const core = process.env.CORE || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const ARCHIVE = String(process.env.ARCHIVE_LCD || '').replace(/\/+$/, '');
const num = (v, d) => (Number.isFinite(Number(v)) && String(v).trim() !== '' ? Number(v) : d);
const LIMIT = Math.min(200, Math.max(1, num(process.env.LIMIT, 80))), PAGE = Math.min(100, Math.max(5, num(process.env.PAGE_SIZE, 50))), DELAY = Math.max(300, num(process.env.REQ_DELAY_MS, 500));
const MAX_MS = Math.min(60, Math.max(1, num(process.env.MAX_MINUTES, 20))) * 60000, MAX_TXS = Math.min(10000, Math.max(1, num(process.env.MAX_TXS, 3000))), DRY = process.env.DRY_RUN === '1', COUNT_ONLY = process.env.COUNT_ONLY === '1';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); const t0 = Date.now();
const redact = (s) => { let o = String(s); if (ARCHIVE) { o = o.split(ARCHIVE).join('<archive>'); try { o = o.split(new URL(ARCHIVE).host).join('<archive>'); } catch { } } return o; };
const OUT = 'tla-take-rate/trace-txs.json.gz';

/** attributes of one event split where a new `start` key begins — a node's logs join every wasm / transfer event of a message into one */
export function chunks(a, start) { const out = []; let cur = null; for (const kv of a) { if (kv[0] === start || !cur) { cur = []; out.push(cur); } cur.push(kv); } return out; }
/** attributes split where a key comes round again — one bank transfer is recipient + sender + amount in whatever order the node gives them */
export function groups(a) { const out = []; let cur = null, has = null; for (const kv of a) { if (!cur || has.has(kv[0])) { cur = []; has = new Set(); out.push(cur); } cur.push(kv); has.add(kv[0]); } return out; }
const CW20_MOVES = new Set(['transfer', 'send', 'transfer_from', 'send_from', 'burn', 'burn_from', 'mint']);
/** one transaction → { t, h, proposals, out: [[asset, amount, to]], in: [[asset, amount, from]], calls: [[contract, action]], msgs: [[contract, top key]] } — R is the recipient */
export function parseTrace(tr, R) {
  const evs = eventsOf(tr), out = [], inn = [], calls = [], seen = new Set(), props = new Set();
  for (const e of evs) {
    if (e.type === 'wasm') for (const c of chunks(e.a, '_contract_address')) { const g = (k) => (c.find((x) => x[0] === k) || [])[1]; const addr = g('_contract_address'), act = g('action') || g('method');
      if (g('proposal_id') && (addr === R || act === 'execute')) props.add(String(g('proposal_id')));
      if (addr && act) { const k = addr + '|' + act; if (!seen.has(k)) { seen.add(k); calls.push([addr, act]); } }
      if (addr && CW20_MOVES.has(act) && /^\d+$/.test(String(g('amount') || ''))) { const from = g('from') || g('owner') || (act === 'mint' ? null : g('by')), to = g('to') || g('recipient') || null;
        if (from === R) out.push(['cw20:' + addr, g('amount'), act.startsWith('burn') ? 'burned' : to]); else if (to === R) inn.push(['cw20:' + addr, g('amount'), act === 'mint' ? 'minted' : from]); } }
    if (e.type === 'transfer') for (const c of groups(e.a)) { const g = (k) => (c.find((x) => x[0] === k) || [])[1]; const to = g('recipient'), from = g('sender'); if (from !== R && to !== R) continue; if (from === to) continue;
      for (const coin of String(g('amount') || '').split(',')) { const m = coin.match(/^(\d+)(.+)$/); if (!m) continue; if (from === R) out.push(['native:' + m[2], m[1], to]); else inn.push(['native:' + m[2], m[1], from]); } }
  }
  const msgs = []; for (const m of (tr.tx && tr.tx.body && tr.tx.body.messages) || []) { if (m.contract && m.msg && typeof m.msg === 'object') msgs.push([m.contract, Object.keys(m.msg)[0] || '']); else msgs.push([null, String(m['@type'] || '').split('.').pop()]); }
  const tk = evs.filter((e) => e.type === 'transfer').slice(0, 1).map((e) => e.a.slice(0, 6).map((x) => x[0]).join(','))[0] || null;
  return { t: tr.timestamp, h: Number(tr.height), transfer_keys: tk, ok: Number(tr.code || 0) === 0, proposals: [...props], out, in: inn, calls, msgs };
}

const PARSER = 2;
const load = () => { try { return JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(core, OUT))).toString('utf8')); } catch { return { schemaVersion: 1, recipient: null, total: null, pages_done: [], page_size: PAGE, txs: {} }; } };
async function get(url) { const r = await fetch(url, { headers: { Accept: 'application/json', 'User-Agent': 'tla-take-trace/1.0' }, signal: AbortSignal.timeout(60000) }); const text = await r.text(); let j = null; try { j = JSON.parse(text); } catch { } return { status: r.status, j }; }

async function main() {
  if (!ARCHIVE) throw new Error('ARCHIVE_LCD is not set');
  const R = JSON.parse(fs.readFileSync(path.join(core, 'tla-take-rate/current.json'), 'utf8')).now.recipient.address; if (!/^terra1[0-9a-z]{58}$/.test(R)) throw new Error('the recipient on record is not a contract address');
  let store = load(); if (store.recipient !== R || store.page_size !== PAGE || store.parser !== PARSER) store = { schemaVersion: 1, parser: PARSER, recipient: R, total: null, pages_done: [], page_size: PAGE, txs: {} };
  const stats = { requests: 0, failed: 0, pages_read: 0, stopped: null }; const cond = `wasm._contract_address='${R}'`;
  let dialect = null, total = null, waited = false, streak = 0;
  const ask = async (url) => { if (stats.requests >= LIMIT) { stats.stopped = `request limit of this run (${LIMIT})`; return null; } if (Date.now() - t0 > MAX_MS) { stats.stopped = 'time limit of this run'; return null; }
    await sleep(DELAY); stats.requests++;
    try { const r = await get(url); if (r.status === 200 && r.j) { streak = 0; return r; }
      if (r.status === 429 || r.status >= 500) { if (waited) { stats.stopped = `the archive node answered ${r.status} twice — stopped so as not to press it`; return null; } waited = true; await sleep(30000); }
      stats.failed++; streak++; return r; } catch (e) { stats.failed++; streak++; console.log('  read failed: ' + redact(e.message).slice(0, 120)); return { status: 0, j: null }; } };
  // 1. how many — and which way this node wants the search written
  for (const d of ['query', 'events']) { const r = await ask(`${ARCHIVE}/cosmos/tx/v1beta1/txs?${d}=${encodeURIComponent(cond)}&order_by=ORDER_BY_ASC&page=1&limit=1`); if (!r) break;
    if (r.status === 200 && r.j) { const t = Number(r.j.total ?? (r.j.pagination && r.j.pagination.total)); if (Number.isFinite(t)) { dialect = d; total = t; break; } } }
  if (dialect == null) { console.log(JSON.stringify({ stats, error: 'the node did not answer the search with a total — nothing read' })); process.exit(stats.stopped ? 0 : 1); }
  store.total = total; const pages = Math.ceil(total / PAGE); console.log(JSON.stringify({ transactions_in_which_the_recipient_acted: total, pages, page_size: PAGE }));
  if (total > MAX_TXS) { console.log(`more than MAX_TXS (${MAX_TXS}) — not paged through; nothing read`); return; }
  if (COUNT_ONLY) return;
  // 2. the pages, oldest first; a page already kept is not asked again (the last page always is: it may have grown)
  for (let p = 1; p <= pages; p++) { if (store.pages_done.includes(p) && p < pages) continue; if (streak >= 3) { stats.stopped = '3 failures in a row — stopped'; break; }
    const r = await ask(`${ARCHIVE}/cosmos/tx/v1beta1/txs?${dialect}=${encodeURIComponent(cond)}&order_by=ORDER_BY_ASC&page=${p}&limit=${PAGE}`); if (!r) break; if (r.status !== 200 || !r.j) continue;
    const list = r.j.tx_responses || []; if (!list.length) { stats.stopped = `page ${p} came back empty — stopped`; break; }
    for (const tr of list) store.txs[tr.txhash] = parseTrace(tr, R); stats.pages_read++; if (!store.pages_done.includes(p) && list.length === PAGE) store.pages_done.push(p); }
  const have = Object.keys(store.txs).length, ts = Object.values(store.txs).map((x) => x.t).sort();
  console.log(JSON.stringify({ stats, kept: have, of: total, first: ts[0] || null, last: ts[ts.length - 1] || null, with_something_leaving: Object.values(store.txs).filter((x) => x.out.length).length, with_something_arriving: Object.values(store.txs).filter((x) => x.in.length).length, transfer_key_orders: [...new Set(Object.values(store.txs).map((x) => x.transfer_keys))].slice(0, 6) }, null, 1));
  if (DRY) { console.log('dry run — nothing written'); return; }
  store.readAt = new Date().toISOString(); fs.mkdirSync(path.join(core, 'tla-take-rate'), { recursive: true }); fs.writeFileSync(path.join(core, OUT), zlib.gzipSync(Buffer.from(JSON.stringify(store)), { level: 9 }));
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch((e) => { console.error(redact(e.stack || e.message)); process.exit(1); });
