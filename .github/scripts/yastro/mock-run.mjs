#!/usr/bin/env node
// yastro — the script's own check, no network: a made-up contract answers the questions, and the output must add up.
import fs from 'fs'; import os from 'os'; import path from 'path'; import assert from 'assert';
import { run, fieldFromRefusal, askOrder, pctOf, isContract, YASTRO } from './read.mjs';
assert.equal(fieldFromRefusal('Error parsing into type x::QueryMsg: missing field `address`: query wasm contract failed'), 'address');
assert.equal(fieldFromRefusal('something else'), null);
assert.equal(pctOf(25n, 100n), 25); assert.equal(pctOf(1n, 0n), null);
const acct = (i) => 'terra1' + String(i).padStart(38, '0').replace(/[1bio]/g, 'q'), con = 'terra1' + 'c'.repeat(58);
assert.ok(isContract(con) && !isContract(acct(2)));
assert.deepEqual(askOrder(['a', 'b', 'c', 'd'], { a: { bal: '5', day: '2026-01-02' }, b: { bal: '9', day: '2026-01-01' }, d: { bal: '1', day: '2025-12-01' } }, 1), ['b', 'c', 'd', 'a']);   // largest known, then new, then oldest asked
const all = [...Array.from({ length: 64 }, (_, i) => acct(i + 2)), con].sort();
const bal = (a) => (a === con ? 500_000n : BigInt(all.indexOf(a) + 1) * 1000n);
const supply = all.reduce((t, a) => t + bal(a), 0n);
const answer = (q) => {
  if (q.config) return { astro_denom: 'ibc/AAAA', unbonding_period: 604800 };
  if (q.token_info) return { name: 'Staked ASTRO', symbol: 'yASTRO', decimals: 6, total_supply: String(supply) };
  if (q.staking_state) return { total_staked: String(supply), total_unbonding: '7' };
  if (q.reward_state) return [{ denom: 'ibc/BBBB', rate: '1.5', epoch_end: 1796601600, total_deposited: '10' }];
  if (q.all_accounts) { const from = q.all_accounts.start_after ? all.indexOf(q.all_accounts.start_after) + 1 : 0; return { accounts: all.slice(from, from + 30) }; }
  if (q.balance) return { balance: String(bal(q.balance.address)) };
  if (q.pending_rewards) { if (!q.pending_rewards.user) throw new Error('Error parsing into type QueryMsg: missing field `user`'); return [{ denom: 'ibc/BBBB', amount: '3' }]; }
  if (q.unbondings) { if (!q.unbondings.address) throw new Error('missing field `address`'); return []; }
  throw new Error('unknown variant');
};
const fetchMock = async (url) => {
  const u = new URL(url), json = (o, status = 200) => ({ ok: status === 200, status, text: async () => JSON.stringify(o) });
  if (u.pathname.includes('/denom_traces/')) return json({ denom_trace: { path: 'transfer/channel-1', base_denom: 'untrn-made-up' } });
  const m = /\/contract\/([a-z0-9]+)(?:\/smart\/(.+))?$/.exec(u.pathname);
  if (m && !m[2]) return json({ contract_info: { code_id: '1', label: m[1] === YASTRO ? 'Astroport yASTRO' : 'a labelled contract', admin: null } });
  try { return json({ data: answer(JSON.parse(Buffer.from(decodeURIComponent(m[2]), 'base64').toString())) }); } catch (e) { return json({ code: 2, message: String(e.message) }, 500); }
};
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'yastro-'));
const c = await run({ core: dir, fetch: fetchMock, _unpaced: true, env: {}, log: () => {}, today: '2026-12-03', max: 6000, topDetail: 3 });
assert.equal(c.holders.n, 65); assert.equal(c.holders.listed, true); assert.equal(c.holders.not_asked_yet, 0); assert.equal(c.holders.known_pct_of_supply, 100);
assert.equal(c.top[0].a, con); assert.equal(c.top[0].kind, 'contract'); assert.equal(c.top[0].label, 'a labelled contract');
assert.deepEqual(c.questions, { pending_rewards: 'user', unbondings: 'address' });
assert.deepEqual(c.top[0].pending_rewards, [{ denom: 'ibc/BBBB', amount: '3' }]); assert.equal(c.top[5].pending_rewards, undefined);
assert.equal(c.denoms['ibc/AAAA'].base_denom, 'untrn-made-up');
const h = JSON.parse(fs.readFileSync(path.join(dir, 'yastro/history.json'), 'utf8')); assert.equal(h.rows.length, 1); assert.equal(h.rows[0][0], '2026-12-03'); assert.equal(h.rows[0][4], 65);
// a second, tighter run the next day: it can't ask everyone — the rest keep yesterday's answer, marked with its day; nothing is dropped
const c2 = await run({ core: dir, fetch: fetchMock, _unpaced: true, env: {}, log: () => {}, today: '2026-12-04', max: 90, topDetail: 2 });
assert.equal(c2.counts.limit_reached, true); assert.ok(c2.holders.carried > 0); assert.equal(c2.holders.with_balance, 65); assert.equal(c2.holders.known_pct_of_supply, 100);
assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'yastro/history.json'), 'utf8')).rows.length, 2);
await assert.rejects(() => run({ core: dir, fetch: fetchMock, _unpaced: true, env: { ARCHIVE_LCD: 'x' }, log: () => {} }), /archive setting/);
console.log('yastro mock-run: ok');
