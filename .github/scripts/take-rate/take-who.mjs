#!/usr/bin/env node
// take-who.mjs 1.0.0 (2026-12-13) — one-off, public node, READ-ONLY. Which DAO is the contract that some WBTC from the take ended
// in? Reads, for the contract(s) in CONTRACTS: the chain's contract info (code id, label, admin), a DAO's own `dump_state` (name,
// description, modules), its coins, and the titles of its proposal module's newest proposals. About 12 GETs. Never the archive.
// Writes docs/fixtures/<day>/take-who.json. Titles and names are the contracts' own words — quoted, not vouched for.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
if (Object.keys(process.env).some((k) => /^ARCHIVE_/.test(k) && process.env[k])) { console.error('this job never uses the archive node'); process.exit(1); }
const core = process.env.CORE || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const LCDS = String(process.env.PUBLIC_LCDS || 'https://terra-lcd.publicnode.com,https://phoenix-lcd.terra.dev').split(',').map((s) => s.trim().replace(/\/+$/, ''));
const WANT = String(process.env.CONTRACTS || '').split(',').map((s) => s.trim()).filter((s) => /^terra1[0-9a-z]{58}$/.test(s)).slice(0, 4); if (!WANT.length) { console.error('CONTRACTS: up to four contract addresses'); process.exit(1); }
let requests = 0; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(p) { for (const base of LCDS) { await sleep(400); requests++; try { const r = await fetch(base + p, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(20000) }); const j = await r.json().catch(() => null); if (r.ok && j) return j; if (r.status === 400 || r.status === 404 || r.status === 500) return { __err: 'HTTP ' + r.status + (j && j.message ? ' ' + String(j.message).slice(0, 120) : '') }; } catch { } } return { __err: 'no answer' }; }
const smart = async (a, m) => { const r = await get(`/cosmwasm/wasm/v1/contract/${a}/smart/${Buffer.from(JSON.stringify(m)).toString('base64')}`); return r.__err ? r : r.data; };
const clip = (s, n) => (typeof s === 'string' ? s.replace(/\s+/g, ' ').trim().slice(0, n) : null);
const out = { version: 'take-who-1.0.0', at: new Date().toISOString(), contracts: {} };
for (const a of WANT) { const o = (out.contracts[a] = {}); const info = await get(`/cosmwasm/wasm/v1/contract/${a}`); const ci = info.contract_info || {}; o.info = info.__err ? { error: info.__err } : { code_id: ci.code_id, label: clip(ci.label, 120), admin: ci.admin || null, creator_is_contract: /^terra1[0-9a-z]{58}$/.test(ci.creator || '') ? ci.creator : null };
  const ds = await smart(a, { dump_state: {} });
  if (ds && !ds.__err && ds.config) { o.dao = { name: clip(ds.config.name, 120), description: clip(ds.config.description, 400), dao_uri: clip(ds.config.dao_uri, 200), admin: ds.admin || null, version: ds.version || null, voting_module: ds.voting_module || null, proposal_modules: (ds.proposal_modules || []).map((m) => ({ address: m.address, prefix: m.prefix, status: m.status })), active_proposal_module_count: ds.active_proposal_module_count };
    const vm = ds.voting_module && await get(`/cosmwasm/wasm/v1/contract/${ds.voting_module}`); if (vm && vm.contract_info) o.dao.voting_module_label = clip(vm.contract_info.label, 120);
    const sub = await smart(a, { list_sub_daos: { limit: 20 } }); if (Array.isArray(sub)) o.dao.sub_daos = sub.map((s) => s.addr);
    o.proposals = {}; for (const m of (ds.proposal_modules || []).slice(0, 2)) { const rows = []; let before; for (let p = 0; p < 3; p++) { const r = await smart(m.address, { reverse_proposals: Object.assign({ limit: 30 }, before ? { start_before: before } : {}) }); const list = r && !r.__err ? r.proposals || [] : []; if (!list.length) break; for (const x of list) rows.push({ id: x.id, title: clip(x.proposal && x.proposal.title, 200), status: x.proposal && typeof x.proposal.status === 'string' ? x.proposal.status : null }); before = list[list.length - 1].id; if (list.length < 30) break; } o.proposals[m.prefix || m.address] = rows; } }
  else { o.dao = null; const cfg = await smart(a, { config: {} }); o.config_keys = cfg && !cfg.__err && typeof cfg === 'object' ? Object.keys(cfg).slice(0, 20) : null; }
  const bal = await get(`/cosmos/bank/v1beta1/balances/${a}?pagination.limit=200`); o.coins = bal.__err ? null : (bal.balances || []).map((c) => [c.denom, c.amount]); }
out.requests = requests; const f = path.join(core, `docs/fixtures/${out.at.slice(0, 10)}/take-who.json`); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(out, null, 1));
console.log(JSON.stringify({ requests, contracts: Object.fromEntries(Object.entries(out.contracts).map(([a, o]) => [a.slice(0, 9) + '…' + a.slice(-5), { label: o.info.label, dao: o.dao && o.dao.name, proposals: o.proposals ? Object.values(o.proposals).map((r) => r.length) : null, coins: o.coins && o.coins.length }])) }));
