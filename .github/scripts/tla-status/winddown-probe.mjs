#!/usr/bin/env node
// winddown-probe.mjs 1.0.2 (2026-12-19) — public node, READ-ONLY, BY HAND. What the chain says about the TLA wind-down, for the
// guide page: (1) when the address-book owner's proposals were voted and executed, (2) each staking contract's own message list
// and what it answers about its incentive blacklist, with every pool's take counters as they stand, (3) the newest transactions
// through the zapper — which tokens moved and whether they ended with the account that signed.
// About 40 GETs, 400 ms apart. Never the archive node. A wallet is a tag (account-<6 hex>); contracts keep their address.
// Writes docs/fixtures/<UTC day>/winddown-probe.json.
// 1.0.1: the zapper search is kept to the last ZAP_BLOCKS blocks (a search over the contract's whole life did not answer), each
// attempt is written down, and ONLY=zapper reads that part alone into winddown-zapper.json.
// 1.0.2: the first public node refuses a height range, so a refusal from one node is not the answer until the other has been asked;
// ZAP_BLOCKS=0 searches with no range.
import crypto from 'node:crypto'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
if (Object.keys(process.env).some((k) => /^ARCHIVE_/.test(k) && process.env[k])) { console.error('this job never uses the archive node'); process.exit(1); }
const core = process.env.CORE || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const LCDS = String(process.env.PUBLIC_LCDS || 'https://terra-lcd.publicnode.com,https://phoenix-lcd.terra.dev').split(',').map((s) => s.trim().replace(/\/+$/, ''));
const GC = 'terra1hwxg6s732eparz3ys7sa4t5f64ngpd2w8syrca6z7ckv3fs9uqnsvrpcqa';
const BUCKETS = { stable: 'terra1v399cx9drllm70wxfsgvfe694tdsd9x96p9ha36w7muffe4znlusqswspq', project: 'terra1awq6t7jfakg9wfjn40fk3wzwmd57mvrqtt3a39z9rmet7wdjj3ysgw3lpa', bluechip: 'terra14mmvqn0kthw6sre75vku263lafn5655mkjdejqjedjga4cw0qx2qlf4arv', single: 'terra1qdz5qgafx88kp5mf6m2tah8742g4u5g2cek0m3jrgssexexk7g4qw6e23k' };
const ZAPPER = 'terra1qdjsxsv96aagrdxz83gwtjk8qvf2mrg4y8y3dqjxg556lm79pg5qdgmaxl';
const MAX = 60; let requests = 0; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const isCon = (a) => /^terra1[0-9a-z]{58}$/.test(String(a)), isWal = (a) => /^terra1[0-9a-z]{38}$/.test(String(a));
export const tag = (w) => (isWal(w) ? 'account-' + crypto.createHash('sha256').update(w).digest('hex').slice(0, 6) : w);
/** every wallet in a text becomes its tag */
export const mask = (s) => String(s).replace(/terra1[0-9a-z]{38}(?![0-9a-z])/g, (w) => tag(w));
/** the message names a contract lists when it is asked one it does not know */
export function variants(errText) { const m = /expected one of (.+)$/s.exec(String(errText || '')); return m ? [...m[1].matchAll(/`([a-z_0-9]+)`/g)].map((x) => x[1]) : []; }
/** a tx's token movements: [{ token, amount, from, to }] from its transfer events (bank) and cw20 transfer attributes */
export function moves(tr) { const out = []; for (const ev of tr.events || (tr.logs || []).flatMap((l) => l.events || [])) { const at = (ev.attributes || []).map((a) => [a.key, a.value]);
    if (ev.type === 'transfer') { let cur = {}; for (const [k, v] of at) { if (k in cur) { push(cur); cur = {}; } cur[k] = v; } push(cur); function push(c) { if (c.amount && c.recipient) for (const part of String(c.amount).split(',')) { const m = /^(\d+)(.+)$/.exec(part); if (m) out.push({ token: m[2], amount: m[1], from: c.sender || null, to: c.recipient }); } } }
    if (ev.type === 'wasm') { const o = Object.fromEntries(at); if ((o.action === 'transfer' || o.action === 'send') && o.amount && o.to) out.push({ token: o._contract_address, amount: o.amount, from: o.from || null, to: o.to }); } }
  return out; }
