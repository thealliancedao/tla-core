#!/usr/bin/env node
// tla-status.mjs 1.1.0 (2026-12-19) — public node, READ-ONLY. Where the Liquidity Alliance stands today, as the chain answers:
// who owns the address book and holds each role, the code and upgrade admin of every contract in the book, whether the vote
// locks are decommissioned, the open proposals in the DAO that owns the address book (what they would run, the votes so far),
// and Terra's own governance proposals about TLA with their tally. The owner (13 Dec 2026): "yes please" — a card people can
// read while Eris's decommissioning proposals and Terra proposal 4866 are both open.
// About 70 GETs, 350 ms apart. Never the archive node. A voter in a DAO is a tag (account-<6 hex>); role holders keep their
// address, as the address book itself publishes them. Counts and the contracts' own words — no verdict.
// Writes contract-watch/tla-status.json.
// 1.1.0 (owner, 18 Dec: "take the opportunity to see how we can update and help users with where we are at today"): the wind-down, dated.
// Each proposal of the owning DAO now carries when it was executed (one search of that DAO's proposal contract) and, once it is
// no longer open, what it ran. From those: `wind_down` — when the vote locks were opened and when incentives were switched off —
// and, from each staking contract's own counters, when the take rate last took and from how many pools since. `wind_down` is
// carried forward from the last file when a later read can no longer see those proposals (the address book may change owner).
// About 80 GETs.
import crypto from 'node:crypto'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
if (Object.keys(process.env).some((k) => /^ARCHIVE_/.test(k) && process.env[k])) { console.error('this job never uses the archive node'); process.exit(1); }
const core = process.env.CORE || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const LCDS = String(process.env.PUBLIC_LCDS || 'https://terra-lcd.publicnode.com,https://phoenix-lcd.terra.dev').split(',').map((s) => s.trim().replace(/\/+$/, ''));
const GC = 'terra1hwxg6s732eparz3ys7sa4t5f64ngpd2w8syrca6z7ckv3fs9uqnsvrpcqa', VE = 'terra1uqhj8agyeaz8fu6mdggfuwr3lp32jlrx5hqag4jxexde92rzkamq3l62zg';
// Terra proposal 4866 names, per contract kind, the code it would return each contract to (forum.phoenix.money/t/122)
export const RETURN_CODE = { 4093: 3494, 4094: 3120, 4091: 3436, 3121: 3121, 4092: 4038, 3347: 3347, 4095: 3694 };
export const ABOUT = /\b(TLA|Liquidity Alliance|Alliance|Phoenix Treasury|Treasury|Stewardship|Phoenix Foundation|Phoenix Directive|0xPhilipp|ERIS)\b/i;
export const tag = (w) => (/^terra1[0-9a-z]{38}$/.test(String(w)) ? 'account-' + crypto.createHash('sha256').update(w).digest('hex').slice(0, 6) : w);
const clip = (s, n) => (typeof s === 'string' ? s.replace(/\s+/g, ' ').trim().slice(0, n) : null), r1 = (x) => Math.round(x * 10) / 10;
const isCon = (a) => /^terra1[0-9a-z]{58}$/.test(String(a));
/** what a DAO proposal would run, in a few plain rows: [contract, top-level message, a short note] — accounts as tags */
export function summarise(msgs) { const out = []; for (const m of msgs || []) { const e = m && m.wasm && m.wasm.execute; if (!e) { out.push({ kind: Object.keys(m || {})[0] || 'other' }); continue; } let inner = e.msg; if (typeof inner === 'string') { try { inner = JSON.parse(Buffer.from(inner, 'base64').toString('utf8')); } catch { inner = {}; } }
    const k = Object.keys(inner || {})[0] || '', v = (inner || {})[k] || {}; const row = { contract: e.contract_addr, message: k };
    if (k === 'update_config') row.sets = Object.fromEntries(Object.entries(v).filter(([, x]) => typeof x !== 'object').map(([a, b]) => [a, b]));
    if (k === 'set_addresses') row.sets = Object.fromEntries((v.addresses || []).map(([a, b]) => [a, tag(b)]));
    if (k === 'update_incentive_blacklist') row.adds = (v.add || []).length, row.removes = (v.remove || []).length;
    if (k === 'update_ownership') row.sets = typeof v === 'string' ? v : Object.keys(v)[0];
    out.push(row); } return out; }
