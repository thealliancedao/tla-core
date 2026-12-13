#!/usr/bin/env node
// take-follow.mjs 1.0.0 (2026-12-13) — BY HAND, archive node. Some of the take was sent by proposal to an account the proposals'
// titles call the "Operations Wallet". What did that account do with it? Given ONE public transaction (START_TX, a proposal
// execution already on the trace) it takes the account that transaction paid from a contract, then reads that account's own
// transactions, and what was paid to it, from FROM_HEIGHT on. The owner (13 Dec 2026): "we can just run it in the public repo …
// all these things are being brought to light".
// No address is an input and none is written: the followed account and every other account are kept as tags
// (account-<6 hex>, the same tags as the trace); contracts in full. Memos are never read.
// SAFETY (the archive node is a courtesy): one request at a time, 500 ms apart; each search first asks only how many there are
// and is skipped above 3,000; at most 160 requests a run; it stops at the second 429 / 5xx (after one 30 s wait), at 3 failures
// in a row, or after 25 minutes. No retry loop. The node's address is never printed.
// Writes tla-take-rate/follow.json.gz.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto'; import zlib from 'node:zlib';
const core = process.env.CORE || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const ARCHIVE = String(process.env.ARCHIVE_LCD || '').replace(/\/+$/, ''), VIA = 'archive node'; const HASH = String(process.env.START_TX || '').trim(), FROM = String(process.env.FROM_HEIGHT || '').trim();
const LIMIT = 160, PAGE = 50, DELAY = 500, MAX_MS = 25 * 60000, MAX_TXS = 3000, t0 = Date.now(); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const redact = (s) => { let o = String(s); if (ARCHIVE) { o = o.split(ARCHIVE).join('<archive>'); try { o = o.split(new URL(ARCHIVE).host).join('<archive>'); } catch { } } return o.replace(/terra1[0-9a-z]{38,58}/g, '<address>'); };
const die = (m) => { console.log(redact(m)); process.exit(1); };
const SELF = process.env.FOLLOW_SELFTEST === '1';
if (!SELF) { if (!ARCHIVE) die('ARCHIVE_LCD is not set'); if (!/^[0-9A-Fa-f]{64}$/.test(HASH)) die('START_TX must be a 64-hex transaction id'); if (FROM && !/^\d{1,9}$/.test(FROM)) die('FROM_HEIGHT must be a number'); }

const isAcct = (w) => typeof w === 'string' && /^terra1[0-9a-z]{38}$/.test(w), isCon = (w) => typeof w === 'string' && /^terra1[0-9a-z]{58}$/.test(w);
export const tag = (w) => (isAcct(w) ? 'account-' + crypto.createHash('sha256').update(w).digest('hex').slice(0, 6) : w);
const b64 = (s) => { try { const d = Buffer.from(String(s), 'base64'); return d.toString('base64').replace(/=+$/, '') === String(s).replace(/=+$/, '') && /^[\x20-\x7e]*$/.test(d.toString('utf8')) ? d.toString('utf8') : null; } catch { return null; } };
function eventsOf(tr) { const out = [], logs = Array.isArray(tr.logs) ? tr.logs : [];
  if (logs.length && logs.some((l) => (l.events || []).length)) { for (const l of logs) for (const e of l.events || []) out.push({ type: e.type, a: (e.attributes || []).map((x) => [x.key, x.value]) }); return out; }
  const evs = tr.events || [], enc = evs.length && evs.every((e) => (e.attributes || []).every((x) => b64(x.key) != null)) && evs.some((e) => (e.attributes || []).some((x) => ['action', '_contract_address', 'sender'].includes(b64(x.key))));
  for (const e of evs) out.push({ type: e.type, a: (e.attributes || []).map((x) => (enc ? [b64(x.key), b64(x.value) ?? ''] : [x.key, x.value])) }); return out; }
