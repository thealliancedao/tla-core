#!/usr/bin/env node
// take-derive.mjs 1.4.0 (2026-12-13) — NO NETWORK. 1.1.0: the amounts come from the staking contracts' own counters at each round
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
import fs from 'fs'; import zlib from 'zlib'; import path from 'path'; import { fileURLToPath } from 'url';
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

/** Today: what the recipient holds, what everything sent would be worth now, what has accrued and not been sent, the yearly pace.
 *  `snapshot` = member-data/tla-snapshot/current.json (each pool's reserves, LP supply and dollar value now). */
export function nowSection({ now, lifetimeSent, snapshot, tokens, prices, names = {} }) {
  const tok = (denom) => tokens[bare(denom)] || (bare(denom) === 'uluna' ? { symbol: 'LUNA', decimals: 6 } : null);
  const latest = (sym) => { const s = prices[sym]; if (!s) return null; const k = Object.keys(s).sort().pop(); return k ? Number(s[k]) : null; };
  const pool = {}; for (const p of snapshot.pools || []) { const h = p.lp_health, ts = h && Number(h.total_share); if (!p.gauge_pool_id || !h || !(ts > 0) || !(h.total_pool_usd > 0)) continue;
    pool[p.gauge_pool_id] = { name: p.name + (p.dex && !/astroport/i.test(p.dex) ? ` (${p.dex})` : ''), usd: h.total_pool_usd / ts, sides: [h.asset_0, h.asset_1].filter(Boolean).map((a) => ({ symbol: a.symbol, per: a.amount_human / ts })) }; }
  const unit = (asset) => { if (NOT_VALUED[asset]) return null; if (pool[asset]) return pool[asset]; const t = tok(asset), px = t && latest(t.symbol); return t && px != null ? { name: t.symbol, usd: px / 10 ** t.decimals, sides: [{ symbol: t.symbol, per: 1 / 10 ** t.decimals }] } : null; };
  const sentBy = {}, takenBy = {}, bucketsOf = {}; for (const [k, v] of Object.entries(lifetimeSent)) { const a = k.slice(k.indexOf('|') + 1); sentBy[a] = (sentBy[a] || 0n) + BigInt(v); (bucketsOf[a] ??= new Set()).add(k.slice(0, k.indexOf('|'))); }
  let accrued = 0, accruedUnvalued = 0; for (const [b, rows] of Object.entries(now.counters)) for (const [a, v] of Object.entries(rows)) { const d = BigInt(v[0]) - BigInt(v[1]); if (d <= 0n) continue; const u = unit(a); if (u) accrued += Number(d) * u.usd; else accruedUnvalued++; }
  let sentNow = 0, heldNow = 0; const rows = [], notValued = [];
  for (const a of new Set([...Object.keys(sentBy), ...Object.keys(now.holdings)])) { const sent = sentBy[a] || 0n, held = BigInt(now.holdings[a] || 0), u = unit(a); if (sent === 0n && held === 0n) continue;
    if (!u) { notValued.push({ key: a, name: names[a] || (tok(a) || {}).symbol || null, sent_units: String(sent), held_units: String(held), why: NOT_VALUED[a] || 'no pool value or price today' }); continue; }
    const su = Number(sent) * u.usd, hu = Number(held) * u.usd; sentNow += su; heldNow += hu; const ratio = sent > 0n ? Number(held * 10000n / sent) / 100 : null;
    rows.push({ key: a, name: u.name || names[a] || null, buckets: [...(bucketsOf[a] || [])], sent_units: String(sent), sent_usd_today: r2(su), held_units: String(held), held_usd: r2(hu), held_pct_of_sent: ratio,
      status: sent === 0n ? 'not from the take' : ratio < 5 ? 'moved out' : ratio < 95 ? 'part moved' : ratio <= 105 ? 'kept' : 'added to', held_tokens: held > 0n ? u.sides.map((s) => ({ symbol: s.symbol, amount: r2(Number(held) * s.per) })) : undefined }); }
  rows.sort((x, y) => Math.max(y.held_usd, y.sent_usd_today) - Math.max(x.held_usd, x.sent_usd_today));
  const coins = (now.coins || []).map((c) => { const t = tok(c.denom), px = t && latest(t.symbol); return t ? { symbol: t.symbol, amount: r2(Number(c.amount) / 10 ** t.decimals), usd: px != null ? r2(Number(c.amount) / 10 ** t.decimals * px) : null } : { denom: c.denom.length > 24 ? c.denom.slice(0, 12) + '…' + c.denom.slice(-6) : c.denom, amount_raw: c.amount, usd: null }; }).sort((x, y) => (y.usd || 0) - (x.usd || 0));
  let staked = 0, pace = 0; for (const p of snapshot.pools || []) { if (p.status !== 'active') continue; const s = p.staked_in_tla_usd || 0, r = Number((p.amp_lp || {}).yearly_take_rate) || 0; staked += s; pace += s * r; }
  const st = Object.values(now.staked_back || {});
  return { at: now.at, height: now.height, recipient: now.recipient, rate_pct: 10, staked_in_active_pools_usd: r0(staked), pace_usd_a_year: r0(pace), accrued_not_sent_usd: r2(accrued), accrued_assets_not_valued: accruedUnvalued || undefined,
    everything_sent_at_todays_prices_usd: r2(sentNow), held_as_lp_usd: r2(heldNow), held_coins_usd: r2(coins.reduce((t, c) => t + (c.usd || 0), 0)), staked_back_into_tla: st.every((x) => x === 0) ? false : st.some((x) => x > 0) ? true : null,
    by_status: ['kept', 'added to', 'part moved', 'moved out', 'not from the take'].map((k) => { const g = rows.filter((x) => x.status === k); return { status: k, pools: g.length, sent_usd_today: r2(g.reduce((t, x) => t + x.sent_usd_today, 0)), held_usd: r2(g.reduce((t, x) => t + x.held_usd, 0)) }; }).filter((g) => g.pools),
    lp: rows, coins, not_valued: notValued };
}
const r0 = (x) => Math.round(x);