export const BUCKETS = { stable: 'terra1v399cx9drllm70wxfsgvfe694tdsd9x96p9ha36w7muffe4znlusqswspq', project: 'terra1awq6t7jfakg9wfjn40fk3wzwmd57mvrqtt3a39z9rmet7wdjj3ysgw3lpa', bluechip: 'terra14mmvqn0kthw6sre75vku263lafn5655mkjdejqjedjga4cw0qx2qlf4arv', single: 'terra1qdz5qgafx88kp5mf6m2tah8742g4u5g2cek0m3jrgssexexk7g4qw6e23k' };
/** the newest successful `execute` of each proposal, from the proposal contract's transactions: { id: { at, by } } */
export function executions(txs, pm) { const out = {}; for (const tr of txs || []) { if (Number(tr.code) !== 0) continue; for (const m of (tr.tx && tr.tx.body && tr.tx.body.messages) || []) { if (m.contract !== pm) continue; let x = m.msg; if (typeof x === 'string') { try { x = JSON.parse(Buffer.from(x, 'base64').toString('utf8')); } catch { x = {}; } } const id = x && x.execute && x.execute.proposal_id; if (id == null) continue; if (!out[id] || tr.timestamp > out[id].at) out[id] = { at: tr.timestamp, by: tag(m.sender) }; } } return out; }
/** the wind-down, from executed proposals (rows with `ran` and `executed_at`) and the staking counters; what a read cannot see is kept from `prev` */
export function windDown(prev, dao, proposals, pools, ve) { const w = JSON.parse(JSON.stringify(prev || {})); const done = (proposals || []).filter((p) => p.status === 'executed' && p.executed_at && Array.isArray(p.ran)).sort((a, b) => (a.executed_at < b.executed_at ? 1 : -1));
  const lock = done.find((p) => p.ran.some((r) => r.contract === ve && r.message === 'update_config' && r.sets && r.sets.decommissioned === true)); if (lock) w.locks_opened = { at: lock.executed_at, by_dao: dao, proposal: lock.id, title: lock.title };
  const inc = done.find((p) => p.ran.some((r) => r.message === 'update_incentive_blacklist' && r.adds > 0)); if (inc) w.incentives_off = { at: inc.executed_at, by_dao: dao, proposal: inc.id, title: inc.title, lp_tokens_listed: inc.ran.reduce((t, r) => t + (r.message === 'update_incentive_blacklist' ? r.adds : 0), 0), staking_contracts: inc.ran.filter((r) => r.message === 'update_incentive_blacklist').length };
  if (Array.isArray(pools) && pools.length) { const ts = pools.map((x) => Number(x.last_taken_s) || 0), newest = Math.max(...ts), since = w.incentives_off ? Date.parse(w.incentives_off.at) / 1000 : null, rates = [...new Set(pools.map((x) => String(x.yearly_take_rate)))];
    w.take = { yearly_rate: rates.length === 1 ? Number(rates[0]) : null, pools: pools.length, newest_take_at: newest ? new Date(newest * 1000).toISOString() : null, pools_taken_since_incentives_off: since ? ts.filter((t) => t > since).length : null }; }
  return Object.keys(w).length ? w : null; }
/** share of weight needed → the fewest members who can reach it */
export function fewest(weights, total, pct) { const ws = [...weights].sort((a, b) => b - a); let s = 0, n = 0; for (const w of ws) { s += w; n++; if (s / total >= pct) return n; } return null; }