const chunks = (a, start) => { const out = []; let cur = null; for (const kv of a) { if (kv[0] === start || !cur) { cur = []; out.push(cur); } cur.push(kv); } return out; };
const groups = (a) => { const out = []; let cur = null, has = null; for (const kv of a) { if (!cur || has.has(kv[0])) { cur = []; has = new Set(); out.push(cur); } cur.push(kv); has.add(kv[0]); } return out; };
const MOVES = new Set(['transfer', 'send', 'transfer_from', 'send_from', 'burn', 'burn_from', 'mint']);
/** one transaction, seen from account T: what left it, what arrived, the contracts called, the messages (no memo) */
export function parse(tr, T) { const out = [], inn = [], calls = [], seen = new Set();
  for (const e of eventsOf(tr)) {
    if (e.type === 'wasm') for (const c of chunks(e.a, '_contract_address')) { const g = (k) => (c.find((x) => x[0] === k) || [])[1], addr = g('_contract_address'), act = g('action') || g('method');
      if (addr && act && !seen.has(addr + '|' + act)) { seen.add(addr + '|' + act); calls.push([addr, act]); }
      if (addr && MOVES.has(act) && /^\d+$/.test(String(g('amount') || ''))) { const from = g('from') || g('owner') || (act === 'mint' ? null : g('by')), to = g('to') || g('recipient') || null;
        if (from === T) out.push(['cw20:' + addr, g('amount'), act.startsWith('burn') ? 'burned' : tag(to)]); else if (to === T) inn.push(['cw20:' + addr, g('amount'), act === 'mint' ? 'minted' : tag(from)]); } }
    if (e.type === 'transfer') for (const c of groups(e.a)) { const g = (k) => (c.find((x) => x[0] === k) || [])[1], to = g('recipient'), from = g('sender'); if ((from !== T && to !== T) || from === to) continue;
      for (const coin of String(g('amount') || '').split(',')) { const m = coin.match(/^(\d+)(.+)$/); if (!m) continue; if (from === T) out.push(['native:' + m[2], m[1], tag(to)]); else inn.push(['native:' + m[2], m[1], tag(from)]); } } }
  const msgs = []; for (const m of (tr.tx && tr.tx.body && tr.tx.body.messages) || []) { const ty = String(m['@type'] || '').split('.').pop(), mine = (m.sender || m.from_address || m.delegator_address || m.signer) === T;
    if (m.contract && m.msg && typeof m.msg === 'object') { const k = Object.keys(m.msg)[0] || ''; msgs.push({ ty, mine, contract: m.contract, msg: k, inner: m.msg[k] && typeof m.msg[k] === 'object' ? Object.keys(m.msg[k]).slice(0, 8) : undefined, funds: (m.funds || []).map((f) => [f.denom, f.amount]) }); }
    else if (ty === 'MsgTransfer') msgs.push({ ty, mine, channel: m.source_channel, token: m.token ? [m.token.denom, m.token.amount] : null, receiver_prefix: String(m.receiver || '').replace(/1.*$/, ''), receiver: 'account-' + crypto.createHash('sha256').update(String(m.receiver || '')).digest('hex').slice(0, 6) });
    else if (ty === 'MsgSend') msgs.push({ ty, mine, to: tag(m.to_address), amount: (m.amount || []).map((f) => [f.denom, f.amount]) });
    else msgs.push({ ty, mine }); }
  return { t: tr.timestamp, h: Number(tr.height), ok: Number(tr.code || 0) === 0, out, in: inn, calls, msgs }; }

