// mock-take-trace.mjs — the trace parser on made-up transactions (no network).
import { parseTrace, chunks } from './take-trace.mjs';
let pass = 0, fail = 0; const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x !== undefined ? ' → ' + JSON.stringify(x).slice(0, 300) : '')); } };
const R = 'terra1' + 'r'.repeat(58), LP = 'terra1' + 'l'.repeat(58), PAIR = 'terra1' + 'p'.repeat(58), PROP = 'terra1' + 'q'.repeat(58), W = 'terra1' + 'w'.repeat(38);
const A = (o) => Object.entries(o).map(([key, value]) => ({ key, value }));
// a node's logs: every wasm event of the message joined into ONE event
const joined = { timestamp: '2025-03-01T00:00:00Z', height: '100', code: 0, tx: { body: { memo: 'never kept', messages: [{ '@type': '/cosmwasm.wasm.v1.MsgExecuteContract', sender: W, contract: PROP, msg: { execute: { proposal_id: 7 } } }] } },
  logs: [{ events: [
    { type: 'wasm', attributes: [...A({ _contract_address: PROP, action: 'execute', proposal_id: '7' }), ...A({ _contract_address: R, action: 'execute_proposal_hook' }), ...A({ _contract_address: LP, action: 'send', from: R, to: PAIR, amount: '500' }), ...A({ _contract_address: PAIR, action: 'withdraw_liquidity' }), ...A({ _contract_address: LP, action: 'burn', from: PAIR, amount: '500' })] },
    { type: 'transfer', attributes: [...A({ recipient: R, sender: PAIR, amount: '900uluna,40ibc/ABC' }), ...A({ recipient: W, sender: R, amount: '100uluna' })] }] }] };
const p = parseTrace(joined, R);
ok('joined events are split: the LP leaving the recipient is one row, to the pair', p.out.some((x) => x[0] === 'cw20:' + LP && x[1] === '500' && x[2] === PAIR), p.out);
ok('coins coming back are read coin by coin; a coin sent on is an out row', p.in.length === 2 && p.in[0][0] === 'native:uluna' && p.in[1][0] === 'native:ibc/ABC' && p.out.some((x) => x[0] === 'native:uluna' && x[2] === W), p);
ok('a burn by somebody else is not the recipient\'s', !p.out.some((x) => x[2] === 'burned'));
ok('the proposal number, the contracts called and the message — and neither the memo nor who pressed execute', p.proposals[0] === '7' && p.calls.some((c) => c[0] === PAIR && c[1] === 'withdraw_liquidity') && p.msgs[0][0] === PROP && p.msgs[0][1] === 'execute' && !JSON.stringify(p).includes('never kept') && !JSON.stringify(p.msgs).includes(W));
ok('chunks: a new chunk at every start key', chunks([['a', 1], ['b', 2], ['a', 3]], 'a').length === 2);
{ const q = JSON.parse(JSON.stringify(joined)); q.logs[0].events[1].attributes = [...A({ sender: PAIR, recipient: R, amount: '900uluna' }), ...A({ sender: R, recipient: W, amount: '100uluna' })]; const z = parseTrace(q, R);
  ok('bank transfers are read whatever order the node gives sender and recipient in', z.in.length === 1 && z.in[0][2] === PAIR && z.out.some((x) => x[0] === 'native:uluna' && x[1] === '100' && x[2] === W), z); }
const failed = parseTrace({ timestamp: 't', height: '1', code: 5, events: [] }, R); ok('a failed transaction is marked', failed.ok === false && failed.out.length === 0);
console.log(`\n=== mock take-trace: ${pass} passed · ${fail} failed ===`); process.exit(fail ? 1 : 0);
