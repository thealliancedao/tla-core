#!/usr/bin/env node
// mock-then-now.mjs — then-now.mjs's own check. No network, no repo data: made-up days with a planted bad pool size, a pool that
// drops off the list, one that joins, accounts that leave / cut / add. Exits 1 on any miss.
import assert from 'node:assert/strict';
import { repair, split, summarise, remember, moved, build, lunaWeekOf } from './then-now.mjs';
let n = 0; const ok = (name, f) => { try { f(); n++; } catch (e) { console.error('✗', name, '\n ', e.message); process.exit(1); } };
const row = (raw, usd, yearUsd = usd * 0.5, name = 'P') => ({ name, bucket: 'stable', dex: 'astroport', raw, usd, yearUsd, yearLuna: yearUsd * 20 });
const mk = () => { const days = {}; for (let i = 0; i < 100; i++) { const d = new Date(Date.UTC(2026, 8, 1) + i * 864e5).toISOString().slice(0, 10);
    const rows = { A: row(1000 - i * 5, (1000 - i * 5) * (2 - i * 0.005), 600, 'A'), B: row(500, 500 * 1.0, 100, 'B') };
    if (i < 40) rows.OLD = row(300, 900, 50, 'OLD'); if (i >= 60) rows.NEW = row(200, 400, 80, 'NEW');
    days[d] = { rows, luna: 0.05 - i * 0.0002 }; }
  days['2026-10-20'].rows.B.usd = 500 * 140;   // a bad upstream pool size for one day
  return days; };
const whales = (at, m) => ({ capturedAt: at, pools: [{ key: 'A', staked_usd: 1000, holders: Object.entries(m).map(([a, pct]) => ({ a, pct, ...(a === 'team' ? { protocol: 'Team' } : {}) })) }] });

ok('a bad pool size is revalued at the pool\'s own median, and only that day', () => { const d = mk(); assert.equal(repair(d), 1); assert.equal(Math.round(d['2026-10-20'].rows.B.usd), 500); assert.equal(d['2026-10-20'].rows.B.repaired, true); assert.equal(d['2026-10-21'].rows.B.repaired, undefined); });
ok('price + liquidity + joined − dropped equals the change, exactly', () => { const d = mk(); repair(d); const a = d['2026-09-01'], b = d['2026-12-09']; const s = split(a, b);
  const sum = (x) => Object.values(x.rows).reduce((t, r) => t + r.usd, 0); assert.ok(Math.abs(s.price + s.flow + s.joined - s.dropped - (sum(b) - sum(a))) < 1e-6); assert.equal(s.dropped, 900); assert.equal(s.joined, 400); assert.ok(s.flow < 0 && s.price < 0); });
ok('holders: counts, shares, labels', () => { const s = summarise(whales('2026-11-27T10:00:00Z', { w1: 60, w2: 25, team: 10, dust: 1 })); assert.equal(s.accounts_n, 3); assert.deepEqual(s.top, [62.5, 100, 100]); assert.equal(s.groups.Team, 100); assert.equal(s.groups['no label'], 860); assert.deepEqual(s.pools.A, [4, 60, 96, 1000]); });
ok('moved: left / cut / same / added / new', () => { const m = moved({ a: 1000, b: 1000, c: 1000, d: 1000, dust: 10 }, { a: 10, b: 600, c: 1100, d: 2000, e: 500 }); assert.deepEqual(m, { left: 1, cut: 1, same: 1, added: 1, new: 1 }); });
ok('memory: one row a day, a per-account picture every 7 days, the first kept for good', () => { const h = {}; for (let i = 0; i < 120; i++) remember(h, summarise(whales(new Date(Date.UTC(2026, 10, 27) + i * 864e5).toISOString(), { w1: 60, w2: 30 })));
  assert.equal(Object.keys(h.days).length, 120); const a = Object.keys(h.anchors).sort(); assert.equal(a[0], '2026-11-27'); assert.equal(a.length, 14); assert.ok(a.at(-1) >= '2027-03-19'); });
