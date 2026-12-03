#!/usr/bin/env node
// yastro 1.0.0 (2026-12-03) — ASTRO STAKING ON TERRA (the "Astroport yASTRO" contract): who stakes, how much, and what it pays.
//
// The owner: "let's start trying to get as much data as possible on it collected and plug it in wherever we can."
//
// The contract is itself the yASTRO token (a cw20, "Staked ASTRO"). People send it ASTRO with `stake`, get yASTRO, `claim` its
// rewards, `unstake` (a waiting period set in the contract) and `withdraw`. Everything here is the contract's own answer:
//   • config, token_info, staking_state (total staked / unbonding), reward_state (each reward token's rate and round end);
//   • EVERY holder — the token lists its own accounts (`all_accounts`), so the list is complete by construction — and each
//     holder's balance (`balance`). A run asks as many balances as its request limit allows: the largest known holders first, then
//     the ones asked longest ago; a balance not asked today keeps its last answer and the day it was given. Nothing is estimated.
//   • for the largest holders: rewards waiting (`pending_rewards`) and unstakes waiting (`unbondings`). The name of the field
//     those two questions take is learned from the contract's own refusal of an empty question — never assumed.
//   • where the ASTRO and each reward token come from (the chain's denom trace), and the label of any CONTRACT that holds yASTRO.
// Addresses are the chain's. No owner is guessed; a contract carries only the label the chain itself gives it.
//
// Read-only: GET requests to public nodes. Nothing is simulated, signed or sent. No archive node, no secret — the script refuses to
// run when an archive setting is present. One request at a time, at most 2 a second, at most MAX_REQUESTS a run.
// Output (tla-core): yastro/current.json · yastro/holders.json (every holder, with the day each balance was asked) ·
// yastro/history.json (one row a day) · yastro/daily/<date>.json (the day's totals and the largest holders).
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
export const VERSION = 'yastro-1.0.0';
export const YASTRO = 'terra1fe8uj96z7f4jfsnkrdxhchxdhdtx8alr9zjqze76hm2ga6tpxjjq5rdjw7';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const readJsonAt = (p, d) => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return d; } };
const ADDR = /^terra1[0-9a-z]{38}([0-9a-z]{20})?$/;
const big = (x) => { try { return /^\d+$/.test(String(x)) ? BigInt(x) : 0n; } catch { return 0n; } };
export const isContract = (a) => typeof a === 'string' && a.length === 64;
/** the field a question needs, read from the contract's own refusal: "… missing field `address` …" → "address" (null if it says nothing) */
export function fieldFromRefusal(text) { const m = /missing field `([a-z_]+)`/.exec(String(text || '')); return m ? m[1] : null; }
/** the order balances are asked in when a run can't ask them all: largest known first, then never asked, then asked longest ago */
export function askOrder(accounts, prev, topN) {
  const known = accounts.filter((a) => prev[a] && /^\d+$/.test(String(prev[a].bal))).sort((x, y) => (big(prev[y].bal) > big(prev[x].bal) ? 1 : big(prev[y].bal) < big(prev[x].bal) ? -1 : 0));
  const top = known.slice(0, topN), topSet = new Set(top);
  const fresh = accounts.filter((a) => !prev[a]);
  const rest = known.filter((a) => !topSet.has(a)).sort((x, y) => String(prev[x].day || '').localeCompare(String(prev[y].day || '')));
  return [...top, ...fresh, ...rest];
}
/** share of the whole, in %, to 4 places (null when there is no whole) */
export const pctOf = (part, whole) => (whole > 0n ? Number((part * 100000000n) / whole) / 1000000 : null);

