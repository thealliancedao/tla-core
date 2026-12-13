#!/usr/bin/env node
// take-derive.mjs 1.1.0 (2026-12-13) — NO NETWORK. 1.1.0: the amounts come from the staking contracts' own counters at each round
// start (tla-take-rate/counters.json — exact), not from adding up transactions (the weekly record holds under half of them; the
// transactions are kept as a sample: where the take was sent, and a cross-check).
// take-derive.mjs 1.0.0 (2026-12-13) — NO NETWORK. The take rate as people can read it: what was taken, in the tokens inside each
// LP token and in dollars ON THE DAY it was taken; month by month; pool by pool.
//   · tla-take-rate/counters.json             — per round start, per bucket and LP token: `taken` and `harvested` (take-counters.mjs)
//   · tla-take-rate/daily.json                — the sampled distribution transactions (take-history.mjs): recipients, cross-check
//   · dex-data/state-history/epochs/<n>.json  — each pool's reserves and LP supply at the start of every round (weekly)
//   · token-catalog/snapshots/current.json    — a token's symbol and decimals
//   · price-history/series/<SYMBOL>.json      — a token's dollar price per day
// An LP token taken on a day is worth its share of the pool's two reserves at the start of that round; each side is priced at
// that day's price (the nearest earlier day within 7 days when the day itself is missing). A side with no price is NOT guessed:
// it is counted in tokens and listed under `unpriced`. ONE exception, kept apart: in a two-token pool where one side has a price
// and the other does not, the other side is counted as worth the same as the priced side (what a pool holds in balance) — under
// `usd_implied`, never mixed into `usd_on_the_day`. Writes tla-take-rate/current.json.
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const core = process.env.CORE || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const rd = (rel) => JSON.parse(fs.readFileSync(path.join(core, rel), 'utf8'));
const bare = (d) => String(d || '').replace(/^(cw20|native):/, '');
const EPOCH0 = Date.UTC(2022, 9, 24);   // round n starts EPOCH0 + n weeks — as dex-data/state-history numbers them (round 97 = 2 Sep 2024, 215 = 7 Dec 2026)
// Not valued, and said so: xASTRO. Its counter is in units that cannot be squared with the token's supply (the same misread the
// reward-rate record shows for it in Sept–Oct 2026); valuing it would put tens of millions of dollars on the page that never existed.
export const NOT_VALUED = { 'native:ibc/65B3EB6263482979FD7A80E3FFB9D0C85CFBF6DB63EB8DDE918B2984A40CEAB6': 'xASTRO — the contract\'s units for it cannot be reconciled with its supply' }; export const epochOf = (day) => Math.floor((Date.parse(day + 'T00:00:00Z') - EPOCH0) / (7 * 864e5));
const r2 = (x) => Math.round(x * 100) / 100;

/** counters by round → the same shape as a day-by-day record: one row per round (its Monday), the units SENT during that round
 *  = harvested at the next round start − harvested at this one. The first row carries whatever was sent before the first round
 *  read. `last` = { day, harvested: { 'bucket|asset': units } } closes the newest round with a later read (the 13 Dec probe). */
