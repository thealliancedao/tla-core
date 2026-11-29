#!/usr/bin/env node
// controls-probe.mjs 1.1.0 (2026-11-29; 1.1.0 adds the hub's validator-vote and proposal-vote contracts) — ONE-TIME, READ-ONLY. Who holds which control over the Alliance's vote, as the contracts
// themselves answer today. The owner's question: the aDAO treasury locks ampLUNA and votes — who could change the rules of that,
// or keep an account out? It reads, from a PUBLIC node only (a few dozen paced GETs, never the archive node):
//   · the address book (global config): its owner and every role;
//   · the voting escrow: config (what may be locked, "decommissioned"), the blacklist, totals, the chain's admin of the contract;
//   · the gauge: config; the aDAO treasury's own vote record and locks;
//   · the ampLUNA hub: config and its plain stored settings (owner, operator, vote operator).
// A blacklisted plain account is written "<wallet>" (the count is what matters); contracts and role holders keep their address,
// as the address book already publishes them. No verdict: answers and counts only.
import fs from 'fs';
const LCDS = (process.env.LCDS || 'https://terra-lcd.publicnode.com,https://phoenix-lcd.terra.dev').split(','), OUT = process.env.OUT || 'tla-governance-controls-probe.json';
const GC = 'terra1hwxg6s732eparz3ys7sa4t5f64ngpd2w8syrca6z7ckv3fs9uqnsvrpcqa', VE = 'terra1uqhj8agyeaz8fu6mdggfuwr3lp32jlrx5hqag4jxexde92rzkamq3l62zg', GAUGE = 'terra1hfksrhchkmsj4qdq33wkksrslnfles6y2l77fmmzeep0xmq24l2smsd3lj';
const HUB = 'terra10788fkzah89xrdm27zkj5yvhj9x3494lxawzm5qq3vvxcqz2yzaqyd3enk', ADAO = 'terra1sffd4efk2jpdt894r04qwmtjqrrjfc52tmj6vkzjxqhd8qqu2drs3m5vzm';
let requests = 0; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(path) { let last; for (let a = 0; a < 3; a++) for (const base of LCDS) { await sleep(350 + a * 800); requests++; try { const r = await fetch(base + path, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(25000) }); const t = await r.text(); if (!r.ok) { last = `${r.status} ${t.slice(0, 400)}`; if (r.status === 400 || r.status === 404 || r.status === 500) return { __err: last }; continue; } return JSON.parse(t); } catch (e) { last = String(e.message || e).slice(0, 200); } } return { __err: last || 'no answer' }; }
const smart = async (addr, msg) => { const r = await get(`/cosmwasm/wasm/v1/contract/${addr}/smart/${Buffer.from(JSON.stringify(msg)).toString('base64')}`); return r.__err ? r : r.data; };
const raw = async (addr, key) => { const r = await get(`/cosmwasm/wasm/v1/contract/${addr}/raw/${Buffer.from(key).toString('base64')}`); if (r.__err) return r; if (!r.data) return null; try { return JSON.parse(Buffer.from(r.data, 'base64').toString('utf8')); } catch { return '(not JSON)'; } };
const info = async (addr) => { const r = await get(`/cosmwasm/wasm/v1/contract/${addr}`); return r.__err ? r : r.contract_info && { code_id: r.contract_info.code_id, admin: r.contract_info.admin || null, creator: r.contract_info.creator, label: r.contract_info.label }; };
const mask = (a) => (typeof a === 'string' && a.startsWith('terra1') && a.length <= 44 ? '<wallet>' : a);
const main = async () => { const out = { probe: 'tla-governance-controls', version: '1.1.0', started_at: new Date().toISOString(), note: 'Read-only answers of a public node. No verdict.' };
  const blk = await get('/cosmos/base/tendermint/v1beta1/blocks/latest'); out.height = blk.__err ? null : Number(blk.block.header.height); out.block_time = blk.__err ? null : blk.block.header.time;
  const book = []; { let after = null; for (let p = 0; p < 10; p++) { const r = await smart(GC, { all_addresses: { limit: 100, ...(after ? { start_after: after } : {}) } }); if (!r || r.__err) { book.push({ __err: r && r.__err }); break; } const rows = Array.isArray(r) ? r : r.addresses || []; book.push(...rows); if (rows.length < 100) break; after = Array.isArray(rows[rows.length - 1]) ? rows[rows.length - 1][0] : rows[rows.length - 1].address_type || rows[rows.length - 1].key; } }
  out.address_book = { contract: GC, info: await info(GC), ownership: await smart(GC, { ownership: {} }), entries: book, free_bribes_list: await smart(GC, { address_list: 'FREE_BRIBES' }) };
  const bl = await smart(VE, { blacklisted_voters: { limit: 100 } }); const blRows = Array.isArray(bl) ? bl : null;
  out.voting_escrow = { contract: VE, info: await info(VE), contract_version: await raw(VE, 'contract_info'), config: await smart(VE, { config: {} }), blacklist: blRows ? { count: blRows.length, page_full: blRows.length >= 100, entries: blRows.map(mask) } : bl, total_vamp: await smart(VE, { total_vamp: {} }), total_fixed: await smart(VE, { total_fixed: {} }), num_tokens: await smart(VE, { num_tokens: {} }) };
  out.gauge = { contract: GAUGE, info: await info(GAUGE), contract_version: await raw(GAUGE, 'contract_info'), config: await smart(GAUGE, { config: {} }) };
  const toks = await smart(VE, { tokens: { owner: ADAO, limit: 30 } }); const ids = toks && toks.tokens ? toks.tokens : [];
  out.adao_treasury = { address: ADAO, info: await info(ADAO), gauge_user_info: await smart(GAUGE, { user_info: { user: ADAO } }), locks: toks, lock_info: {} };
  for (const id of ids.slice(0, 12)) out.adao_treasury.lock_info[id] = await smart(VE, { lock_info: { token_id: id } });
  out.ampluna_hub = { contract: HUB, info: await info(HUB), contract_version: await raw(HUB, 'contract_info'), config: await smart(HUB, { config: {} }), stored: {} };
  for (const k of ['owner', 'new_owner', 'operator', 'vote_operator', 'delegation_strategy', 'fee_config']) out.ampluna_hub.stored[k] = await raw(HUB, k);
  // 1.1.0 — the hub's validator vote: the contract that steers its delegations, and the one that casts its Terra proposal votes
  out.ampluna_hub.state = await smart(HUB, { state: {} });
  const AG = out.ampluna_hub.stored.delegation_strategy && out.ampluna_hub.stored.delegation_strategy.gauges && out.ampluna_hub.stored.delegation_strategy.gauges.amp_gauges, VO = out.ampluna_hub.stored.vote_operator;
  if (typeof AG === 'string') { const q = {}; for (const [k, m] of [['config', { config: {} }], ['tune_info', { tune_info: {} }], ['validator_infos', { validator_infos: { limit: 60 } }], ['user_info_adao', { user_info: { user: ADAO } }], ['variants', { list_the_variants: {} }]]) q[k] = await smart(AG, m);
    out.amp_gauges = { contract: AG, info: await info(AG), contract_version: await raw(AG, 'contract_info'), ...q };
    const esc = q.config && !q.config.__err && (q.config.escrow_addr || q.config.escrow); if (typeof esc === 'string') out.amp_gauges.escrow = { contract: esc, info: await info(esc), contract_version: await raw(esc, 'contract_info'), config: await smart(esc, { config: {} }), total_vamp: await smart(esc, { total_vamp: {} }), adao_vamp: await smart(esc, { user_vamp: { user: ADAO } }), adao_lock: await smart(esc, { lock_info: { user: ADAO } }), variants: await smart(esc, { list_the_variants: {} }) }; }
  if (typeof VO === 'string') out.vote_operator = { contract: VO, info: await info(VO), contract_version: await raw(VO, 'contract_info'), config: await smart(VO, { config: {} }), variants: await smart(VO, { list_the_variants: {} }) };
  out.finished_at = new Date().toISOString(); out.requests = requests; fs.writeFileSync(OUT, JSON.stringify(out, null, 1) + '\n');
  console.log(JSON.stringify({ height: out.height, ownership: out.address_book.ownership, book: book.length, blacklist: out.voting_escrow.blacklist && out.voting_escrow.blacklist.count, ve_config_keys: out.voting_escrow.config && Object.keys(out.voting_escrow.config), adao_locks: ids.length, requests }, null, 1)); };
main().catch((e) => { console.error(e); process.exit(1); });