if (process.env.STATUS_SELFTEST !== '1') {
let requests = 0; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(p) { for (let a = 0; a < 2; a++) for (const base of LCDS) { await sleep(350 + a * 700); requests++; try { const r = await fetch(base + p, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(20000) }); const j = await r.json().catch(() => null); if (r.ok && j) return j; if (r.status === 400 || r.status === 404 || r.status === 500) return { __err: 'HTTP ' + r.status }; } catch { } } return { __err: 'no answer' }; }
const smart = async (a, m) => { const r = await get(`/cosmwasm/wasm/v1/contract/${a}/smart/${Buffer.from(JSON.stringify(m)).toString('base64')}`); return r.__err ? r : r.data; };
const blk = await get('/cosmos/base/tendermint/v1beta1/blocks/latest'); if (blk.__err) { console.error('no block: ' + blk.__err); process.exit(1); }
const out = { schemaVersion: 1, version: 'tla-status-1.1.0', at: blk.block.header.time, height: Number(blk.block.header.height) };
// 1. the address book: owner, roles, and every contract in it
const own = await smart(GC, { ownership: {} }), book = await smart(GC, { all_addresses: { limit: 100 } }); if (!Array.isArray(book)) { console.error('the address book did not answer'); process.exit(1); }
const names = {}; const nameOf = async (a) => { if (!isCon(a)) return null; if (a in names) return names[a]; const ds = await smart(a, { dump_state: {} }); return (names[a] = ds && !ds.__err && ds.config ? clip(ds.config.name, 80) : null); };
const R = (book.find((r) => r[0] === 'TAKE_RECIPIENT') || [])[1] || null, owner = own && !own.__err ? own.owner : null;
out.address_book = { contract: GC, owner, owner_name: await nameOf(owner), pending_owner: own && own.pending_owner || null, roles: [], contracts: [] };
const ROLE = /(OWNER|CONTROLLER|GUARDIAN|RECIPIENT|COLLECTOR|EXECUTOR)$/;
for (const [k, a] of book) { if (typeof a !== 'string') continue; if (ROLE.test(k)) { out.address_book.roles.push({ role: k, holder: a, holder_is: isCon(a) ? 'contract' : 'single key or account', holder_name: await nameOf(a) }); continue; }
  if (!isCon(a)) continue; const i = await get(`/cosmwasm/wasm/v1/contract/${a}`), ci = i.contract_info; if (!ci) continue; const code = Number(ci.code_id);
  out.address_book.contracts.push({ name: k, contract: a, code_id: code, would_return_to: RETURN_CODE[code] ?? null, admin: ci.admin || null, admin_name: ci.admin === R ? 'the take recipient (Stewardship)' : await nameOf(ci.admin), admin_is: !ci.admin ? 'none' : isCon(ci.admin) ? 'contract' : 'single key' }); }
{ const i = await get(`/cosmwasm/wasm/v1/contract/${GC}`), ci = i.contract_info || {}; out.address_book.code_id = Number(ci.code_id) || null; out.address_book.admin = ci.admin || null; out.address_book.admin_name = await nameOf(ci.admin); }
// 2. the vote locks
{ const c = await smart(VE, { config: {} }); out.vote_locks = { contract: VE, decommissioned: c && !c.__err ? c.decommissioned === true : null }; }
// 3. the DAO that owns the address book: members, rule, newest proposals
if (isCon(owner)) { const ds = await smart(owner, { dump_state: {} }); if (ds && !ds.__err && ds.config) { const D = (out.owner_dao = { name: clip(ds.config.name, 80), members: [], proposals: [] });
    const g = ds.voting_module && await smart(ds.voting_module, { group_contract: {} }), grp = typeof g === 'string' ? g : g && g.group_contract;
    if (typeof grp === 'string') { const lm = await smart(grp, { list_members: { limit: 30 } }), tw = await smart(grp, { total_weight: {} }); D.members = ((lm && lm.members) || []).map((m) => ({ member: tag(m.addr), weight: m.weight })); D.total_weight = tw && !tw.__err ? tw.weight : null; }
    const pm = (ds.proposal_modules || []).find((m) => m.status === 'enabled') || (ds.proposal_modules || [])[0];
    if (pm) { const cfg = await smart(pm.address, { config: {} }), pct = cfg && cfg.threshold && cfg.threshold.absolute_percentage && cfg.threshold.absolute_percentage.percentage && Number(cfg.threshold.absolute_percentage.percentage.percent);
      if (pct && D.total_weight) D.rule = { pass_pct_of_all_weight: r1(pct * 100), weight_needed: Math.ceil(pct * D.total_weight - 1e-9), fewest_members_who_can_pass: fewest(D.members.map((m) => m.weight), D.total_weight, pct) };
      const rp = await smart(pm.address, { reverse_proposals: { limit: 8 } });
      for (const x of (rp && rp.proposals) || []) { const P = x.proposal || {}, open = P.status === 'open', row = { id: x.id, title: clip(P.title, 160), status: typeof P.status === 'string' ? P.status : null, expires: P.expiration && P.expiration.at_time ? new Date(Number(String(P.expiration.at_time).slice(0, 13))).toISOString() : null, tally: P.votes ? { yes: Number(P.votes.yes), no: Number(P.votes.no), abstain: Number(P.votes.abstain) } : null };
        if (open) { row.would_run = summarise(P.msgs); row.says = clip(P.description, 700); const v = await smart(pm.address, { list_votes: { proposal_id: x.id, limit: 30 } }); row.votes = v && !v.__err ? (v.votes || []).map((y) => ({ voter: tag(y.voter), vote: y.vote, weight: Number(y.power) })) : null;
          if (D.rule && row.tally) { row.yes_still_needed = Math.max(0, D.rule.weight_needed - row.tally.yes); const voted = new Set((row.votes || []).map((y) => y.voter)); row.not_voted = D.members.filter((m) => !voted.has(m.member)); row.passes_if_these_vote_yes = row.not_voted.reduce((t, m) => t + m.weight, 0) + row.tally.yes >= D.rule.weight_needed; } }
        else row.ran = summarise(P.msgs);
        D.proposals.push(row); }
      { let txs = []; for (const d of ['query', 'events']) { const r = await get(`/cosmos/tx/v1beta1/txs?${d}=${encodeURIComponent(`execute._contract_address='${pm.address}'`)}&order_by=ORDER_BY_DESC&page=1&limit=40`); if (r && !r.__err && (r.tx_responses || []).length) { txs = r.tx_responses; break; } } const ex = executions(txs, pm.address); for (const row of D.proposals) if (ex[row.id]) { row.executed_at = ex[row.id].at; row.executed_by = ex[row.id].by; } } } } }
