#!/usr/bin/env node
// take-rate-probe.mjs 1.0.0 (2026-12-13) — ONE-TIME, READ-ONLY. The owner's question: how much has the TLA take rate collected
// from the LPs, and where is it now? It reads, from a PUBLIC node only (paced GETs, never the archive node):
//   · the address book (global config): every role — which address is the take recipient;
//   · each bucket's staking contract: config, and `whitelisted_asset_details` — per LP the yearly take rate and the contract's
//     own counters `taken` and `harvested`; `total_staked_balances`;
//   · the address the take is sent to today (seen in a distribute_take_rate transaction of 2026-12-13): what it is, its coin
//     balances, its balance of every LP token on the lists, and what it has staked back in each bucket.
// Contracts and role holders keep their address (the address book publishes them); a plain account is written "<wallet>".
// No verdict: answers only.
import fs from 'fs';
const LCDS = (process.env.LCDS || 'https://terra-lcd.publicnode.com,https://phoenix-lcd.terra.dev').split(','), OUT = process.env.OUT || 'take-rate-probe.json';
const GC = 'terra1hwxg6s732eparz3ys7sa4t5f64ngpd2w8syrca6z7ckv3fs9uqnsvrpcqa';
const STAKING = { stable: 'terra1v399cx9drllm70wxfsgvfe694tdsd9x96p9ha36w7muffe4znlusqswspq', project: 'terra1awq6t7jfakg9wfjn40fk3wzwmd57mvrqtt3a39z9rmet7wdjj3ysgw3lpa', bluechip: 'terra14mmvqn0kthw6sre75vku263lafn5655mkjdejqjedjga4cw0qx2qlf4arv', single: 'terra1qdz5qgafx88kp5mf6m2tah8742g4u5g2cek0m3jrgssexexk7g4qw6e23k' };
const SEEN_RECIPIENT = 'terra1k8ug6dkzntczfzn76wsh24tdjmx944yj6mk063wum7n20cwd7lxq4lppjg';
let requests = 0; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(path) { let last; for (let a = 0; a < 3; a++) for (const base of LCDS) { await sleep(350 + a * 800); requests++; try { const r = await fetch(base + path, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(20000) }); const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = null; } if (r.ok && j) return j; last = { __err: `HTTP ${r.status} ${(j && j.message) || t.slice(0, 200)}` }; if (r.status === 400 || r.status === 404 || (j && /query wasm contract failed|unknown variant|not found/.test(j.message || ''))) return last; } catch (e) { last = { __err: String(e.message || e).slice(0, 200) }; } } return last; }
const smart = async (addr, msg) => { const r = await get(`/cosmwasm/wasm/v1/contract/${addr}/smart/${Buffer.from(JSON.stringify(msg)).toString('base64')}`); return r.__err ? r : r.data; };
const raw = async (addr, key) => { const r = await get(`/cosmwasm/wasm/v1/contract/${addr}/raw/${Buffer.from(key).toString('base64')}`); if (r.__err) return r; if (!r.data) return null; try { return JSON.parse(Buffer.from(r.data, 'base64').toString('utf8')); } catch { return '<binary>'; } };
const info = async (addr) => { const r = await get(`/cosmwasm/wasm/v1/contract/${addr}`); return r.__err ? r : r.contract_info && { code_id: r.contract_info.code_id, admin: r.contract_info.admin || null, creator: mask(r.contract_info.creator), label: r.contract_info.label }; };
const mask = (a) => (typeof a === 'string' && a.startsWith('terra1') && a.length <= 44 ? '<wallet>' : a);
const maskDeep = (o) => (typeof o === 'string' ? mask(o) : Array.isArray(o) ? o.map(maskDeep) : o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).map(([k, v]) => [mask(k), maskDeep(v)])) : o);
const assetKey = (a) => (a && a.cw20 ? `cw20:${a.cw20}` : a && a.native ? `native:${a.native}` : JSON.stringify(a));
const main = async () => {
  const out = { probe: 'take-rate', version: '1.0.0', started_at: new Date().toISOString(), note: 'Read-only answers of a public node. No verdict.' };
  const blk = await get('/cosmos/base/tendermint/v1beta1/blocks/latest'); out.height = blk.__err ? null : Number(blk.block.header.height); out.block_time = blk.__err ? null : blk.block.header.time;
  const book = []; { let after = null; for (let p = 0; p < 10; p++) { const r = await smart(GC, { all_addresses: { limit: 100, ...(after ? { start_after: after } : {}) } }); if (!r || r.__err) { book.push({ __err: r && r.__err }); break; } const rows = Array.isArray(r) ? r : r.addresses || []; book.push(...rows); if (rows.length < 100) break; after = Array.isArray(rows[rows.length - 1]) ? rows[rows.length - 1][0] : null; if (!after) break; } }
  out.address_book = { contract: GC, entries: book };
  const lps = new Set(); out.staking = {};
  for (const [bucket, addr] of Object.entries(STAKING)) {
    const details = await smart(addr, { whitelisted_asset_details: {} });
    out.staking[bucket] = { contract: addr, info: await info(addr), contract_version: await raw(addr, 'contract_info'), config: await smart(addr, { config: {} }), whitelisted_asset_details: details, total_staked_balances: await smart(addr, { total_staked_balances: {} }) };
    if (Array.isArray(details)) for (const d of details) lps.add(assetKey(d.info || d.asset || d));
  }
  // every address that could be the take recipient: the one seen on chain today + any address-book entry whose role names it
  const roleOf = (e) => (Array.isArray(e) ? e : [e && (e.address_type || e.key || e.name), e && (e.address || e.addr || e.value)]);
  const named = book.map(roleOf).filter(([k]) => typeof k === 'string' && /take|fee|treasury|collector|recipient/i.test(k)).map(([k, v]) => ({ role: k, address: v }));
  out.take_recipient_candidates = { seen_in_tx_2026_12_13: SEEN_RECIPIENT, named_in_address_book: named };
  const holders = [...new Set([SEEN_RECIPIENT, ...named.map((n) => n.address).filter((a) => typeof a === 'string' && a.startsWith('terra1') && a.length > 44)])];
  out.holders = {};
  for (const h of holders) {
    const o = { address: h, info: await info(h), dao_dump_state: null, bank_balances: null, cw20_lp_balances: {}, staked_in_tla: {} };
    const ds = await smart(h, { dump_state: {} }); o.dao_dump_state = ds && !ds.__err ? { name: ds.config && ds.config.name, description: ds.config && ds.config.description, voting_module: ds.voting_module, proposal_modules: (ds.proposal_modules || []).map((m) => m.address), admin: ds.admin, version: ds.version } : ds;
    const bal = []; { let key = ''; for (let p = 0; p < 6; p++) { const r = await get(`/cosmos/bank/v1beta1/balances/${h}?pagination.limit=200${key ? `&pagination.key=${encodeURIComponent(key)}` : ''}`); if (r.__err) { bal.push(r); break; } bal.push(...(r.balances || [])); key = r.pagination && r.pagination.next_key; if (!key) break; } }
    o.bank_balances = bal;
    for (const k of lps) if (k.startsWith('cw20:')) { const r = await smart(k.slice(5), { balance: { address: h } }); o.cw20_lp_balances[k] = r && !r.__err ? r.balance : r; }
    for (const [bucket, addr] of Object.entries(STAKING)) o.staked_in_tla[bucket] = await smart(addr, { all_staked_balances: { address: h } });
    out.holders[h] = o;
  }
  // what each cw20 LP token is (name + the pair that mints it)
  out.lp_tokens = {};
  for (const k of lps) if (k.startsWith('cw20:')) { const a = k.slice(5); const ti = await smart(a, { token_info: {} }), mi = await smart(a, { minter: {} }); out.lp_tokens[k] = { name: ti && ti.name, symbol: ti && ti.symbol, decimals: ti && ti.decimals, total_supply: ti && ti.total_supply, minter: mi && mi.minter }; }
  out.finished_at = new Date().toISOString(); out.requests = requests;
  fs.writeFileSync(OUT, JSON.stringify(maskDeep(out), null, 1) + '\n');
  console.log(JSON.stringify({ height: out.height, book: book.length, lps: lps.size, holders, requests }));
};
main().catch((e) => { console.error(e); process.exit(1); });