async function raw(p) { let said = null; for (let a = 0; a < 2; a++) { for (const base of LCDS) { if (requests >= MAX) return { status: 0, j: null, text: 'request cap reached' }; await sleep(400 + a * 800); requests++; try { const r = await fetch(base + p, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(45000) }); const text = await r.text(); let j = null; try { j = JSON.parse(text); } catch { } if (r.ok && j) return { status: r.status, j, text }; if ([400, 404, 500].includes(r.status)) said = { status: r.status, j, text }; } catch { } } if (said) return said; } return { status: 0, j: null, text: 'no answer' }; }
const smart = async (a, m) => { const r = await raw(`/cosmwasm/wasm/v1/contract/${a}/smart/${Buffer.from(JSON.stringify(m)).toString('base64')}`); return r.status === 200 ? { ok: r.j.data } : { err: mask(String((r.j && r.j.message) || r.text).slice(0, 1500)) }; };
async function newest(addr, limit, since, log) { for (const key of ['execute._contract_address', 'wasm._contract_address']) for (const d of ['query', 'events']) { const cond = `${key}='${addr}'` + (since ? ` AND tx.height>=${since}` : ''); const r = await raw(`/cosmos/tx/v1beta1/txs?${d}=${encodeURIComponent(cond)}&order_by=ORDER_BY_DESC&page=1&limit=${limit}`); if (log) log.push({ asked: `${d}: ${cond.replace(addr, 'the contract')}`, status: r.status, found: r.j && r.j.tx_responses ? r.j.tx_responses.length : null, said: r.status === 200 ? null : mask(String((r.j && r.j.message) || r.text).slice(0, 200)) }); if (r.status === 200 && (r.j.tx_responses || []).length) return { how: `${d}: ${key}`, txs: r.j.tx_responses }; } return { how: null, txs: [] }; }
const inner = (m) => { let x = m.msg; if (typeof x === 'string') { try { x = JSON.parse(Buffer.from(x, 'base64').toString('utf8')); } catch { x = {}; } } return x || {}; };

