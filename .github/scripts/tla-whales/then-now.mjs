#!/usr/bin/env node
// then-now.mjs 1.0.0 (2026-12-13) — NO NETWORK. Liquidity that left the Alliance, what that did to the reward rate, and who is
// still there. Asked in public (13 Dec 2026): "can we get stats on this? how has the apr jumped …" — this is the neutral answer:
// counts and sums for every pool and every account the same way. It names nobody and says nothing about why anyone moved.
//
// Reads only files already in this repo:
//   · dex-data/eris-apr/daily/*.json  — per pool, per day: LP staked (units and $), LUNA paid per year, the reward rate
//   · tla-whales/current.json         — today's holders per pool (the daily whales read)
//   · tla-whales/history.json         — this script's own day-by-day memory of the whales read (it appends today)
// Writes tla-whales/then-now.json and tla-whales/history.json.
//
// Rules: a dollar change is always split into "price moved" and "liquidity moved" (LP units × today's price); a pool/day whose
// $ per LP unit is more than 4× off that pool's own median (a bad upstream pool size, as on 8 Dec 2026) is revalued at the
// median and counted in `repaired`; every total must reconcile or nothing is written.
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const core = process.env.CORE || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const rd = (rel) => JSON.parse(fs.readFileSync(path.join(core, rel), 'utf8'));
const VERSION = 'tla-then-now-1.1.0'   /* 1.1.0 (2026-12-13, owner: "should be able to see how whales are benefiting from it"): per account, LUNA earned a week then and now → tla-whales/earning.json, and the sum for the accounts that stayed */, MIN_USD = 50;
const dayOf = (iso) => String(iso).slice(0, 10), addDays = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const median = (xs) => { const s = xs.filter((x) => x > 0 && isFinite(x)).sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : null; };
const r2 = (x) => (x == null || !isFinite(x) ? null : Math.round(x * 100) / 100), r0 = (x) => (x == null || !isFinite(x) ? null : Math.round(x));

// ── 1. the pools, day by day ────────────────────────────────────────────────────────────────────────────────────────────────
export function loadDays(dir) {
  const days = {};
  for (const f of fs.readdirSync(path.join(core, dir)).filter((x) => /^\d{4}-\d{2}-\d{2}\.json$/.test(x)).sort()) {
    let doc; try { doc = rd(`${dir}/${f}`); } catch { continue; }
    const rows = {};
    for (const p of doc.pools || []) { const raw = Number(p.tla_staked_raw), usd = Number(p.tla_staked_usd); if (!(raw > 0) || !(usd > 0)) continue;
      rows[p.gauge_pool_id] = { name: p.pool_name, bucket: p.gauge, dex: p.dex, raw, usd, yearUsd: Number(p.incentives_usd_per_year) || 0, yearLuna: Number(p.incentives_luna_per_year) || 0 }; }
    if (Object.keys(rows).length) days[f.slice(0, 10)] = { rows, luna: Number(doc.meta?.luna_price_used_usd) || null };
  }
  return days;
}
/** Revalue pool/days whose $ per LP unit is far off that pool's own median. Returns how many were repaired. */
export function repair(days) {
  const px = {}; for (const d of Object.values(days)) for (const [k, r] of Object.entries(d.rows)) (px[k] ??= []).push(r.usd / r.raw);
  let n = 0;
  for (const d of Object.values(days)) for (const [k, r] of Object.entries(d.rows)) { const m = median(px[k]); const p = r.usd / r.raw;
    if (m && (p > m * 4 || p < m / 4)) { r.usd = r.raw * m; r.repaired = true; n++; } }
  // a second guard on the dollars themselves: a pool worth more than 10× its own usual value for a day (xASTRO, late Sept and
  // Oct 2026: the staked amount itself was misread, so the price test above could not see it) is set to its usual value
  const us = {}; for (const d of Object.values(days)) for (const [k, r] of Object.entries(d.rows)) (us[k] ??= []).push(r.usd);
  for (const d of Object.values(days)) for (const [k, r] of Object.entries(d.rows)) { const m = median(us[k]); if (m && us[k].length >= 5 && r.usd > m * 10) { r.raw = r.raw * (m / r.usd); r.usd = m; if (!r.repaired) n++; r.repaired = true; } }
  return n;
}
const totals = (d) => { let usd = 0, year = 0; for (const r of Object.values(d.rows)) { usd += r.usd; year += r.yearUsd; } return { usd, year, apr: usd > 0 ? (year / usd) * 100 : null, pools: Object.keys(d.rows).length }; };
const nearest = (days, want) => { const ks = Object.keys(days).sort(); let best = null; for (const k of ks) if (k <= want) best = k; return best ?? ks[0]; };
/** now − then = price + flow + joined − dropped, pool by pool. */
export function split(then, now) {
  let price = 0, flow = 0, joined = 0, dropped = 0;
  for (const [k, n] of Object.entries(now.rows)) { const t = then.rows[k]; if (!t) { joined += n.usd; continue; } const pxN = n.usd / n.raw, pxT = t.usd / t.raw; flow += (n.raw - t.raw) * pxN; price += t.raw * (pxN - pxT); }
  for (const [k, t] of Object.entries(then.rows)) if (!now.rows[k]) dropped += t.usd;
  return { price, flow, joined, dropped };
}