if (process.env.FOLLOW_SELFTEST !== '1') {
const stats = { requests: 0, failed: 0, stopped: null }; let waited = false, streak = 0;
const ask = async (p) => { if (stats.stopped) return null; if (stats.requests >= LIMIT) { stats.stopped = `request limit of this run (${LIMIT})`; return null; } if (Date.now() - t0 > MAX_MS) { stats.stopped = 'time limit of this run'; return null; } if (streak >= 3) { stats.stopped = '3 failures in a row'; return null; }
  await sleep(DELAY); stats.requests++;
  try { const r = await fetch(ARCHIVE + p, { headers: { Accept: 'application/json', 'User-Agent': 'follow-probe/1.0' }, signal: AbortSignal.timeout(60000) }); const j = await r.json().catch(() => null); if (r.status === 200 && j) { streak = 0; return j; }
    if (r.status === 429 || r.status >= 500) { if (waited) { stats.stopped = `the archive node answered ${r.status} twice`; return null; } waited = true; await sleep(30000); } stats.failed++; streak++; console.log('  the node answered ' + r.status + (j && j.message ? ': ' + redact(String(j.message)).slice(0, 140) : '')); return null; } catch (e) { stats.failed++; streak++; console.log('  read failed: ' + redact(e.message).slice(0, 100)); return null; } };
const first = await ask(`/cosmos/tx/v1beta1/txs/${HASH}`); if (!first || !first.tx_response) die('the starting transaction could not be read');
let T = null; for (const e of eventsOf(first.tx_response)) { if (e.type !== 'transfer') continue; for (const c of groups(e.a)) { const g = (k) => (c.find((x) => x[0] === k) || [])[1]; if (isCon(g('sender')) && isAcct(g('recipient'))) { T = g('recipient'); break; } } if (T) break; }
if (!T) die('the starting transaction pays no account from a contract');
const since = FROM ? ` AND tx.height>=${Number(FROM)}` : '', result = { version: 'take-follow-1.0.0', via: VIA, ran_at: new Date().toISOString(), start_tx: HASH.toUpperCase(), from_height: FROM ? Number(FROM) : null, account: tag(T), searches: {}, txs: {} };
for (const [name, cond] of [['signed by the account', `message.sender='${T}'`], ['coins paid to the account', `transfer.recipient='${T}'`], ['cw20 tokens sent to the account', `wasm.to='${T}'`]]) {
  const q = encodeURIComponent(cond + since), c = await ask(`/cosmos/tx/v1beta1/txs?query=${q}&order_by=ORDER_BY_ASC&page=1&limit=1`); let total = c ? Number(c.total ?? (c.pagination && c.pagination.total)) : NaN; if (c && !(total > 0) && (c.tx_responses || []).length) total = MAX_TXS;   /* a node that gives no total: page until a page comes back short */ const S = (result.searches[name] = { total: Number.isFinite(total) ? total : null, read: 0, skipped: null });
  if (!Number.isFinite(total)) { S.skipped = 'no total from the node'; continue; } if (total > MAX_TXS) { S.skipped = `more than ${MAX_TXS} — not paged through`; continue; }
  for (let p = 1; p <= Math.ceil(total / PAGE); p++) { const r = await ask(`/cosmos/tx/v1beta1/txs?query=${q}&order_by=ORDER_BY_ASC&page=${p}&limit=${PAGE}`); if (!r) { if (stats.stopped) break; continue; } const list = r.tx_responses || []; if (!list.length) break; for (const tr of list) { result.txs[tr.txhash] ??= parse(tr, T); S.read++; } if (list.length < PAGE) break; }
  if (stats.stopped) break; }
result.stats = stats;
console.log(JSON.stringify({ via: VIA, stats, searches: Object.fromEntries(Object.entries(result.searches).map(([k, v]) => [k, { total: v.total, read: v.read, skipped: v.skipped }])), kept: Object.keys(result.txs).length }));
const plain = zlib.gzipSync(Buffer.from(JSON.stringify(result)), { level: 9 }); if (JSON.stringify(result).includes(T)) die('the account address is inside the result — nothing written');
if (process.env.DRY_RUN === '1') console.log('dry run — nothing written'); else { fs.mkdirSync(path.join(core, 'tla-take-rate'), { recursive: true }); fs.writeFileSync(path.join(core, 'tla-take-rate/follow.json.gz'), plain); }
}