/** What the account the take was sent to did next — from tla-take-rate/follow.json.gz (that account's own transactions).
 *  Kept: the transactions it signed that move a token it got from the take recipient, or a token such a move released. */
export function followSection({ follow, recipient, nowDoc, tokens, prices }) {
  const tok = (a) => { const d = bare(a); return tokens[d] || (d === 'uluna' ? { symbol: 'LUNA', decimals: 6 } : null); };
  const latest = (sym) => { const s = prices[sym]; if (!s) return null; const k = Object.keys(s).sort().pop(); return k ? Number(s[k]) : null; };
  const lp = Object.fromEntries([...(nowDoc.lp || []), ...(nowDoc.not_valued || [])].map((x) => [x.key, x]));
  const item = (a, units, w) => { const L = lp[a], t = tok(a), n = Number(units); let r;
    if (L && L.sent_usd_today != null) r = { name: L.name, is_take_lp: true, usd_today: Number(L.sent_units) > 0 ? r2(n * L.sent_usd_today / Number(L.sent_units)) : null };
    else if (L) r = { name: L.name || (t && t.symbol) || null, is_take_lp: true, usd_today: null };
    else { const px = t && latest(t.symbol); r = t ? { name: t.symbol, amount: n / 10 ** t.decimals, usd_today: px != null ? r2(n / 10 ** t.decimals * px) : null } : { name: bare(a).length > 24 ? bare(a).slice(0, 12) + '…' + bare(a).slice(-6) : bare(a), usd_today: null }; }
    if (r.amount != null) r.amount = Number(r.amount.toPrecision(6)); r.key = a; r.with = w === recipient ? 'the take recipient' : w === IBC_TAG ? 'the IBC bridge' : /^terra1/.test(String(w)) ? String(w).slice(0, 9) + '…' + String(w).slice(-5) : w || null; return r; };
  const fold = (rows) => { const m = new Map(); for (const [a, amt, w] of rows) { const k = a + '|' + w; m.set(k, [a, (m.get(k) ? m.get(k)[1] : 0n) + BigInt(amt), w]); } return [...m.values()]; };
  // bal = how much of each token in the account can have come from the take: credited by what the take recipient sent and by what
  // a withdrawal or swap of such tokens released; a move draws on it first ("at most this much of the move came from the take").
  const bal = {}, steps = [], got = [], sum = { back: {}, bridged: {}, elsewhere: {} }; const add = (o, k, r) => { const e = (o[k] ??= { amount: 0, usd_today: 0 }); e.amount += r.amount || 0; e.usd_today += r.usd_today || 0; };
  for (const [hash, x] of Object.entries(follow.txs || {}).sort((p, q) => (p[1].t < q[1].t ? -1 : 1))) { if (!x.ok) continue; const day = x.t.slice(0, 10);
    const fromR = x.in.filter((r) => r[2] === recipient); if (fromR.length) { for (const r of fromR) bal[r[0]] = (bal[r[0]] || 0) + Number(r[1]); got.push({ day, tx: hash, items: fold(fromR).map(([a, u, w]) => item(a, u, w)) }); continue; }
    if (!x.msgs.some((m) => m.mine)) continue;
    const outs = fold(x.out.filter((r) => !(r[0] === 'native:uluna' && Number(r[1]) < 1e6))).map(([a, u, w]) => { const n = Number(u), used = Math.min(n, bal[a] || 0); return { a, n, w, used }; }).filter((o) => o.used > 0 && o.used >= o.n * 1e-6); if (!outs.length) continue;
    const acts = new Set(x.calls.map((c) => c[1])), ibc = x.msgs.find((m) => m.ty === 'MsgTransfer');
    const what = outs.some((o) => o.w === recipient) ? 'sent back to the take recipient' : ibc ? 'bridged out of Terra' : acts.has('withdraw_liquidity') ? 'withdrew liquidity' : [...acts].some((a) => /swap/.test(a)) ? 'swapped' : [...acts].some((a) => /supply|deposit|bond|stake/.test(a)) ? 'supplied to a contract' : outs.some((o) => /^account-/.test(String(o.w))) ? 'sent to an account' : 'sent to a contract';
    const frac = Math.min(...outs.map((o) => o.used / o.n)), releases = what === 'withdrew liquidity' || what === 'swapped';
    const o = outs.map((q) => { bal[q.a] -= q.used; const r = item(q.a, q.n, ibc ? IBC_TAG : q.w), part = item(q.a, q.used, q.w); if (q.used < q.n * 0.999) { r.from_the_take_at_most = part.amount; r.from_the_take_at_most_usd = part.usd_today; } r._take = part; return r; });
    const i = releases ? fold(x.in).map(([a, u, w]) => { bal[a] = (bal[a] || 0) + Number(u) * frac; return item(a, u, w); }) : [];
    for (const r of o) { const t = r._take; delete r._take; if (r.is_take_lp) continue; const k = r.name; if (what === 'sent back to the take recipient') add(sum.back, k, t); else if (what === 'bridged out of Terra') add(sum.bridged, k + ' → ' + (ibc.receiver_prefix || '?'), t); else if (!releases) add(sum.elsewhere, k + ' → ' + (r.with || '?'), t); }
    steps.push({ day, tx: hash, what, to_chain: ibc ? ibc.receiver_prefix || null : undefined, out: o, in: i }); }
  const list = (o) => Object.entries(o).map(([k, v]) => ({ what: k, amount: Number(v.amount.toPrecision(6)), usd_today: r2(v.usd_today) })).sort((p, q) => q.usd_today - p.usd_today), total = (o) => r2(Object.values(o).reduce((t, v) => t + v.usd_today, 0));
  const recv = r2(got.reduce((t, g) => t + g.items.reduce((u, r) => u + (r.usd_today || 0), 0), 0)), lastOut = steps.length ? steps[steps.length - 1].day : null, waiting = got.filter((g) => !lastOut || g.day > lastOut);
  return { account: follow.account, read: { from_height: follow.from_height, transactions: Object.keys(follow.txs || {}).length, at: follow.ran_at, via: follow.via },
    received_from_the_take_recipient: { times: got.length, usd_today: recv, first: got.length ? got[0].day : null, last: got.length ? got[got.length - 1].day : null },
    sent_back_to_the_take_recipient: { usd_today: total(sum.back), tokens: list(sum.back) }, bridged_out_of_terra: { usd_today: total(sum.bridged), tokens: list(sum.bridged) }, sent_elsewhere_on_terra: { usd_today: total(sum.elsewhere), tokens: list(sum.elsewhere) },
    received_and_not_moved_since: waiting.map((g) => ({ day: g.day, usd_today: r2(g.items.reduce((u, r) => u + (r.usd_today || 0), 0)), items: g.items.map((r) => r.name) })),
    steps,
    note: 'The account\'s own signed transactions that move a token it received from the take recipient, or a token such a move released (a withdrawal\'s or a swap\'s proceeds). The account also holds tokens from elsewhere, and a token is not marked by its source: each move is counted as coming from the take first, so the sums are the MOST that can have come from the take, and a row says so where the move was larger. What happens on another chain after a bridge, and what arrives back over a bridge, is not followed. Dollars are today\'s.' };
}