if (process.env.PROBE_SELFTEST !== '1') {
const blk = await raw('/cosmos/base/tendermint/v1beta1/blocks/latest'); if (blk.status !== 200) { console.error('no block'); process.exit(1); }
const ONLY = process.env.ONLY || '', ZAP_BLOCKS = Math.min(200000, Number(process.env.ZAP_BLOCKS ?? 30000) || 0);
const out = { probe: 'winddown', version: '1.0.2', at: blk.j.block.header.time, height: Number(blk.j.block.header.height) };
// 1. the address-book owner's proposals: who ran what, and when
if (!ONLY) { const own = await smart(GC, { ownership: {} }), owner = own.ok && own.ok.owner; out.owner = owner || null; out.owner_txs = [];
  if (isCon(owner)) { const ds = await smart(owner, { dump_state: {} }); const pm = ds.ok && ((ds.ok.proposal_modules || []).find((m) => m.status === 'enabled') || (ds.ok.proposal_modules || [])[0]);
    if (pm) { out.proposal_module = pm.address; const n = await newest(pm.address, 40); out.owner_txs_how = n.how;
      for (const tr of n.txs) for (const m of (tr.tx && tr.tx.body && tr.tx.body.messages) || []) { if (m.contract !== pm.address) continue; const x = inner(m), k = Object.keys(x)[0] || ''; out.owner_txs.push({ time: tr.timestamp, height: Number(tr.height), ok: Number(tr.code) === 0, by: tag(m.sender), message: k, proposal_id: x[k] && x[k].proposal_id != null ? x[k].proposal_id : null, vote: x[k] && x[k].vote || null }); } } } }
// 2. each staking contract: its message list, what it says about the incentive blacklist, each pool's counters
if (!ONLY) out.staking = {};
for (const [b, addr] of ONLY ? [] : Object.entries(BUCKETS)) { const S = (out.staking[b] = { contract: addr }); const unk = await smart(addr, { zz_list_messages: {} }); S.query_messages = variants(unk.err); S.blacklist = {};
  for (const q of S.query_messages.filter((v) => /blacklist|incentive|inactive/.test(v))) { const r = await smart(addr, { [q]: {} }); S.blacklist[q] = r.ok !== undefined ? r.ok : { error: r.err.slice(0, 300) }; }
  const d = await smart(addr, { whitelisted_asset_details: {} }); S.pools = d.ok ? d.ok.map((w) => ({ info: w.info, whitelisted: w.whitelisted, yearly_take_rate: w.config && w.config.yearly_take_rate, last_taken_s: w.config && w.config.last_taken_s, last_taken: w.config && w.config.last_taken_s ? new Date(w.config.last_taken_s * 1000).toISOString() : null, taken: w.config && w.config.taken, harvested: w.config && w.config.harvested, other_keys: Object.keys(w).filter((k) => !['info', 'config', 'whitelisted'].includes(k)), config_keys: Object.keys(w.config || {}) })) : { error: d.err.slice(0, 300) }; }
// 3. the newest transactions through the zapper: what moved, and whether it ended with the signer
{ const log = [], n = await newest(ZAPPER, 6, ZAP_BLOCKS ? out.height - ZAP_BLOCKS : 0, log); out.zapper = { contract: ZAPPER, blocks_searched: ZAP_BLOCKS, how: n.how, attempts: log, txs: [] };
  for (const tr of n.txs) { const msgs = (tr.tx && tr.tx.body && tr.tx.body.messages) || [], signer = (msgs[0] && (msgs[0].sender || msgs[0].grantee)) || null; const mv = moves(tr);
    const toSigner = {}, fromSigner = {}; for (const x of mv) { if (x.to === signer) toSigner[x.token] = String(BigInt(toSigner[x.token] || 0) + BigInt(x.amount)); if (x.from === signer) fromSigner[x.token] = String(BigInt(fromSigner[x.token] || 0) + BigInt(x.amount)); }
    const leftInZapper = {}; for (const x of mv) { if (x.to === ZAPPER) leftInZapper[x.token] = String(BigInt(leftInZapper[x.token] || 0) + BigInt(x.amount)); if (x.from === ZAPPER) leftInZapper[x.token] = String(BigInt(leftInZapper[x.token] || 0) - BigInt(x.amount)); }
    out.zapper.txs.push({ time: tr.timestamp, height: Number(tr.height), ok: Number(tr.code) === 0, signer: tag(signer), signer_is: isCon(signer) ? 'contract' : 'wallet', messages: msgs.map((m) => ({ type: String(m['@type'] || '').split('.').pop(), contract: m.contract || null, message: Object.keys(inner(m))[0] || null, detail: mask(JSON.stringify(inner(m))).slice(0, 500), funds: (m.funds || []).map((f) => f.amount + f.denom) })), received_by_signer: toSigner, sent_by_signer: fromSigner, net_left_in_zapper: Object.fromEntries(Object.entries(leftInZapper).filter(([, v]) => v !== '0')), movements: mv.length }); } }
out.requests = requests; out.note = 'Read from a public node. Wallets are tags; contracts keep their address. The counts are the chain\'s own; nothing here is tested by sending a transaction.';
const day = out.at.slice(0, 10), dir = path.join(core, 'docs/fixtures', day); fs.mkdirSync(dir, { recursive: true }); const js = JSON.stringify(out, null, 1); if (/terra1[0-9a-z]{38}(?![0-9a-z])/.test(js)) { console.error('a wallet address would be written — stopping'); process.exit(1); }
fs.writeFileSync(path.join(dir, ONLY === 'zapper' ? 'winddown-zapper.json' : 'winddown-probe.json'), js);
console.log(JSON.stringify({ at: out.at, requests, owner_txs: (out.owner_txs || []).length, how: out.owner_txs_how, attempts: out.zapper.attempts, staking: Object.fromEntries(Object.entries(out.staking || {}).map(([b, s]) => [b, [s.query_messages.length, Object.keys(s.blacklist), Array.isArray(s.pools) ? s.pools.length : 'err']])), zapper: [out.zapper.how, out.zapper.txs.length] }));
}
