#!/usr/bin/env node
// participation-probe.mjs 1.0.1 (2026-11-29; 1.0.1: the stored stake is `staked_balance`, and the block it was last touched is kept) — ONE-TIME, READ-ONLY. How much of the staked CAPA has actually voted, and from where.
// The owner's question: with CAPA moving out of the ampCAPA hub into direct staking, how much must be staked directly for a
// CAPA poll to reach quorum, given how the direct stakers have voted in the past?
// It reads, from a PUBLIC node only (paced GETs, never the archive node):
//   · CAPA governance: config, state, the polls, the hub's own stake, and the contract's stored state (every staker's share and
//     the votes still recorded against it; every vote record still kept per poll);
//   · the ampCAPA hub: config and state as the contract answers them;
//   · the ampCAPA DAO: its proposals and every vote on each.
// It joins the stakers with the CAPA supply map already in this repository (token-catalog/supply/capa/wallets.json) and writes
// ONE file. Plain accounts are written as "w001", "w002"… (no wallet address is written); contracts keep their address.
// Nothing here is a verdict: the file holds what the chain answered and sums of it.
import fs from 'fs';
const LCDS = (process.env.LCDS || 'https://terra-lcd.publicnode.com,https://phoenix-lcd.terra.dev').split(',');
const OUT = process.env.OUT || 'capa-gov-participation-probe.json', WALLETS = process.env.WALLETS_FILE || 'token-catalog/supply/capa/wallets.json';
const GOV = 'terra1sf66d5vap897xlvv2hlcp4l20y4pp42r6ala4snk8mgd246jvufqwe0cnm', HUB = 'terra186rpfczl7l2kugdsqqedegl4es4hp624phfc7ddy8my02a4e8lgq5rlx7y';
const DAO_CORE = 'terra1x0vekyx6wltu8qe26nqzkyur4hf7xqatvdelre4p2vqcnwc83k9q9j7ka8', DAO_PROP = 'terra10stjh7dlx5p4ra5lknx5h9wj7ml2lrayac896x8fzxena65s4x8seqz5gh', DAO_VOTE = 'terra1juj3ymejnug9p92upphcq0prq4e0hpw6rcu20njf8tk7n9sl2wxqldr0mt';
const PACE = 350, MAX_PAGES = 600; let requests = 0, lcdUsed = {};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(path) { let last; for (let attempt = 0; attempt < 4; attempt++) for (const base of LCDS) { await sleep(PACE + attempt * 800); requests++; try { const r = await fetch(base + path, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(25000) }); const t = await r.text(); if (!r.ok) { last = `${r.status} ${t.slice(0, 160)}`; if (r.status === 400 || r.status === 404 || (r.status === 500 && /query wasm contract failed|unknown variant|not found/i.test(t))) return { __err: last }; continue; } lcdUsed[base] = (lcdUsed[base] || 0) + 1; return JSON.parse(t); } catch (e) { last = String(e.message || e).slice(0, 160); } } return { __err: last || 'no answer' }; }
const smart = async (addr, msg) => { const r = await get(`/cosmwasm/wasm/v1/contract/${addr}/smart/${Buffer.from(JSON.stringify(msg)).toString('base64')}`); return r.__err ? r : r.data; };
const B32 = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l';
function polymod(v) { const G = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3]; let c = 1; for (const d of v) { const b = c >>> 25; c = ((c & 0x1ffffff) << 5) ^ d; for (let i = 0; i < 5; i++) if ((b >> i) & 1) c ^= G[i]; } return c >>> 0; }
export function bech32(hrp, bytes) { let acc = 0, bits = 0; const d5 = []; for (const b of bytes) { acc = ((acc << 8) | b) >>> 0; bits += 8; while (bits >= 5) { bits -= 5; d5.push((acc >>> bits) & 31); } } if (bits) d5.push((acc << (5 - bits)) & 31); const hx = [...hrp].map((c) => c.charCodeAt(0) >> 5).concat(0, ...[...hrp].map((c) => c.charCodeAt(0) & 31)); const pm = polymod([...hx, ...d5, 0, 0, 0, 0, 0, 0]) ^ 1; return hrp + '1' + [...d5, ...Array.from({ length: 6 }, (_, i) => (pm >> (5 * (5 - i))) & 31)].map((d) => B32[d]).join(''); }
/** a stored key → { ns, rest } where ns is its first length-prefixed name, or { ns: '(plain) …' } */
export function splitKey(hex) { const raw = Buffer.from(hex, 'hex'); if (raw.length >= 3) { const n = (raw[0] << 8) | raw[1]; if (n > 0 && n <= 40 && 2 + n <= raw.length) { const name = raw.slice(2, 2 + n).toString('utf8'); if (/^[a-z_0-9]+$/i.test(name)) return { ns: name, rest: raw.slice(2 + n) }; } } const s = raw.toString('utf8'); return { ns: '(plain) ' + (/^[\x20-\x7e]+$/.test(s) ? s.slice(0, 40) : 'binary'), rest: Buffer.alloc(0) }; }
const addrOf = (buf) => { if (buf.length === 20 || buf.length === 32) return bech32('terra', buf); const s = buf.toString('utf8'); return /^terra1[0-9a-z]{38,58}$/.test(s) ? s : null; };
const val = (b64) => { try { return JSON.parse(Buffer.from(b64, 'base64').toString('utf8')); } catch { return null; } };
async function walkState(addr) { const models = []; let key = null, pages = 0; while (pages < MAX_PAGES) { pages++; const r = await get(`/cosmwasm/wasm/v1/contract/${addr}/state?pagination.limit=100${key ? '&pagination.key=' + encodeURIComponent(key) : ''}`); if (r.__err) return { models, complete: false, pages, error: r.__err }; for (const m of r.models || []) models.push(m); key = r.pagination && r.pagination.next_key; if (!key || !(r.models || []).length) return { models, complete: true, pages, error: null }; } return { models, complete: false, pages, error: 'page cap' }; }
async function paged(addr, mk, pick, cursor, cap = 60) { const all = []; let after = null; for (let p = 0; p < cap; p++) { const r = await smart(addr, mk(after)); if (!r || r.__err) return { rows: all, complete: false, error: r && r.__err }; const rows = pick(r) || []; all.push(...rows); if (rows.length === 0 || (after !== null && cursor(rows[rows.length - 1]) === after)) return { rows: all, complete: true }; after = cursor(rows[rows.length - 1]); if (rows.length < 10) return { rows: all, complete: true }; } return { rows: all, complete: false, error: 'page cap' }; }