// ── 2. the holders, today and remembered ────────────────────────────────────────────────────────────────────────────────────
export function summarise(whales, lunaWk = {}) {
  const acct = {}, label = {}, pools = {}, earn = {};
  for (const p of whales.pools || []) { const usd = Number(p.staked_usd) || 0, hs = p.holders || []; if (!(usd > 0) || !hs.length) continue;
    const pcts = hs.map((h) => Number(h.pct) || 0).sort((a, b) => b - a);
    pools[p.key] = [hs.length, r2(pcts[0] ?? 0), r2(pcts.slice(0, 5).reduce((a, b) => a + b, 0)), r0(usd)];
    for (const h of hs) { acct[h.a] = (acct[h.a] || 0) + (usd * (Number(h.pct) || 0)) / 100; earn[h.a] = (earn[h.a] || 0) + ((lunaWk[p.key] || 0) * (Number(h.pct) || 0)) / 100; if (h.protocol) label[h.a] = h.protocol; } }
  const groups = {}; for (const [a, v] of Object.entries(acct)) { const g = label[a] || 'no label'; groups[g] = (groups[g] || 0) + v; }
  const vals = Object.values(acct).sort((a, b) => b - a), sum = vals.reduce((a, b) => a + b, 0), top = (n) => (sum > 0 ? r2((vals.slice(0, n).reduce((a, b) => a + b, 0) / sum) * 100) : null);
  return { at: whales.capturedAt, staked_usd: r0(sum), accounts_n: vals.filter((v) => v >= MIN_USD).length, top: [top(1), top(5), top(10)], pools, groups: Object.fromEntries(Object.entries(groups).map(([k, v]) => [k, r0(v)])), acct, earn, luna_wk: r0(Object.values(lunaWk).reduce((a, b) => a + b, 0)) };
}
const KEEP_ANCHORS = 13; const ANCHOR_EVERY = 7;   // days between remembered per-account pictures (the account list itself is already public in current.json)
export function remember(history, s) {
  const day = dayOf(s.at); history.schemaVersion = 1; history.days ??= {}; history.anchors ??= {};
  history.days[day] = { at: s.at, staked_usd: s.staked_usd, accounts_n: s.accounts_n, top: s.top, pools: s.pools, groups: s.groups };
  const as = Object.keys(history.anchors).sort(), last = as[as.length - 1];
  if (!last || (Date.parse(day) - Date.parse(last)) / 864e5 >= ANCHOR_EVERY) history.anchors[day] = Object.fromEntries(Object.entries(s.acct).filter(([, v]) => v >= 1).map(([a, v]) => [a, [r0(v), r2(s.earn[a] || 0)]]));   // [$ staked, LUNA earned a week at that day's shares]; history.anchor_luna_wk[day] = all LUNA paid that week
  if (history.anchors[day]) (history.anchor_luna_wk ??= {})[day] = s.luna_wk;
  const keep = Object.keys(history.anchors).sort(); for (const k of keep.slice(1, Math.max(1, keep.length - KEEP_ANCHORS))) delete history.anchors[k];   // the first picture is kept for good, then the newest ones
  return history;
}
const usdOf = (v) => (Array.isArray(v) ? v[0] : v) || 0, lunaOf = (v) => (Array.isArray(v) ? v[1] : null);
/** LUNA paid a week per pool on a day (the pool's yearly LUNA ÷ 52.18) */
export const lunaWeekOf = (d) => Object.fromEntries(Object.entries(d.rows).map(([k, r]) => [k, r.yearLuna / (365.25 / 7)]));
export function moved(thenAcct, nowAcct) {
  const m = { left: 0, cut: 0, same: 0, added: 0, new: 0 };
  for (const [a, v] of Object.entries(thenAcct)) { const x = usdOf(v); if (x < MIN_USD) continue; const y = nowAcct[a] || 0; m[y < x * 0.05 ? 'left' : y < x * 0.75 ? 'cut' : y < x * 1.25 ? 'same' : 'added']++; }
  for (const [a, y] of Object.entries(nowAcct)) if (y >= MIN_USD && usdOf(thenAcct[a]) < MIN_USD) m.new++;
  return m;
}