// 4. Terra's own proposals about TLA
{ const g = await get('/cosmos/gov/v1/proposals?pagination.reverse=true&pagination.limit=16'), pool = await get('/cosmos/staking/v1beta1/pool'), tp = await get('/cosmos/gov/v1/params/tallying'); const bonded = pool.pool ? Number(pool.pool.bonded_tokens) : null, par = (tp.params || tp.tally_params || {});
  out.terra_governance = { quorum_pct: par.quorum ? r1(Number(par.quorum) * 100) : null, pass_pct: par.threshold ? r1(Number(par.threshold) * 100) : null, veto_pct: par.veto_threshold ? r1(Number(par.veto_threshold) * 100) : null, proposals: [] };
  for (const p of g.proposals || []) { const title = clip(p.title, 200), st = String(p.status || '').replace('PROPOSAL_STATUS_', ''); if (!title || !(ABOUT.test(title) || st === 'VOTING_PERIOD')) continue; let t = p.final_tally_result; if (st === 'VOTING_PERIOD') { const x = await get(`/cosmos/gov/v1/proposals/${p.id}/tally`); t = x.tally || t; }
    const n = (k) => Number((t || {})[k] || 0), tot = n('yes_count') + n('no_count') + n('abstain_count') + n('no_with_veto_count'), pc = (k) => (tot ? r1(n(k) / tot * 100) : null);
    out.terra_governance.proposals.push({ id: Number(p.id), title, status: st, about_tla: ABOUT.test(title), expedited: !!p.expedited, voting_end: p.voting_end_time || null, messages: (p.messages || []).length, yes_pct: pc('yes_count'), no_pct: pc('no_count'), abstain_pct: pc('abstain_count'), veto_pct: pc('no_with_veto_count'), turnout_pct: bonded && tot ? r1(tot / bonded * 100) : null }); } }
// 5. the wind-down, dated: from the owning DAO's executed proposals and the staking contracts' own take counters
{ let prev = null; try { prev = JSON.parse(fs.readFileSync(path.join(core, 'contract-watch/tla-status.json'), 'utf8')).wind_down || null; } catch { }
  const pools = []; for (const [b, addr] of Object.entries(BUCKETS)) { const d = await smart(addr, { whitelisted_asset_details: {} }); if (Array.isArray(d)) for (const w of d) pools.push({ bucket: b, last_taken_s: w.config && w.config.last_taken_s, yearly_take_rate: w.config && w.config.yearly_take_rate }); }
  const w = windDown(prev, out.owner_dao && out.owner_dao.name, out.owner_dao && out.owner_dao.proposals, pools.length ? pools : null, VE); if (w) out.wind_down = w; }
out.requests = requests;
out.note = 'Read from a public node. A proposal\'s effects are given as its own text says and as its messages read; this file does not test them. A voter in a DAO is a tag; a role holder is shown by its address, as the address book publishes it. "Would return to" is the code Terra proposal 4866 names for that kind of contract. The wind-down dates are the times the proposals were executed; the take figures are the staking contracts\' own counters. No verdict.';
const js = JSON.stringify(out); fs.mkdirSync(path.join(core, 'contract-watch'), { recursive: true }); fs.writeFileSync(path.join(core, 'contract-watch/tla-status.json'), js);
console.log(JSON.stringify({ at: out.at, requests, owner: out.address_book.owner_name, roles: out.address_book.roles.length, contracts: out.address_book.contracts.length, decommissioned: out.vote_locks.decommissioned, wind_down: out.wind_down || null, dao: out.owner_dao && { members: out.owner_dao.members, rule: out.owner_dao.rule, open: out.owner_dao.proposals.filter((p) => p.status === 'open').map((p) => [p.id, p.tally, p.yes_still_needed, p.passes_if_these_vote_yes]) }, gov: out.terra_governance.proposals.map((p) => [p.id, p.status, p.yes_pct, p.turnout_pct]), quorum: out.terra_governance.quorum_pct }));
}