export function countersToDaily(counters, last) {
  const ns = Object.keys(counters.epochs).map(Number).sort((a, b) => a - b), assets = [], ai = new Map(), days = {}, prev = {}; let fell = 0;
  const idx = (k) => { if (!ai.has(k)) { ai.set(k, assets.length); assets.push(k); } return ai.get(k); };
  const dayOf = (n) => new Date(EPOCH0 + n * 7 * 864e5).toISOString().slice(0, 10);
  const flat = (E) => { const o = {}; for (const [b, rows] of Object.entries(E.rows || {})) for (const [a, v] of Object.entries(rows)) o[`${b}|${a}`] = BigInt(v[1]); return o; };
  const step = (day, cur) => { const D = (days[day] ??= { n: 0, take: {}, to: [] }); for (const [k, v] of Object.entries(cur)) { const d = v - (prev[k] || 0n); if (d < 0n) { fell++; continue; } if (d > 0n) { const [b, a] = [k.slice(0, k.indexOf('|')), k.slice(k.indexOf('|') + 1)]; const key = `${b}|${idx(a)}`; D.take[key] = String(BigInt(D.take[key] || 0) + d); } prev[k] = v; } };
  ns.forEach((n, i) => step(dayOf(i === 0 ? n : ns[i - 1]), flat(counters.epochs[n])));   // what round i−1 sent shows at round i's start
  if (last && last.harvested) step(dayOf(ns[ns.length - 1]), Object.fromEntries(Object.entries(last.harvested).map(([k, v]) => [k, BigInt(v)])));
  const ks = Object.keys(days).sort(); for (const k of ks) if (!Object.keys(days[k].take).length) delete days[k];
  return { first_day: dayOf(ns[0]), last_day: last && last.day ? last.day : dayOf(ns[ns.length - 1]), assets, days, counter_fell: fell, rounds: ns.length, lifetime_sent: Object.fromEntries(Object.entries(prev).map(([k, v]) => [k, String(v)])) };
}