// ── 3. put together ─────────────────────────────────────────────────────────────────────────────────────────────────────────
export function build(days, whales, history, builtAt = new Date().toISOString()) {
  // a day that read under half the usual number of pools (the first day of the record, a failed run) is not a day to compare with
  { const cnt = Object.values(days).map((d) => Object.keys(d.rows).length), m = median(cnt); for (const [k, d] of Object.entries(days)) if (Object.keys(d.rows).length < m / 2) delete days[k]; }
  const repaired = repair(days), ks = Object.keys(days).sort(); if (ks.length < 2) throw new Error('fewer than two days of pool history');
  const last = ks[ks.length - 1], now = days[last], tN = totals(now);
  const win = { d30: nearest(days, addDays(last, -30)), d90: nearest(days, addDays(last, -90)), first: ks[0] };
  const pxNow = Object.fromEntries(Object.entries(now.rows).map(([k, r]) => [k, r.usd / r.raw]));
  const atTodays = (d) => { let v = 0; for (const [k, r] of Object.entries(d.rows)) v += pxNow[k] != null ? r.raw * pxNow[k] : r.usd; return v; };
  const point = (k) => { const t = totals(days[k]); return { d: k, staked_usd: r0(t.usd), staked_todays_prices_usd: r0(atTodays(days[k])), apr_pct: r2(t.apr), weekly_rewards_usd: r0(t.year / 52), luna_usd: days[k].luna, pools: t.pools }; };
  const series = []; for (let i = ks.length - 1; i >= 0; i -= 7) series.unshift(point(ks[i])); if (series[0].d !== ks[0]) series.unshift(point(ks[0]));
  const head = (k) => { const t = totals(days[k]), sp = split(days[k], now); const out = { d: k, staked_usd: r0(t.usd), apr_pct: r2(t.apr), weekly_rewards_usd: r0(t.year / 52), luna_usd: days[k].luna, pools: t.pools,
      change_usd: r0(tN.usd - t.usd), because: { price_usd: r0(sp.price), liquidity_usd: r0(sp.flow), pools_joined_usd: r0(sp.joined), pools_dropped_usd: r0(-sp.dropped) } };
    const sum = sp.price + sp.flow + sp.joined - sp.dropped; if (Math.abs(sum - (tN.usd - t.usd)) > Math.max(1, Math.abs(tN.usd) * 1e-6)) throw new Error(`split does not reconcile for ${k}: ${sum} vs ${tN.usd - t.usd}`);
    return out; };
  // holders
  const s = summarise(whales, lunaWeekOf(now)); remember(history, s);
  const hDays = Object.keys(history.days).sort(), hFirst = hDays[0], hToday = dayOf(s.at), anchors = Object.keys(history.anchors).sort();
  const anchorDay = anchors.filter((a) => a < hToday)[0] ?? null;   // the oldest remembered per-account picture
  const wk = {}; for (const [k, r] of Object.entries(now.rows)) wk[k] = r.yearUsd / 52;
  const earn = {}; for (const p of whales.pools || []) for (const h of p.holders || []) earn[h.a] = (earn[h.a] || 0) + ((wk[p.key] || 0) * (Number(h.pct) || 0)) / 100;
  const ev = Object.values(earn).sort((a, b) => b - a), es = ev.reduce((a, b) => a + b, 0), etop = (n) => (es > 0 ? r2((ev.slice(0, n).reduce((a, b) => a + b, 0) / es) * 100) : null);
  const then = history.days[hFirst];
  // 1.1.0 — per account: what it earned a week then (at that day's shares and that day's LUNA) and now. LUNA, so a price move is not a gain.
  let earning = null, stayers = null;
  if (anchorDay && Object.values(history.anchors[anchorDay]).some((v) => lunaOf(v) != null)) { const A = history.anchors[anchorDay], accounts = {}, tThen = history.anchor_luna_wk?.[anchorDay] ?? null, tNow = s.luna_wk;
    const cls = (x, y) => (x < MIN_USD ? 'new' : y < x * 0.05 ? 'left' : y < x * 0.75 ? 'cut' : y < x * 1.25 ? 'same' : 'added');
    const sum = { same: [0, 0, 0], added: [0, 0, 0], cut: [0, 0, 0], left: [0, 0, 0], new: [0, 0, 0] };
    for (const a of new Set([...Object.keys(A), ...Object.keys(s.acct)])) { const x = usdOf(A[a]), y = s.acct[a] || 0; if (x < MIN_USD && y < MIN_USD) continue; const lt = lunaOf(A[a]) || 0, ln = s.earn[a] || 0, c = cls(x, y);
      accounts[a] = { c, usd: [r0(x), r0(y)], luna_wk: [r2(lt), r2(ln)] }; sum[c][0]++; sum[c][1] += lt; sum[c][2] += ln; }
    const g = (k) => ({ accounts: sum[k][0], luna_wk_then: r0(sum[k][1]), luna_wk_now: r0(sum[k][2]) });
    stayers = { since: anchorDay, all_luna_wk_then: tThen, all_luna_wk_now: tNow, about_the_same: g('same'), added: g('added'), cut: g('cut'), left: g('left'), new: g('new') };
    earning = { schemaVersion: 1, version: VERSION, builtAt, since: anchorDay, as_of: dayOf(s.at), all_luna_wk: { then: tThen, now: tNow }, how: 'LUNA a week = for each pool, the LUNA the pool is paid a week × the account\'s share of the pool that day; before the take rate; an estimate from shares, not a record of claims', accounts }; }
  const pools = Object.entries(now.rows).map(([k, n]) => { const at = (w) => { const t = days[w].rows[k]; return t ? { usd: r0(t.usd), lp: t.raw, apr_pct: r2(t.usd > 0 ? (t.yearUsd / t.usd) * 100 : null) } : null; };
    const a = at(win.d30), b = at(win.d90), hp = s.pools[k], h0 = then.pools[k];
    return { key: k, name: n.name, bucket: n.bucket, dex: n.dex, now: { usd: r0(n.usd), lp: n.raw, apr_pct: r2((n.yearUsd / n.usd) * 100), weekly_rewards_usd: r0(n.yearUsd / 52) }, d30: a, d90: b,
      lp_change_pct: { d30: a ? r2((n.raw / a.lp - 1) * 100) : null, d90: b ? r2((n.raw / b.lp - 1) * 100) : null },
      holders: hp ? { now: { n: hp[0], top1_pct: hp[1], top5_pct: hp[2] }, then: h0 ? { n: h0[0], top1_pct: h0[1], top5_pct: h0[2] } : null } : null,
      largest_holder_weekly_usd: hp ? r0(((n.yearUsd / 52) * hp[1]) / 100) : null };
  }).sort((x, y) => y.now.usd - x.now.usd);
  const gl = [...new Set([...Object.keys(then.groups), ...Object.keys(s.groups)])].map((g) => ({ label: g, then_usd: then.groups[g] || 0, now_usd: s.groups[g] || 0 })).sort((x, y) => y.now_usd - x.now_usd);
  return { doc: { schemaVersion: 1, version: VERSION, builtAt, as_of: last, windows: win, repaired_pool_days: repaired,
      now: { d: last, staked_usd: r0(tN.usd), apr_pct: r2(tN.apr), weekly_rewards_usd: r0(tN.year / 52), luna_usd: now.luna, pools: tN.pools },
      d30: head(win.d30), d90: head(win.d90), series, pools,
      holders: { since: hFirst, read_at: s.at, then: { staked_usd: then.staked_usd, accounts_n: then.accounts_n, top_pct: then.top }, now: { staked_usd: s.staked_usd, accounts_n: s.accounts_n, top_pct: s.top },
        moved_since: anchorDay, moved: anchorDay ? moved(history.anchors[anchorDay], s.acct) : null, earning: stayers, rewards_now: { weekly_usd: r0(es), top_pct: [etop(1), etop(5), etop(10)] }, groups: gl },
      how: { pools: 'dex-data/eris-apr/daily — every pool on the reward list, LP staked in the Alliance and LUNA paid per year', rate: 'reward rate = LUNA paid per year at that day\'s price ÷ $ staked that day, before the take rate and any fee; trading fees not included',
        because: 'price = LP units then × (price now − price then); liquidity = (LP units now − then) × price now; pools that joined or dropped off the reward list are counted whole',
        holders: 'tla-whales/current.json, remembered once a day since ' + hFirst + '; an account is counted from $' + MIN_USD, moved: 'left = under 5% of its value remains; cut = under 75%; added = over 125%; value moves with prices too',
        labels: 'only labels the public catalog has verified; most accounts have none', earning: 'LUNA a week per account = the LUNA each pool is paid a week × the account\'s share of that pool, then and now; in LUNA so a price move is not counted as a gain; an estimate from shares, before the take rate — tla-whales/earning.json' } }, history, earning };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const days = loadDays('dex-data/eris-apr/daily'), whales = rd('tla-whales/current.json');
  let history = {}; try { history = rd('tla-whales/history.json'); } catch { /* first run */ }
  const { doc, history: h, earning } = build(days, whales, history);
  if (earning) fs.writeFileSync(path.join(core, 'tla-whales/earning.json'), JSON.stringify(earning));
  fs.writeFileSync(path.join(core, 'tla-whales/then-now.json'), JSON.stringify(doc)); fs.writeFileSync(path.join(core, 'tla-whales/history.json'), JSON.stringify(h));
  console.log(JSON.stringify({ as_of: doc.as_of, now: doc.now, d30: doc.d30, d90: doc.d90, moved: doc.holders.moved, earning: doc.holders.earning, repaired: doc.repaired_pool_days, history_days: Object.keys(h.days).length, anchors: Object.keys(h.anchors).length }, null, 1));
}
