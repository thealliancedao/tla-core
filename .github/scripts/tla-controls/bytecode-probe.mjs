#!/usr/bin/env node
// bytecode-probe.mjs 1.0.0 (2026-11-29) — ONE-TIME, READ-ONLY. What the published programs of the Alliance's staking contracts
// contain, as the chain itself serves them. For the code ids the four staking contracts have run (3585, 4033, 4037, 4038) it
// downloads the program from a PUBLIC node, fingerprints it, and counts a fixed list of readable names and two numbers in it.
// It also asks the address book for two named lists and each staking contract for its own version record.
// It does not run the programs and draws no conclusion: counts and answers only. A few paced GETs; never the archive node.
import fs from 'fs'; import crypto from 'crypto'; import zlib from 'zlib';
const LCDS = (process.env.LCDS || 'https://terra-lcd.publicnode.com,https://phoenix-lcd.terra.dev').split(','), OUT = process.env.OUT || 'staking-bytecode-probe.json';
const GC = 'terra1hwxg6s732eparz3ys7sa4t5f64ngpd2w8syrca6z7ckv3fs9uqnsvrpcqa';
const STAKING = { stable: 'terra1v399cx9drllm70wxfsgvfe694tdsd9x96p9ha36w7muffe4znlusqswspq', project: 'terra1awq6t7jfakg9wfjn40fk3wzwmd57mvrqtt3a39z9rmet7wdjj3ysgw3lpa', bluechip: 'terra14mmvqn0kthw6sre75vku263lafn5655mkjdejqjedjga4cw0qx2qlf4arv', single: 'terra1qdz5qgafx88kp5mf6m2tah8742g4u5g2cek0m3jrgssexexk7g4qw6e23k' };
const CODES = (process.env.CODES || '3585,4033,4037,4038').split(',').map(Number);
const NAMES = ['ASSET_STAKING_BLACKLIST', 'ASSET_STAKING_FIX', 'update_incentive_blacklist', 'incentive_blacklist', 'BURN_RECIPIENT', 'burned', 'Unauthorized', 'Cannot Sub', 'ownership', 'address_list', 've3-asset-staking', '1.8.2', '1.9.9', '1.9.10', '8734', '19472'];
let requests = 0; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(path, big) { let last; for (let a = 0; a < 3; a++) for (const base of LCDS) { await sleep(400 + a * 900); requests++; try { const r = await fetch(base + path, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(big ? 90000 : 25000) }); const t = await r.text(); if (!r.ok) { last = `${r.status} ${t.slice(0, 300)}`; if ([400, 404, 500].includes(r.status)) return { __err: last }; continue; } return JSON.parse(t); } catch (e) { last = String(e.message || e).slice(0, 200); } } return { __err: last || 'no answer' }; }
const smart = async (addr, msg) => { const r = await get(`/cosmwasm/wasm/v1/contract/${addr}/smart/${Buffer.from(JSON.stringify(msg)).toString('base64')}`); return r.__err ? r : r.data; };
const raw = async (addr, key) => { const r = await get(`/cosmwasm/wasm/v1/contract/${addr}/raw/${Buffer.from(key).toString('base64')}`); if (r.__err) return r; if (!r.data) return null; try { return JSON.parse(Buffer.from(r.data, 'base64').toString('utf8')); } catch { return '(not JSON)'; } };
const count = (buf, needle) => { let n = 0, i = 0; while ((i = buf.indexOf(needle, i)) !== -1) { n++; i += 1; } return n; };
const positions = (buf, needle, cap = 40) => { const out = []; let i = 0; while ((i = buf.indexOf(needle, i)) !== -1 && out.length < cap) { out.push(i); i += 1; } return out; };
// the two numbers as a program would hold them: as i64/i32 constants (signed LEB128) and as little-endian 64-bit data
const N = { 8734: { i64: Buffer.from([0x42, 0x9e, 0xc4, 0x00]), i32: Buffer.from([0x41, 0x9e, 0xc4, 0x00]), le: Buffer.from('1e22000000000000', 'hex') }, 19472: { i64: Buffer.from([0x42, 0x90, 0x98, 0x01]), i32: Buffer.from([0x41, 0x90, 0x98, 0x01]), le: Buffer.from('104c000000000000', 'hex') } };
const main = async () => { const out = { probe: 'tla-staking-bytecode', version: '1.0.0', started_at: new Date().toISOString(), note: 'Counts of fixed names and numbers in the programs the chain serves, and the contracts\' own answers. Nothing is executed. No verdict.', names_counted: NAMES, codes: {} };
  const blk = await get('/cosmos/base/tendermint/v1beta1/blocks/latest'); out.height = blk.__err ? null : Number(blk.block.header.height); out.block_time = blk.__err ? null : blk.block.header.time;
  for (const id of CODES) { const r = await get(`/cosmwasm/wasm/v1/code/${id}`, true); if (r.__err) { out.codes[id] = { error: r.__err }; continue; } let buf = Buffer.from(r.data || '', 'base64'); const gz = buf[0] === 0x1f && buf[1] === 0x8b; if (gz) buf = zlib.gunzipSync(buf);
    const c = { code_info: r.code_info && { creator: r.code_info.creator, data_hash: r.code_info.data_hash }, bytes: buf.length, was_gzipped: gz, wasm_magic: buf.slice(0, 4).toString('hex') === '0061736d', sha256: crypto.createHash('sha256').update(buf).digest('hex').toUpperCase(), names: {}, numbers: {} };
    c.sha256_matches_chain = !!(c.code_info && c.code_info.data_hash && c.code_info.data_hash.toUpperCase() === c.sha256);
    for (const n of NAMES) c.names[n] = count(buf, Buffer.from(n, 'utf8'));
    for (const [num, f] of Object.entries(N)) c.numbers[num] = { as_i64_const: positions(buf, f.i64), as_i32_const: positions(buf, f.i32), as_le_data: positions(buf, f.le) };
    const a = [...c.numbers[8734].as_i64_const, ...c.numbers[8734].as_i32_const], b = [...c.numbers[19472].as_i64_const, ...c.numbers[19472].as_i32_const]; let best = null; for (const x of a) for (const y of b) { const d = Math.abs(x - y); if (best == null || d < best) best = d; } c.numbers.closest_pair_distance_bytes = best;
    // the text around each list name, so the reader sees what it sits next to (printable characters only)
    c.context = {}; for (const n of ['ASSET_STAKING_BLACKLIST', 'ASSET_STAKING_FIX', 'burned']) { const p = buf.indexOf(Buffer.from(n)); if (p !== -1) c.context[n] = buf.slice(Math.max(0, p - 60), p + n.length + 60).toString('latin1').replace(/[^\x20-\x7e]/g, '·'); }
    out.codes[id] = c; }
  out.address_book = { contract: GC, ownership: await smart(GC, { ownership: {} }), list_ASSET_STAKING_FIX: await smart(GC, { address_list: 'ASSET_STAKING_FIX' }), list_ASSET_STAKING_BLACKLIST: await smart(GC, { address_list: 'ASSET_STAKING_BLACKLIST' }), BURN_RECIPIENT: await smart(GC, { address: 'BURN_RECIPIENT' }) };
  out.staking = {}; for (const [k, a] of Object.entries(STAKING)) { const i = await get(`/cosmwasm/wasm/v1/contract/${a}`); out.staking[k] = { contract: a, code_id: i.__err ? null : i.contract_info.code_id, admin: i.__err ? null : i.contract_info.admin, version: await raw(a, 'contract_info') }; }
  out.finished_at = new Date().toISOString(); out.requests = requests; fs.writeFileSync(OUT, JSON.stringify(out, null, 1) + '\n');
  for (const [id, c] of Object.entries(out.codes)) console.log(id, c.error ? c.error.slice(0, 120) : JSON.stringify({ bytes: c.bytes, sha_ok: c.sha256_matches_chain, names: c.names, pair: c.numbers.closest_pair_distance_bytes })); console.log(JSON.stringify(out.address_book).slice(0, 600)); };
main().catch((e) => { console.error(e); process.exit(1); });