const main = async () => { const t0 = new Date().toISOString(); const out = { probe: 'capa-gov-participation', version: '1.0.1', started_at: t0, note: 'Read-only answers of a public node and sums of them. Plain accounts are numbered, not named. No verdict.' };
  const blk = await get('/cosmos/base/tendermint/v1beta1/blocks/latest'); out.height = blk.__err ? null : Number(blk.block.header.height); out.block_time = blk.__err ? null : blk.block.header.time;
  // 1 — the contracts' own answers
  out.gov = { config: await smart(GOV, { config: {} }), state: await smart(GOV, { state: {} }), hub_staker: await smart(GOV, { staker: { address: HUB } }) };
  out.hub = { config: await smart(HUB, { config: {} }), state: await smart(HUB, { state: {} }), contract: await get(`/cosmwasm/wasm/v1/contract/${HUB}`) };
  { const hs = await walkState(HUB); const plain = {}; for (const m of hs.models) { const k = splitKey(m.key); if (/^\(plain\)|^config|^state|^owner|^vote|^operator/.test(k.ns) && hs.models.length < 400) { const v = val(m.value); if (v !== null && JSON.stringify(v).length < 1500) plain[k.ns + (k.rest.length ? ':' + k.rest.toString('hex').slice(0, 24) : '')] = v; } } out.hub.stored = { complete: hs.complete, entries: hs.models.length, namespaces: hs.models.reduce((o, m) => { const k = splitKey(m.key).ns; o[k] = (o[k] || 0) + 1; return o; }, {}), values: plain }; }
  const polls = await paged(GOV, (after) => ({ polls: { limit: 30, order_by: 'desc', ...(after ? { start_after: after } : {}) } }), (r) => r.polls, (p) => p.id);
  out.polls = { complete: polls.complete, error: polls.error || null, rows: polls.rows.map((p) => { const { execute_data, description, ...rest } = p; return rest; }) };
  // 2 — the governance contract's stored state
  const st = await walkState(GOV); const ns = {}; const bank = [], pv = []; const samples = {};
  for (const m of st.models) { const k = splitKey(m.key); ns[k.ns] = (ns[k.ns] || 0) + 1; if (!samples[k.ns]) samples[k.ns] = { key_hex_len: m.key.length, value_keys: (() => { const v = val(m.value); return v && typeof v === 'object' && !Array.isArray(v) ? Object.keys(v) : typeof v; })() };
    if (k.ns === 'bank') { const a = addrOf(k.rest), v = val(m.value); if (a && v) bank.push({ a, share: v.share != null ? v.share : v.staked_balance, last_update_block: v.last_update_block, locked: (v.locked_balance || []).map((x) => [x[0], x[1] && x[1].vote, x[1] && x[1].balance]) }); }
    else if (k.ns === 'poll_voter') { const r = k.rest; if (r.length > 10) { const n = (r[0] << 8) | r[1]; const id = Number(r.slice(2, 2 + n).readBigUInt64BE ? r.slice(2, 2 + n).readBigUInt64BE(0) : 0); const a = addrOf(r.slice(2 + n)), v = val(m.value); if (a && v) pv.push({ poll: id, a, vote: v.vote, balance: v.balance }); } } }
  out.gov_state_walk = { complete: st.complete, pages: st.pages, error: st.error, entries: st.models.length, namespaces: ns, samples };
  // 3 — the ampCAPA DAO
  const props = await paged(DAO_PROP, (after) => ({ list_proposals: { limit: 30, ...(after ? { start_after: after } : {}) } }), (r) => r.proposals, (p) => p.id);
  const daoVotes = {}; for (const p of props.rows) { const v = await paged(DAO_PROP, (after) => ({ list_votes: { proposal_id: p.id, limit: 30, ...(after ? { start_after: after } : {}) } }), (r) => r.votes, (x) => x.voter); daoVotes[p.id] = v; }
  out.dao = { core: DAO_CORE, proposal_module: DAO_PROP, voting_module: DAO_VOTE, config: await smart(DAO_PROP, { config: {} }), total_power: await smart(DAO_VOTE, { total_power_at_height: {} }), proposals_complete: props.complete, proposals_error: props.error || null };
  // 4 — number the plain accounts; join the supply map
  let map = null; try { map = JSON.parse(fs.readFileSync(WALLETS, 'utf8')); } catch (e) { out.supply_map_error = String(e.message).slice(0, 120); }
  const byAddr = new Map((map ? map.rows : []).map((r) => [r.address, r]));
  const everyone = new Set([...bank.map((b) => b.a), ...pv.map((x) => x.a), ...Object.values(daoVotes).flatMap((v) => v.rows.map((x) => x.voter)), ...(map ? map.rows.filter((r) => r.kind === 'wallet').map((r) => r.address) : [])]);
  const weight = (a) => { const r = byAddr.get(a); const b = bank.find((x) => x.a === a); return (r ? r.total_capa_equiv : 0) + (b ? Number(b.share) / 1e12 : 0); };
  const bankBy = new Map(bank.map((b) => [b.a, b]));
  const order = [...everyone].sort((x, y) => ((byAddr.get(y) || {}).total_capa_equiv || 0) + Number((bankBy.get(y) || {}).share || 0) / 1e6 - (((byAddr.get(x) || {}).total_capa_equiv || 0) + Number((bankBy.get(x) || {}).share || 0) / 1e6) || (x < y ? -1 : 1));
  const tag = new Map(); let n = 0; for (const a of order) tag.set(a, a.length > 44 ? a : 'w' + String(++n).padStart(4, '0')); const T = (a) => tag.get(a) || (a && a.length > 44 ? a : 'w????');
  out.supply_map = map ? { capturedAt: map.capturedAt, status: map.status, rates: map.rates, floor_capa_equiv: map.floor_capa_equiv, tail_below_floor: map.tail_below_floor } : null;
  out.stakers = bank.map((b) => { const r = byAddr.get(b.a); return { id: T(b.a), kind: b.a.length > 44 ? 'contract' : 'wallet', share: b.share, last_update_block: b.last_update_block, locked: b.locked.length ? b.locked : undefined, map: r ? r.capa_equiv : undefined, dao_power: r && r.raw ? r.raw.dao_power : undefined }; }).sort((x, y) => Number(y.share) - Number(x.share));
  out.holders_not_staking = (map ? map.rows : []).filter((r) => r.kind === 'wallet' && !bankBy.has(r.address)).map((r) => ({ id: T(r.address), map: r.capa_equiv, dao_power: r.raw ? r.raw.dao_power : undefined }));
  out.poll_voter_records = pv.map((x) => ({ poll: x.poll, id: T(x.a), vote: x.vote, balance: x.balance }));
  out.dao.proposals = props.rows.map((p) => { const q = p.proposal || p; const v = daoVotes[p.id]; return { id: p.id, title: q.title, status: q.status, proposer: T(q.proposer), start_height: q.start_height, expiration: q.expiration, total_power: q.total_power, votes: q.votes, votes_complete: v.complete, voters: v.rows.map((x) => ({ id: T(x.voter), vote: x.vote, power: x.power })) }; });
  // 5 — checks on the read itself
  const totalShare = out.gov.state && !out.gov.state.__err ? Number(out.gov.state.total_share) : null, sumShare = bank.reduce((s, b) => s + Number(b.share), 0);
  out.checks = { shares_sum: sumShare, total_share: totalShare, shares_sum_matches: totalShare != null && Math.abs(sumShare - totalShare) <= Math.max(10, totalShare * 1e-9), stakers: bank.length, with_votes_still_recorded: bank.filter((b) => b.locked.length).length, poll_voter_records: pv.length, accounts_numbered: n };
  out.finished_at = new Date().toISOString(); out.requests = requests; out.nodes = lcdUsed;
  fs.writeFileSync(OUT, JSON.stringify(out, null, 1) + '\n'); console.log(JSON.stringify({ height: out.height, state: out.gov_state_walk, checks: out.checks, polls: out.polls.rows.length, dao_proposals: out.dao.proposals.length, requests }, null, 1));
  if (!st.complete) { console.error('the state walk did not finish'); process.exit(1); } };
if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error(e); process.exit(1); });
