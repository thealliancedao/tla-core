#!/usr/bin/env node
// mock-take-history.mjs — take-history.mjs's own check. No network. Exits 1 on any miss.
import assert from 'node:assert/strict'; import { parseTake, eventsOf, buildDaily, STAKING } from './take-history.mjs';
let n = 0; const ok = (name, f) => { try { f(); n++; } catch (e) { console.error('✗', name, '\n ', e.message); process.exit(1); } };
const ST = Object.keys(STAKING)[0], PJ = Object.keys(STAKING)[1], DAO = 'terra1dao' + 'x'.repeat(50), LPC = 'terra1lpc' + 'y'.repeat(50), DEN = 'factory/terra1pair/uLP';
const ev = (type, o) => ({ type, attributes: Object.entries(o).flatMap(([k, v]) => (Array.isArray(v) ? v.map((x) => ({ key: k, value: x })) : [{ key: k, value: v }])) });
const plain = [ev('wasm', { _contract_address: ST, action: 'asset/distribute_take_rate', take: [`cw20:${LPC}:117792`, `native:${DEN}:2979591`] }), ev('wasm', { _contract_address: ST, action: 'asset/distribute_take_callback', take: `cw20:${LPC}:117792` }),
  ev('wasm', { _contract_address: LPC, action: 'transfer', from: ST, to: DAO, amount: '117792' }), ev('transfer', { recipient: DAO, sender: ST, amount: `2979591${DEN}` }), ev('transfer', { recipient: 'terra1someoneelse', sender: 'terra1other', amount: '5uluna' }),
  ev('wasm', { _contract_address: PJ, action: 'asset/distribute_take_rate', take: `cw20:${LPC}:5` }), ev('wasm', { _contract_address: 'terra1notstaking', action: 'asset/distribute_take_rate', take: `cw20:${LPC}:999` })];
const b = (s) => Buffer.from(s).toString('base64');
ok('takes are read per bucket from the distribution event only — not its callbacks, not another contract', () => { const p = parseTake({ events: plain }); assert.deepEqual(p.takes, [['stable', `cw20:${LPC}`, '117792'], ['stable', `native:${DEN}`, '2979591'], ['project', `cw20:${LPC}`, '5']]); });
ok('the recipient is where a staking contract sent a take asset — cw20 and native — and nobody else', () => assert.deepEqual(parseTake({ events: plain }).to, [DAO]));
ok('the same tx as the node\'s logs gives the same answer', () => assert.deepEqual(parseTake({ logs: [{ events: plain }], events: [] }), parseTake({ events: plain })));
ok('base64 events (older node output) are decoded', () => { const enc = plain.map((e) => ({ type: e.type, attributes: e.attributes.map((x) => ({ key: b(x.key), value: b(x.value) })) })); assert.deepEqual(parseTake({ events: enc }), parseTake({ events: plain })); assert.equal(eventsOf({ events: enc })[0].a[1][1], 'asset/distribute_take_rate'); });
ok('a tx with no take is null; a take it cannot read is an error, never a guess', () => { assert.equal(parseTake({ events: [ev('wasm', { _contract_address: ST, action: 'asset/claim_rewards' })] }), null); assert.throws(() => parseTake({ events: [ev('wasm', { _contract_address: ST, action: 'asset/distribute_take_rate', take: 'weird' })] })); });
ok('daily: sums per day, bucket and asset; lifetime; recipients; reconciliation against the contract counters', () => { const store = { txs: { A: { t: '2025-01-01T00:00:00Z', takes: [['stable', 'cw20:x', '10'], ['stable', 'cw20:x', '5'], ['project', 'native:y', '7']], to: [DAO] }, B: { t: '2025-01-01T12:00:00Z', takes: [['stable', 'cw20:x', '1']], to: [DAO] }, C: { t: '2025-01-02T00:00:00Z', takes: [['stable', 'cw20:x', '100']], to: ['terra1new'] } } };
  const d = buildDaily(store, { at: 'T', harvested: { 'stable|cw20:x': '116', 'project|native:y': '70', 'single|cw20:z': '0' } });
  assert.deepEqual(d.assets, ['cw20:x', 'native:y']); assert.deepEqual(d.days['2025-01-01'], { n: 2, take: { 'stable|0': '16', 'project|1': '7' }, to: [0] }); assert.deepEqual(d.days['2025-01-02'].to, [1]); assert.equal(d.lifetime['stable|cw20:x'], '116');
  assert.deepEqual([d.reconciliation.rows, d.reconciliation.equal, d.reconciliation.off.length], [2, 1, 1]); assert.equal(d.reconciliation.off[0].asset, 'project|native:y'); assert.equal(d.first_day, '2025-01-01'); });
console.log(`mock-take-history: ${n}/6 ok`);