export async function run(opts = {}) {
  const env = opts.env || process.env, log = opts.log || ((s) => console.log(s)), doFetch = opts.fetch || fetch;
  const core = path.resolve(opts.core || env.CORE_DIR || '.');
  const lcds = String(opts.lcds || env.LCD_ENDPOINTS || 'https://terra-rest.publicnode.com,https://phoenix-lcd.terra.dev,https://terra-lcd.stakely.io').split(',').map((s) => s.trim().replace(/\/+$/, '')).filter(Boolean);
  const MAX = Math.min(6000, Math.max(opts._unpaced ? 5 : 50, Number(opts.max ?? env.MAX_REQUESTS) || 3000)), gap = opts._unpaced ? 0 : 500;
  const TOP_DETAIL = Math.max(0, Number(opts.topDetail ?? env.TOP_DETAIL ?? 60)), TOP_FIRST = 400;
  for (const k of Object.keys(env)) if (/^ARCHIVE_/.test(k) && env[k]) throw new Error('an archive setting is present — this script reads public nodes only and will not run with one');
  const today = opts.today || new Date().toISOString().slice(0, 10);

  // ── transport: one request at a time ────────────────────────────────────────────────────────────────────────────────
  let last = 0; const stats = { requests: 0, failed: 0, by_node: {} };
  async function ask(pathQ) {
    if (stats.requests >= MAX) return { ok: false, limit: true, text: 'request limit of this run reached' };
    let err = null;
    for (const base of lcds) for (let i = 0; i < 2; i++) {
      if (stats.requests >= MAX) return { ok: false, limit: true, text: 'request limit of this run reached' };
      const wait = last + gap - Date.now(); if (wait > 0) await sleep(wait); last = Date.now(); stats.requests++;
      try {
        const r = await doFetch(base + pathQ, { method: 'GET', headers: { Accept: 'application/json', 'User-Agent': 'yastro/1.0' }, signal: AbortSignal.timeout(45000) });
        const text = await r.text(); let j = null; try { j = JSON.parse(text); } catch { }
        if (r.ok && j) { stats.by_node[base] = (stats.by_node[base] || 0) + 1; return { ok: true, json: j }; }
        if (j && typeof j.message === 'string' && r.status < 502) return { ok: false, answered: true, status: r.status, text: j.message };
        err = { ok: false, status: r.status, text: text.slice(0, 160) };
      } catch (e) { err = { ok: false, status: 0, text: e && e.name === 'TimeoutError' ? 'no answer in time' : 'no answer' }; }
      await sleep(opts._unpaced ? 1 : 1500);
    }
    stats.failed++; return err;
  }
  const smart = async (q, a = YASTRO) => { const r = await ask(`/cosmwasm/wasm/v1/contract/${a}/smart/${encodeURIComponent(Buffer.from(JSON.stringify(q)).toString('base64'))}`); return r.ok ? { ok: true, data: r.json.data } : r; };

  // ── the contract itself ─────────────────────────────────────────────────────────────────────────────────────────────
  const info = await ask(`/cosmwasm/wasm/v1/contract/${YASTRO}`);
  const ci = (info.ok && info.json.contract_info) || {};
  const [config, token, staking, rewards] = [await smart({ config: {} }), await smart({ token_info: {} }), await smart({ staking_state: {} }), await smart({ reward_state: {} })];
  if (!token.ok || !staking.ok) throw new Error(`the contract did not answer (token_info: ${token.text || 'ok'} · staking_state: ${staking.text || 'ok'}) — nothing written`);
  const supply = big(token.data.total_supply);
  // where a denom comes from: the chain's own trace (path + base denom) for the ASTRO it takes and each token it pays
  const traces = {};
  const trace = async (denom) => { if (typeof denom !== 'string' || !denom.startsWith('ibc/') || traces[denom]) return; const r = await ask(`/ibc/apps/transfer/v1/denom_traces/${denom.slice(4)}`); traces[denom] = r.ok && r.json.denom_trace ? { path: r.json.denom_trace.path, base_denom: r.json.denom_trace.base_denom } : { error: (r.text || 'no answer').slice(0, 120) }; };
  await trace(config.ok ? config.data.astro_denom : null);
  for (const r of (rewards.ok && Array.isArray(rewards.data) ? rewards.data : [])) await trace(r.denom);

  // ── every holder: the token's own list ──────────────────────────────────────────────────────────────────────────────
  const accounts = []; let after = null, listed = true;
  for (let page = 0; page < 2000; page++) {
    const r = await smart({ all_accounts: after ? { start_after: after, limit: 30 } : { limit: 30 } });
    if (!r.ok) { listed = false; log(`holder list stopped at ${accounts.length}: ${r.text}`); break; }
    const rows = (r.data && r.data.accounts) || []; for (const a of rows) if (ADDR.test(a)) accounts.push(a);
    if (rows.length < 30) break; after = rows[rows.length - 1];
  }
  // ── balances: as many as the run allows, in askOrder; the rest keep their last answer and its day ──────────────────
  const prevFile = readJsonAt(path.join(core, 'yastro/holders.json'), {}), prev = (prevFile && prevFile.accounts) || {};
  const reserve = 40 + TOP_DETAIL * 2;   // kept back for the details and the contract labels below
  const out = {}; let asked = 0, limitHit = false;
  for (const a of askOrder(accounts, prev, TOP_FIRST)) {
    if (stats.requests >= MAX - reserve) { limitHit = true; break; }
    const r = await smart({ balance: { address: a } });
    if (r.ok && r.data && /^\d+$/.test(String(r.data.balance))) { out[a] = { bal: String(r.data.balance), day: today }; asked++; }
    else if (r.limit) { limitHit = true; break; }
  }
  for (const a of accounts) if (!out[a] && prev[a]) out[a] = { bal: String(prev[a].bal), day: prev[a].day };   // carried, with the day it was asked
  const notAsked = accounts.filter((a) => !out[a]).length;
  const ranked = Object.entries(out).filter(([, v]) => big(v.bal) > 0n).sort((x, y) => (big(y[1].bal) > big(x[1].bal) ? 1 : big(y[1].bal) < big(x[1].bal) ? -1 : 0));
  const sumKnown = ranked.reduce((t, [, v]) => t + big(v.bal), 0n);

  // ── the largest holders: rewards waiting, unstakes waiting; a contract's own label ──────────────────────────────────
  const fieldOf = {}; for (const q of ['pending_rewards', 'unbondings']) { const r = await smart({ [q]: {} }); fieldOf[q] = r.ok ? '' : fieldFromRefusal(r.text); }
  const detail = {};
  for (const [a] of ranked.slice(0, TOP_DETAIL)) {
    const d = {};
    for (const q of ['pending_rewards', 'unbondings']) { const f = fieldOf[q]; if (f == null) continue; const r = await smart({ [q]: f ? { [f]: a } : {} }); if (r.ok) d[q] = r.data; else if (r.limit) break; }
    if (Object.keys(d).length) detail[a] = d;
  }
  const labels = {};
  for (const [a] of ranked.filter(([x]) => isContract(x)).slice(0, 25)) { const r = await ask(`/cosmwasm/wasm/v1/contract/${a}`); if (r.ok && r.json.contract_info) labels[a] = String(r.json.contract_info.label || '').slice(0, 60) || null; else if (r.limit) break; }

  // ── write ───────────────────────────────────────────────────────────────────────────────────────────────────────────
  const holder = ([a, v]) => ({ a, kind: isContract(a) ? 'contract' : 'account', ...(labels[a] ? { label: labels[a] } : {}), yastro: v.bal, pct: pctOf(big(v.bal), supply), ...(v.day !== today ? { asked: v.day } : {}),
    ...(detail[a] && detail[a].pending_rewards !== undefined ? { pending_rewards: detail[a].pending_rewards } : {}), ...(detail[a] && detail[a].unbondings !== undefined ? { unbondings: detail[a].unbondings } : {}) });
  const totals = { total_supply: String(supply), total_staked: staking.data.total_staked ?? null, total_unbonding: staking.data.total_unbonding ?? null };
  const current = { schemaVersion: 1, version: VERSION, capturedAt: new Date().toISOString(), day: today, contract: YASTRO,
    contract_info: { code_id: ci.code_id ?? null, label: ci.label ?? null, admin: ci.admin ?? null },
    how: { holders: 'every account the yASTRO token lists (all_accounts) — complete by construction when holders.listed is true', balances: 'each holder asked on the chain (balance); a holder not asked this run keeps its last answer, marked with the day it was asked', details: `rewards waiting and unstakes waiting for the ${TOP_DETAIL} largest holders, as the contract answers`, names: 'none — an address is the chain\'s; a contract carries only the label the chain gives it', units: 'yASTRO and ASTRO amounts are whole units × 10^6 (6 decimals), as the chain gives them' },
    token: token.data, config: config.ok ? config.data : { error: config.text }, staking: staking.data, rewards: rewards.ok ? rewards.data : { error: rewards.text }, denoms: traces,
    totals, holders: { listed, n: accounts.length, with_balance: ranked.length, asked_today: asked, carried: ranked.filter(([, v]) => v.day !== today).length, not_asked_yet: notAsked, known_pct_of_supply: pctOf(sumKnown, supply),
      top10_pct: pctOf(ranked.slice(0, 10).reduce((t, [, v]) => t + big(v.bal), 0n), supply), contracts_pct: pctOf(ranked.filter(([a]) => isContract(a)).reduce((t, [, v]) => t + big(v.bal), 0n), supply) },
    questions: fieldOf, top: ranked.slice(0, 200).map(holder), counts: { requests: stats.requests, failed: stats.failed, limit_reached: limitHit, by_node: stats.by_node } };
  const dir = path.join(core, 'yastro'); fs.mkdirSync(path.join(dir, 'daily'), { recursive: true });
  const w = (f, o) => fs.writeFileSync(path.join(dir, f), JSON.stringify(o) + '\n');
  w('current.json', current);
  w('holders.json', { schemaVersion: 1, version: VERSION, capturedAt: current.capturedAt, contract: YASTRO, note: 'every account the token lists; bal = yASTRO × 10^6 as last answered by the chain, day = when it was asked', listed, accounts: out });
  w(`daily/${today}.json`, { schemaVersion: 1, version: VERSION, day: today, capturedAt: current.capturedAt, totals, rewards: current.rewards, holders: current.holders, top: current.top.slice(0, 100).map(({ a, kind, yastro, pct }) => ({ a, kind, yastro, pct })) });
  const hist = readJsonAt(path.join(dir, 'history.json'), null) || { schemaVersion: 1, cols: ['day', 'total_staked', 'total_unbonding', 'total_supply', 'holders', 'with_balance', 'top10_pct', 'rewards'], note: 'one row a day (the day\'s last run); rewards = [denom, rate, epoch_end, total_deposited] per reward token', rows: [] };
  const row = [today, totals.total_staked, totals.total_unbonding, totals.total_supply, accounts.length, ranked.length, current.holders.top10_pct, (Array.isArray(current.rewards) ? current.rewards : []).map((r) => [r.denom, r.rate ?? null, r.epoch_end ?? null, r.total_deposited ?? null])];
  hist.rows = [...hist.rows.filter((r) => r[0] !== today), row].sort((x, y) => String(x[0]).localeCompare(String(y[0]))); hist.version = VERSION; hist.updatedAt = current.capturedAt;
  w('history.json', hist);
  log(`yastro: ${accounts.length} holders listed (${listed ? 'complete' : 'INCOMPLETE'}), ${asked} balances asked, ${notAsked} not asked yet, ${ranked.length} with a balance covering ${current.holders.known_pct_of_supply}% of supply; ${stats.requests} requests, ${stats.failed} failed${limitHit ? ' — request limit reached, the rest next run' : ''}`);
  return current;
}
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) run().catch((e) => { console.error(String(e && e.message || e)); process.exit(1); });