ok('the whole build reconciles and says since when', () => { const d = mk(), h = {}; remember(h, summarise(whales('2026-11-27T10:00:00Z', { w1: 60, w2: 25, team: 10 })));
  const { doc } = build(d, whales('2026-12-09T05:20:00Z', { w1: 80, w3: 15 }), h, '2026-12-09T06:00:00Z');
  assert.equal(doc.as_of, '2026-12-09'); assert.equal(doc.windows.d30, '2026-11-09'); assert.equal(doc.windows.d90, '2026-09-10'); assert.equal(doc.repaired_pool_days, 1);
  for (const w of [doc.d30, doc.d90]) { const b = w.because; assert.ok(Math.abs(b.price_usd + b.liquidity_usd + b.pools_joined_usd + b.pools_dropped_usd - w.change_usd) <= 2, 'rounded parts add up'); }
  assert.equal(doc.d90.because.pools_dropped_usd, -900); assert.equal(doc.holders.since, '2026-11-27'); assert.equal(doc.holders.moved_since, '2026-11-27'); assert.deepEqual(doc.holders.moved, { left: 2, cut: 0, same: 0, added: 1, new: 1 });
  const A = doc.pools.find((p) => p.key === 'A'); assert.equal(A.holders.then.n, 3); assert.equal(A.holders.now.top1_pct, 80); assert.ok(A.lp_change_pct.d30 < 0 && A.now.apr_pct > A.d30.apr_pct, 'less staked → a higher rate');
  assert.equal(A.largest_holder_weekly_usd, Math.round((600 / 52) * 0.8)); assert.equal(doc.holders.groups.find((g) => g.label === 'Team').now_usd, 0);
  assert.ok(doc.series.length >= 14 && doc.series.at(-1).d === '2026-12-09' && doc.series[0].d === '2026-09-01'); assert.ok(!JSON.stringify(doc).includes('"w1"'), 'no account in the product'); });
ok('earning: LUNA a week per account then and now, classed, and the groups add up to what the pools pay', () => { const d = mk(), h = {}; const first = '2026-11-27', lw = lunaWeekOf(d[first]);
  remember(h, summarise(whales('2026-11-27T10:00:00Z', { stay: 40, cutter: 30, leaver: 20, team: 10 }), lw));
  const { doc, earning } = build(d, whales('2026-12-09T05:20:00Z', { stay: 60, cutter: 15, comer: 25 }), h, '2026-12-09T06:00:00Z'); const E = earning.accounts, payThen = lw.A, payNow = lunaWeekOf(d['2026-12-09']).A;
  assert.equal(earning.since, first); assert.equal(E.stay.c, 'added'); assert.equal(E.cutter.c, 'cut'); assert.equal(E.leaver.c, 'left'); assert.equal(E.comer.c, 'new'); assert.equal(E.team.c, 'left');
  assert.ok(Math.abs(E.stay.luna_wk[0] - payThen * 0.4) < 0.01 && Math.abs(E.stay.luna_wk[1] - payNow * 0.6) < 0.01); assert.deepEqual(E.leaver.usd, [200, 0]); assert.equal(E.leaver.luna_wk[1], 0);
  const g = doc.holders.earning; assert.equal(g.since, first); assert.equal(g.added.accounts, 1); assert.equal(g.left.accounts, 2); assert.equal(g.new.accounts, 1);
  assert.ok(Math.abs(g.added.luna_wk_now + g.cut.luna_wk_now + g.new.luna_wk_now + g.about_the_same.luna_wk_now - payNow) <= 2, 'now adds up'); assert.ok(Math.abs(g.added.luna_wk_then + g.cut.luna_wk_then + g.left.luna_wk_then - payThen) <= 2, 'then adds up');
  assert.ok(!JSON.stringify(doc).includes('"stay"'), 'then-now.json itself still holds no account'); });
ok('an old memory without weekly LUNA still builds — it just has no earning part', () => { const d = mk(), h = { days: {}, anchors: { '2026-11-27': { w1: 600, w2: 250 } } }; h.days['2026-11-27'] = { at: '2026-11-27T10:00:00Z', staked_usd: 850, accounts_n: 2, top: [70, 100, 100], pools: { A: [2, 60, 85, 1000] }, groups: { 'no label': 850 } };
  const { doc, earning } = build(d, whales('2026-12-09T05:20:00Z', { w1: 80 }), h, '2026-12-09T06:00:00Z'); assert.equal(earning, null); assert.equal(doc.holders.earning, null); assert.deepEqual(doc.holders.moved, { left: 1, cut: 0, same: 0, added: 1, new: 0 }); });
console.log(`mock-then-now: ${n}/8 ok`);