export function derive({ daily, epochs, tokens, prices, names = {} }) {
  const tok = (denom) => tokens[bare(denom)] || (bare(denom) === 'uluna' ? { symbol: 'LUNA', decimals: 6 } : null);
  const priceOn = (sym, day) => { const s = prices[sym]; if (!s) return null; for (let i = 0; i < 8; i++) { const d = new Date(Date.parse(day + 'T00:00:00Z') - i * 864e5).toISOString().slice(0, 10); if (s[d] != null) return Number(s[d]); } return null; };
  const stateAt = (asset, day) => { const e0 = epochOf(day); for (let e = e0; e >= e0 - 3; e--) { const p = epochs[e] && epochs[e][asset]; if (p && p.ok !== false && p.total_share && Number(p.total_share) > 0 && Array.isArray(p.assets)) return p; } for (let e = e0 + 1; e <= e0 + 2; e++) { const p = epochs[e] && epochs[e][asset]; if (p && p.ok !== false && p.total_share && Number(p.total_share) > 0 && Array.isArray(p.assets)) return p; } return null; };
  const months = {}, byToken = {}, byPool = {}, unpriced = {}, notValued = {}, cum = []; let usdAll = 0, impAll = 0, usdMissing = 0, lpRowsNoState = 0, rows = 0;
  const add = (o, k, v) => { o[k] = (o[k] || 0) + v; };
  for (const day of Object.keys(daily.days).sort()) { const D = daily.days[day], m = day.slice(0, 7), M = (months[m] ??= { usd: {}, unpriced_rows: 0 }); let dayUsd = 0;
    for (const [k, amt] of Object.entries(D.take)) { const [bucket, i] = k.split('|'), asset = daily.assets[Number(i)], units = Number(amt); if (!(units > 0)) continue; if (NOT_VALUED[asset]) { notValued[asset] = String(BigInt(notValued[asset] || 0) + BigInt(amt)); continue; } rows++;
      const P = (byPool[`${bucket}|${asset}`] ??= { key: asset, bucket, name: names[asset] || null, lp_units: 0n, usd: 0, implied: 0, first: day, last: day, priced_rows: 0, rows: 0 }); P.lp_units += BigInt(amt); P.last = day; P.rows++;
      let sides = null; const st = stateAt(asset, day);
      if (st) sides = st.assets.map((a) => ({ denom: a.denom, raw: units * Number(a.amount) / Number(st.total_share) })); else if (tok(asset)) sides = [{ denom: asset, raw: units }];   // a single token staked as itself
      if (!sides) { lpRowsNoState++; M.unpriced_rows++; add(unpriced, asset + ' (no pool state that week)', units); continue; }
      let ok = true, u = 0; const miss = [];
      for (const s of sides) { const t = tok(s.denom); if (!t) { ok = false; miss.push(null); add(unpriced, bare(s.denom) + ' (token not in the catalog)', s.raw); continue; } const human = s.raw / 10 ** t.decimals; const T = (byToken[t.symbol] ??= { symbol: t.symbol, amount: 0, usd: 0, usd_implied: 0, unpriced_amount: 0 }); T.amount += human; const px = priceOn(t.symbol, day); if (px == null) { ok = false; miss.push([T, human, t.symbol]); continue; } T.usd += human * px; u += human * px; }
      let imp = 0; if (sides.length === 2 && miss.length === 1 && miss[0] && u > 0) { imp = u; miss[0][0].usd_implied += imp; } else for (const x of miss) if (x) { x[0].unpriced_amount += x[1]; add(unpriced, x[2] + ' (no price that day)', x[1]); }
      add(M.usd, bucket, u); M.implied = (M.implied || 0) + imp; P.usd += u; P.implied += imp; dayUsd += u; usdAll += u; impAll += imp; if (ok) P.priced_rows++; else { M.unpriced_rows++; usdMissing++; } }
    cum.push([day, r2(usdAll), r2(usdAll + impAll)]); }
  const weekly = cum;   // one row a round already
  const ms = Object.keys(months).sort().map((m) => ({ m, usd: Object.fromEntries(Object.entries(months[m].usd).map(([k, v]) => [k, r2(v)])), usd_all: r2(Object.values(months[m].usd).reduce((a, b) => a + b, 0)), usd_implied: r2(months[m].implied || 0), rows_with_a_side_unpriced: months[m].unpriced_rows }));
  const byBucket = {}; for (const m of ms) for (const [k, v] of Object.entries(m.usd)) add(byBucket, k, v);
  return { schemaVersion: 1, version: 'take-derive-1.1.0', first_day: daily.first_day, last_day: daily.last_day, rounds: daily.rounds ?? null, counter_fell: daily.counter_fell ?? 0,
    totals: { usd_on_the_day: r2(usdAll), usd_implied: r2(impAll), usd_with_implied: r2(usdAll + impAll), by_bucket: Object.fromEntries(Object.entries(byBucket).map(([k, v]) => [k, r2(v)])), rows, rows_fully_priced: rows - usdMissing - lpRowsNoState, rows_with_a_side_unpriced: usdMissing, rows_with_no_pool_state: lpRowsNoState },
    months: ms, cumulative_weekly: weekly,
    tokens: Object.values(byToken).map((t) => ({ symbol: t.symbol, amount: r2(t.amount), usd_on_the_day: r2(t.usd), usd_implied: t.usd_implied ? r2(t.usd_implied) : undefined, amount_without_a_price: t.unpriced_amount ? r2(t.unpriced_amount) : undefined })).sort((a, b) => (b.usd_on_the_day + (b.usd_implied || 0)) - (a.usd_on_the_day + (a.usd_implied || 0))),
    pools: Object.values(byPool).map((p) => ({ key: p.key, name: p.name, bucket: p.bucket, lp_units: String(p.lp_units), usd_on_the_day: r2(p.usd), usd_implied: p.implied ? r2(p.implied) : undefined, first: p.first, last: p.last, days: p.rows, days_fully_priced: p.priced_rows })).sort((a, b) => (b.usd_on_the_day + (b.usd_implied || 0)) - (a.usd_on_the_day + (a.usd_implied || 0))),
    not_valued: Object.entries(notValued).map(([k, v]) => ({ asset: k, units_sent: v, why: NOT_VALUED[k] })),
    unpriced: Object.entries(unpriced).map(([k, v]) => ({ what: k, amount: r2(v) })).sort((a, b) => b.amount - a.amount),
    how: 'An LP token taken on a day = its share of the pool\'s two reserves at the start of that round (dex-data/state-history); each side priced at that day\'s price (price-history; the nearest earlier day within a week). usd_on_the_day is the value when it was taken, not today\'s. usd_implied: in a two-token pool where only one side has a price that day, the other side is counted as worth the same as the priced side — kept apart, never mixed in. A side with no price in a pool where neither has one is counted in tokens only and listed under unpriced — the dollar totals are a floor. cumulative_weekly rows are [the Monday a round began, usd_on_the_day so far, with implied]. Amounts are what the contracts\' own `harvested` counters rose by during each round — the units actually sent to the take recipient.' };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const counters = rd('tla-take-rate/counters.json'), epochs = {}, tokens = {}, prices = {}, names = {};
  let last = null, probe = null; try { probe = rd('docs/fixtures/2026-12-13/take-rate-probe.json'); last = { day: String(probe.block_time).slice(0, 10), harvested: {}, taken: {} }; for (const [b, s] of Object.entries(probe.staking)) for (const w of s.whitelisted_asset_details || []) { const k = w.info.cw20 ? 'cw20:' + w.info.cw20 : 'native:' + w.info.native; last.harvested[`${b}|${k}`] = w.config.harvested; last.taken[`${b}|${k}`] = w.config.taken; } } catch { }
  const daily = countersToDaily(counters, last);
  for (const f of fs.readdirSync(path.join(core, 'dex-data/state-history/epochs')).filter((x) => /^\d+\.json$/.test(x))) { try { const e = rd('dex-data/state-history/epochs/' + f); epochs[e.epoch] = e.pairs || {}; } catch { } }
  for (const t of rd('token-catalog/snapshots/current.json').tokens || []) { const e = t.effective || {}, g = t.discovered || {}; const sym = e.symbol || g.symbol, dec = e.decimals ?? g.decimals; if (t.denom && sym && dec != null) tokens[bare(t.denom)] = { symbol: sym, decimals: Number(dec) }; }
  for (const f of fs.readdirSync(path.join(core, 'price-history/series')).filter((x) => x.endsWith('.json'))) { try { const s = rd('price-history/series/' + f); if (s.symbol && s.daily) prices[s.symbol] = s.daily; } catch { } }
  try { const ix = rd('dex-data/state-history/index.json'); for (const p of [...(ix.pairs || []), ...(ix.singles || [])]) names[p.key] = p.name + (p.dex && p.dex !== 'Astroport' ? ` (${p.dex})` : ''); } catch { }
  const doc = derive({ daily, epochs, tokens, prices, names }); doc.builtAt = new Date().toISOString(); doc.counters_read_to = last ? probe.block_time : null;
  // the sampled transactions: where the take went, and how much of the counters' total they cover
  try { const tx = rd('tla-take-rate/daily.json'); let a = 0n, b = 0n; for (const [k, v] of Object.entries(daily.lifetime_sent)) { b += 0n; } const cover = []; for (const [k, v] of Object.entries(daily.lifetime_sent)) { const t = BigInt(tx.lifetime[k] || 0), w = BigInt(v); if (w > 0n) cover.push(Number((t * 10000n) / w) / 100); }
    cover.sort((x, y) => x - y); doc.sampled_transactions = { transactions: tx.txs, first_day: tx.first_day, last_day: tx.last_day, sent_to: tx.recipients, median_pct_of_the_counters_they_add_up_to: cover.length ? cover[Math.floor(cover.length / 2)] : null, note: 'the weekly record holds a part of the distribution transactions (the keeper distributes every four hours); every one of them sent the take to the address(es) in sent_to' }; } catch { }
  if (last) { let accrued = 0; doc.accrued_not_sent_assets = Object.entries(last.taken).filter(([k, v]) => BigInt(v) > BigInt(last.harvested[k] || 0)).length; }
  fs.writeFileSync(path.join(core, 'tla-take-rate/current.json'), JSON.stringify(doc));
  console.log(JSON.stringify({ first: doc.first_day, last: doc.last_day, rounds: doc.rounds, counter_fell: doc.counter_fell, totals: doc.totals, months: doc.months.map((m) => [m.m, Math.round(m.usd_all), Math.round(m.usd_implied)]), top_tokens: doc.tokens.slice(0, 12).map((t) => [t.symbol, t.amount, t.usd_on_the_day, t.usd_implied]), top_pools: doc.pools.slice(0, 10).map((p) => [p.name, p.bucket, p.usd_on_the_day, p.usd_implied]), unpriced: doc.unpriced.slice(0, 10), sampled: doc.sampled_transactions }, null, 0));
}