// account-41cb78 is the chain's own IBC transfer module account: its address is the bech32 of sha256("transfer")[:20] (checked
// 13 Dec 2026 against the address the xASTRO went to). A token sent there has been bridged out of Terra — not paid to anybody.
export const IBC_TAG = 'account-41cb78';
/** What the recipient did with it — from tla-take-rate/trace-txs.json.gz (the recipient's own transactions that move the take).
 *  `nowDoc` = the section above. A row's dollars are today's: the pool's value per LP token now × the units moved. */
export function traceSection({ store, nowDoc, tokens, prices, proposals = {} }) {
  const tok = (a) => { const d = bare(a); return tokens[d] || (d === 'uluna' ? { symbol: 'LUNA', decimals: 6 } : null); };
  const latest = (sym) => { const s = prices[sym]; if (!s) return null; const k = Object.keys(s).sort().pop(); return k ? Number(s[k]) : null; };
  const lp = Object.fromEntries((nowDoc.lp || []).map((x) => [x.key, x])), nv = Object.fromEntries((nowDoc.not_valued || []).map((x) => [x.key, x])), onList = (a) => !!(lp[a] || nv[a]);
  const short = (w) => (w === IBC_TAG ? 'the IBC bridge' : /^account-/.test(String(w)) ? w : /^terra1/.test(String(w)) ? String(w).slice(0, 9) + '…' + String(w).slice(-5) : w || null), kindOf = (w) => (w === IBC_TAG ? 'bridge' : /^account-/.test(String(w)) ? 'account' : /^terra1/.test(String(w)) ? 'contract' : w);
  const row = (a, units) => { const L = lp[a], t = tok(a), n = Number(units);
    if (L) return { key: a, name: L.name, is_take_lp: true, units: String(units), usd_today: Number(L.sent_units) > 0 ? r2(n * L.sent_usd_today / Number(L.sent_units)) : null, pct_of_what_the_take_sent: Number(L.sent_units) > 0 ? r2(n / Number(L.sent_units) * 100) : null };
    if (nv[a]) return { key: a, name: nv[a].name || (t && t.symbol) || null, is_take_lp: true, units: String(units), amount: t ? r2(n / 10 ** t.decimals) : undefined, usd_today: null, pct_of_what_the_take_sent: null };
    const px = t && latest(t.symbol); return t ? { name: t.symbol, amount: r2(n / 10 ** t.decimals), usd_today: px != null ? r2(n / 10 ** t.decimals * px) : null } : { name: bare(a).length > 24 ? bare(a).slice(0, 12) + '…' + bare(a).slice(-6) : bare(a), units: String(units), usd_today: null }; };
  const fold = (rows) => { const m = new Map(); for (const [a, amt, w] of rows) { const k = a + '|' + w; m.set(k, [a, (m.get(k) ? m.get(k)[1] : 0n) + BigInt(amt), w]); } return [...m.values()]; };
  const txs = [], perPool = {}, how = {};
  for (const [hash, x] of Object.entries(store.txs || {}).sort((p, q) => (p[1].t < q[1].t ? -1 : 1))) { const withdraws = new Set(x.calls.filter((c) => c[1] === 'withdraw_liquidity').map((c) => c[0])), hasW = withdraws.size > 0;
    const sent = fold(x.out).map(([a, u, w]) => { const r = row(a, u), k = kindOf(w); r.to = short(w); r.to_kind = k;
      if (r.is_take_lp) { r.how = k === 'bridge' ? 'bridged out of Terra' : k === 'account' ? 'sent to an account' : k === 'burned' ? 'burned' : hasW ? 'withdrawn through its pool' : 'sent to a contract';
        (perPool[a] ??= []).push({ day: x.t.slice(0, 10), proposal: x.proposals[0] || null, how: r.how, to: r.to, pct_of_what_the_take_sent: r.pct_of_what_the_take_sent });
        const H = (how[r.how] ??= { how: r.how, assets: new Set(), usd_today: 0, not_valued: new Set(), to: new Set() }); H.assets.add(a); if (r.usd_today != null) H.usd_today += r.usd_today; else H.not_valued.add(r.name || a); if (k === 'account') H.to.add(r.to); }
      return r; });
    const received = fold(x.in).map(([a, u, w]) => { const r = row(a, u); r.from = short(w); return r; });
    txs.push({ day: x.t.slice(0, 10), proposal: x.proposals[0] || null, title: (proposals[x.proposals[0]] || {}).title || null, tx: hash, kind: x.kind, calls: [...new Set(x.calls.map((c) => c[1]))], sent, received }); }
  for (const L of nowDoc.lp || []) if (perPool[L.key]) L.left = perPool[L.key];
  const moved = (nowDoc.lp || []).filter((x) => x.status === 'moved out' || x.status === 'part moved'), seen = moved.filter((x) => x.left);
  return { read: store.read || null, read_at: store.readAt || null, transactions_kept: txs.length,
    by_how: Object.values(how).map((h) => ({ how: h.how, assets: h.assets.size, usd_today: r2(h.usd_today), not_valued: [...h.not_valued], accounts: h.to.size || undefined })).sort((p, q) => q.usd_today - p.usd_today),
    moved_pools: { on_the_tab: moved.length, with_the_transaction_found: seen.length, usd_today: r2(moved.reduce((t, x) => t + x.sent_usd_today, 0)), usd_today_found: r2(seen.reduce((t, x) => t + x.sent_usd_today, 0)) },
    txs,
    note: 'Every transaction in which the recipient contract itself acted was read (a DAO acts only when a passed proposal is executed); kept are the ones that move the take: a token the take sent leaving, liquidity being added, a swap, or a token released by an earlier withdrawal being sent on. LUNA released by a withdrawal is not followed further — it cannot be told apart from the contract\'s other LUNA. An account is shown as a tag (the same account, the same tag), not its address; the proposal number is the public record. Dollars are today\'s. The record does not say who an account belongs to or what it did next.' };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const counters = rd('tla-take-rate/counters.json'), epochs = {}, tokens = {}, prices = {}, names = {};
  let last = null, probe = null, now = null; try { now = rd('tla-take-rate/now.json'); last = { day: String(now.at).slice(0, 10), harvested: {}, taken: {} }; for (const [b, rows] of Object.entries(now.counters)) for (const [k, v] of Object.entries(rows)) { last.taken[`${b}|${k}`] = v[0]; last.harvested[`${b}|${k}`] = v[1]; } probe = { block_time: now.at }; } catch { }
  if (!last) try { probe = rd('docs/fixtures/2026-12-13/take-rate-probe.json'); last = { day: String(probe.block_time).slice(0, 10), harvested: {}, taken: {} }; for (const [b, s] of Object.entries(probe.staking)) for (const w of s.whitelisted_asset_details || []) { const k = w.info.cw20 ? 'cw20:' + w.info.cw20 : 'native:' + w.info.native; last.harvested[`${b}|${k}`] = w.config.harvested; last.taken[`${b}|${k}`] = w.config.taken; } } catch { }
  const daily = countersToDaily(counters, last);
  for (const f of fs.readdirSync(path.join(core, 'dex-data/state-history/epochs')).filter((x) => /^\d+\.json$/.test(x))) { try { const e = rd('dex-data/state-history/epochs/' + f); epochs[e.epoch] = e.pairs || {}; } catch { } }
  for (const t of rd('token-catalog/snapshots/current.json').tokens || []) { const e = t.effective || {}, g = t.discovered || {}; const sym = e.symbol || g.symbol, dec = e.decimals ?? g.decimals; if (t.denom && sym && dec != null) tokens[bare(t.denom)] = { symbol: sym, decimals: Number(dec) }; }
  for (const f of fs.readdirSync(path.join(core, 'price-history/series')).filter((x) => x.endsWith('.json'))) { try { const s = rd('price-history/series/' + f); if (s.symbol && s.daily) prices[s.symbol] = s.daily; } catch { } }
  try { const ix = rd('dex-data/state-history/index.json'); for (const p of [...(ix.pairs || []), ...(ix.singles || [])]) names[p.key] = p.name + (p.dex && p.dex !== 'Astroport' ? ` (${p.dex})` : ''); } catch { }
  const doc = derive({ daily, epochs, tokens, prices, names }); doc.builtAt = new Date().toISOString(); doc.counters_read_to = last ? probe.block_time : null;
  // the sampled transactions: where the take went, and how much of the counters' total they cover
  try { const tx = rd('tla-take-rate/daily.json'); let a = 0n, b = 0n; for (const [k, v] of Object.entries(daily.lifetime_sent)) { b += 0n; } const cover = []; for (const [k, v] of Object.entries(daily.lifetime_sent)) { const t = BigInt(tx.lifetime[k] || 0), w = BigInt(v); if (w > 0n) cover.push(Number((t * 10000n) / w) / 100); }
    cover.sort((x, y) => x - y); doc.sampled_transactions = { transactions: tx.txs, first_day: tx.first_day, last_day: tx.last_day, sent_to: tx.recipients, median_pct_of_the_counters_they_add_up_to: cover.length ? cover[Math.floor(cover.length / 2)] : null, note: 'the weekly record holds a part of the distribution transactions (the keeper distributes every four hours); every one of them sent the take to the address(es) in sent_to' }; } catch { }
  if (now) try { doc.now = nowSection({ now, lifetimeSent: daily.lifetime_sent, snapshot: rd('member-data/tla-snapshot/current.json'), tokens, prices, names }); } catch (e) { doc.now = null; console.error('now section not built: ' + e.message); }
  if (doc.now) try { const store = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(core, 'tla-take-rate/trace-txs.json.gz'))).toString('utf8')); let proposals = {}; try { proposals = rd('tla-take-rate/trace-proposals.json').proposals || {}; } catch { } doc.trace = traceSection({ store, nowDoc: doc.now, tokens, prices, proposals }); } catch (e) { doc.trace = null; if (fs.existsSync(path.join(core, 'tla-take-rate/trace-txs.json.gz'))) console.error('trace section not built: ' + e.message); }
  if (doc.trace) try { const follow = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(core, 'tla-take-rate/follow.json.gz'))).toString('utf8')); doc.trace.followed = followSection({ follow, recipient: doc.now.recipient.address, nowDoc: doc.now, tokens, prices }); } catch (e) { if (fs.existsSync(path.join(core, 'tla-take-rate/follow.json.gz'))) console.error('follow section not built: ' + e.message); }
  // who decides (tla-take-rate/roles.json, read by hand from a public node) — carried without the per-proposal vote lists
  try { const r = rd('tla-take-rate/roles.json'); doc.roles = { read_at: r.at, daos: (r.daos || []).filter((d) => !d.error).map((d) => ({ name: d.name, is_the_take_recipient: d.is_the_take_recipient, admin_is: d.admin_is, members: d.members, total_weight: d.total_weight, rule: d.rule, proposals_read: d.proposals_read, votes_not_read: d.votes_not_read, former_voters: d.former_voters, voting_record: d.voting_record })), accounts: r.accounts, context: r.context, note: r.note }; } catch (e) { if (fs.existsSync(path.join(core, 'tla-take-rate/roles.json'))) console.error('roles not carried: ' + e.message); }
  fs.writeFileSync(path.join(core, 'tla-take-rate/current.json'), JSON.stringify(doc));
  console.log(JSON.stringify({ first: doc.first_day, last: doc.last_day, rounds: doc.rounds, counter_fell: doc.counter_fell, totals: doc.totals, months: doc.months.map((m) => [m.m, Math.round(m.usd_all), Math.round(m.usd_implied)]), top_tokens: doc.tokens.slice(0, 12).map((t) => [t.symbol, t.amount, t.usd_on_the_day, t.usd_implied]), top_pools: doc.pools.slice(0, 10).map((p) => [p.name, p.bucket, p.usd_on_the_day, p.usd_implied]), unpriced: doc.unpriced.slice(0, 10), sampled: doc.sampled_transactions, now: doc.now && Object.assign({}, doc.now, { lp: doc.now.lp.slice(0, 8), coins: doc.now.coins.slice(0, 8), not_valued: doc.now.not_valued.length }) }, null, 0));
}
