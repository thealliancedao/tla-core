#!/usr/bin/env node
// take-roles.mjs 1.0.0 (2026-12-13) — public node, READ-ONLY, BY HAND. Who decides over the take, how they have voted, and what
// the accounts with a role hold in the Alliance themselves. The owner (13 Dec 2026): "we want people to understand what is
// actually going on, who is benefiting and who is best positioned to benefit".
// Reads from the chain, for the take recipient's DAO and the DAO it administers (DAOS): the voting group (members, weights), the
// rule to pass, every proposal (title, status) and every vote cast on it. About 400 GETs, 350 ms apart. Never the archive node.
// Then, with NO network, it looks the same accounts up in files this repo already publishes: tla-whales/earning.json (LP staked,
// LUNA a week), member-data/participants/current.json (vote-lock voting power) and the take trace (what the DAO sent them).
// AN ACCOUNT IS A TAG (account-<6 hex>), never an address and never a name: the chain does not say who a member is, and neither
// does this file. Counts only — no verdict.
// Writes tla-take-rate/roles.json.
import crypto from 'node:crypto'; import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib'; import { fileURLToPath } from 'node:url';
if (Object.keys(process.env).some((k) => /^ARCHIVE_/.test(k) && process.env[k])) { console.error('this job never uses the archive node'); process.exit(1); }
const core = process.env.CORE || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const LCDS = String(process.env.PUBLIC_LCDS || 'https://terra-lcd.publicnode.com,https://phoenix-lcd.terra.dev').split(',').map((s) => s.trim().replace(/\/+$/, ''));
const MAX = Math.min(900, Math.max(20, Number(process.env.MAX_REQUESTS || 700)));
export const tag = (w) => (/^terra1[0-9a-z]{38}$/.test(String(w)) ? 'account-' + crypto.createHash('sha256').update(w).digest('hex').slice(0, 6) : w);
const clip = (s, n) => (typeof s === 'string' ? s.replace(/\s+/g, ' ').trim().slice(0, n) : null), r2 = (x) => Math.round(x * 100) / 100;
/** votes: { proposalId: { tag: 'yes'|'no'|'abstain' } } → per member counts, and for every pair how often they voted the same when both voted */
export function tally(proposals, members) { const per = Object.fromEntries(members.map((m) => [m, { yes: 0, no: 0, abstain: 0, did_not_vote: 0 }])), pairs = {}, split = [];
  for (const p of proposals) { const v = p.votes; if (!v) continue; for (const m of members) { if (v[m]) per[m][v[m]]++; else per[m].did_not_vote++; }
    for (let i = 0; i < members.length; i++) for (let j = i + 1; j < members.length; j++) { const a = members[i], b = members[j]; if (!v[a] || !v[b]) continue; const k = a + '|' + b, e = (pairs[k] ??= { a, b, both_voted: 0, same: 0 }); e.both_voted++; if (v[a] === v[b]) e.same++; }
    if (new Set(Object.values(v)).size > 1) split.push({ id: p.id, title: p.title, status: p.status, votes: v }); }
  return { per_member: per, pairs: Object.values(pairs).map((e) => Object.assign(e, { same_pct: e.both_voted ? r2(e.same / e.both_voted * 100) : null })), split_votes: split }; }

if (process.env.ROLES_SELFTEST !== '1') {
let requests = 0, stopped = null; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(p) { if (requests >= MAX) { stopped = `request limit (${MAX})`; return { __err: 'limit' }; } for (const base of LCDS) { await sleep(350); requests++; try { const r = await fetch(base + p, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(20000) }); const j = await r.json().catch(() => null); if (r.ok && j) return j; if (r.status === 400 || r.status === 404 || r.status === 500) return { __err: 'HTTP ' + r.status }; } catch { } } return { __err: 'no answer' }; }
const smart = async (a, m) => { const r = await get(`/cosmwasm/wasm/v1/contract/${a}/smart/${Buffer.from(JSON.stringify(m)).toString('base64')}`); return r.__err ? r : r.data; };
const rd = (rel) => JSON.parse(fs.readFileSync(path.join(core, rel), 'utf8'));
const cur = rd('tla-take-rate/current.json'), R = cur.now.recipient.address; const DAOS = [R, ...String(process.env.DAOS || '').split(',').map((s) => s.trim()).filter((s) => /^terra1[0-9a-z]{58}$/.test(s) && s !== R)].slice(0, 3);
const out = { schemaVersion: 1, version: 'take-roles-1.0.0', at: new Date().toISOString(), daos: [], accounts: [] }; const addrOf = {}, roles = {};
for (const a of DAOS) { const ds = await smart(a, { dump_state: {} }); if (!ds || ds.__err || !ds.config) { out.daos.push({ address: a, error: 'not a DAO this script can read' }); continue; }
  const D = { address: a, name: clip(ds.config.name, 120), is_the_take_recipient: a === R, admin_is: ds.admin === a ? 'itself' : ds.admin === R ? 'the take recipient' : ds.admin ? 'another address' : null, members: [], rule: null, proposals: [] }; out.daos.push(D);
  const g = ds.voting_module && await smart(ds.voting_module, { group_contract: {} }), grp = typeof g === 'string' ? g : g && g.group_contract;
  if (typeof grp === 'string') { const lm = await smart(grp, { list_members: { limit: 30 } }); for (const m of (lm && lm.members) || []) { const t = tag(m.addr); addrOf[t] = m.addr; D.members.push({ member: t, weight: m.weight, is_contract: /^terra1[0-9a-z]{58}$/.test(m.addr) }); (roles[t] ??= []).push(`votes in ${D.name}`); } const tw = await smart(grp, { total_weight: {} }); D.total_weight = tw && !tw.__err ? tw.weight : null; }
  else D.voting = 'not a member group — not read';
  const pm = (ds.proposal_modules || [])[0]; if (!pm) continue; const cfg = await smart(pm.address, { config: {} }); if (cfg && !cfg.__err) { const th = cfg.threshold || {}, pct = th.absolute_percentage && th.absolute_percentage.percentage && th.absolute_percentage.percentage.percent; D.rule = { pass_pct_of_all_weight: pct != null ? r2(Number(pct) * 100) : null, raw: pct == null ? th : undefined, voting_period_seconds: cfg.max_voting_period && cfg.max_voting_period.time, revoting: !!cfg.allow_revoting, only_members_execute: !!cfg.only_members_execute };
    if (pct != null && D.total_weight) { const ws = D.members.map((m) => m.weight).sort((x, y) => y - x); let s = 0, n = 0; for (const w of ws) { s += w; n++; if (s / D.total_weight >= Number(pct)) break; } D.rule.fewest_members_who_can_pass = n; } }
  let after; for (let p = 0; p < 20; p++) { const r = await smart(pm.address, { list_proposals: Object.assign({ limit: 30 }, after ? { start_after: after } : {}) }); const list = r && !r.__err ? r.proposals || [] : []; if (!list.length) break; for (const x of list) D.proposals.push({ id: x.id, title: clip(x.proposal && x.proposal.title, 160), status: x.proposal && typeof x.proposal.status === 'string' ? x.proposal.status : null, proposer: x.proposal ? tag(x.proposal.proposer) : null }); after = list[list.length - 1].id; if (list.length < 30) break; }
  for (const P of D.proposals) { if (stopped) break; const r = await smart(pm.address, { list_votes: { proposal_id: P.id, limit: 30 } }); if (!r || r.__err) { P.votes = null; continue; } P.votes = {}; for (const v of r.votes || []) { const t = tag(v.voter); addrOf[t] ??= v.voter; P.votes[t] = typeof v.vote === 'string' ? v.vote : (v.vote && Object.keys(v.vote)[0]) || 'other'; } }
  const now = D.members.map((m) => m.member), ever = [...new Set(D.proposals.flatMap((p) => Object.keys(p.votes || {})))]; D.former_voters = ever.filter((t) => !now.includes(t)); for (const t of D.former_voters) (roles[t] ??= []).push(`voted in ${D.name} before, not a member now`);
  D.voting_record = tally(D.proposals, [...now, ...D.former_voters]); D.proposals_read = D.proposals.length; D.votes_not_read = D.proposals.filter((p) => p.votes === null).length; }
// the account the proposals call the "Operations Wallet": a tag on the trace, matched below by tag
const OPS = (cur.trace && cur.trace.followed && cur.trace.followed.account) || null; if (OPS) (roles[OPS] ??= []).push('the "Operations Wallet" named in proposal titles');
// ── no network from here: the same accounts in files this repo already publishes ──
let earning = {}, parts = [], totalVp = 0; try { earning = rd('tla-whales/earning.json'); } catch { } try { parts = rd('member-data/participants/current.json').members || []; } catch { }
const earnBy = {}; for (const [a, v] of Object.entries(earning.accounts || {})) earnBy[tag(a)] = v; const allWk = earning.all_luna_wk || {};
const vpBy = {}; for (const m of parts) { const a = m.address || m.wallet, vp = m.voting && Number(m.voting.total_voting_power_human); if (vp > 0) { totalVp += vp; if (a) vpBy[tag(a)] = vp; } }
const rank = Object.entries(earnBy).sort((x, y) => (y[1].luna_wk[1] || 0) - (x[1].luna_wk[1] || 0)).map(([t]) => t), vpRank = Object.entries(vpBy).sort((x, y) => y[1] - x[1]).map(([t]) => t);
const got = {}; for (const x of (cur.trace && cur.trace.txs) || []) for (const r of x.sent || []) if (/^account-/.test(String(r.to))) (got[r.to] ??= []).push({ day: x.day, proposal: x.proposal, title: x.title, what: r.name, usd_today: r.usd_today });
for (const [t, rs] of Object.entries(roles)) { const e = earnBy[t], vp = vpBy[t] || 0;
  out.accounts.push({ account: t, roles: rs, lp_staked_in_tla_usd: e ? { then: e.usd[0], now: e.usd[1] } : { then: 0, now: 0 }, rewards_luna_a_week: e ? { then: r2(e.luna_wk[0]), now: r2(e.luna_wk[1]), pct_of_all_now: allWk.now ? r2(e.luna_wk[1] / allWk.now * 100) : null, rank_now: e.luna_wk[1] > 0 ? rank.indexOf(t) + 1 : null } : { then: 0, now: 0, pct_of_all_now: 0, rank_now: null },
    vote_lock_power: { power: r2(vp), pct_of_all: totalVp ? r2(vp / totalVp * 100) : null, rank: vp > 0 ? vpRank.indexOf(t) + 1 : null }, sent_by_the_take_recipient: got[t] || [] }); }
out.context = { lp_since: earning.since || null, lp_as_of: earning.as_of || null, accounts_earning_now: rank.filter((t) => earnBy[t].luna_wk[1] > 0).length, accounts_with_vote_locks: vpRank.length, all_vote_lock_power: r2(totalVp) };
out.requests = requests; out.stopped = stopped;
out.note = 'A role account is shown as a tag; the chain does not say who it belongs to, and a person can hold other accounts this file cannot see — so "holds little here" is about this account only. LP staked and LUNA a week are the estimates the Whales page uses; vote-lock power is from the daily participants read. Votes are each member\'s last recorded vote on each proposal.';
if (JSON.stringify(out).match(/terra1[0-9a-z]{38}(?![0-9a-z])/)) { console.error('an account address is inside the result — nothing written'); process.exit(1); }
fs.writeFileSync(path.join(core, 'tla-take-rate/roles.json'), JSON.stringify(out));
console.log(JSON.stringify({ requests, stopped, daos: out.daos.map((d) => ({ name: d.name, members: d.members.length, rule: d.rule, proposals: d.proposals_read, votes_not_read: d.votes_not_read, former: (d.former_voters || []).length, pairs: d.voting_record && d.voting_record.pairs.map((p) => [p.a.slice(8), p.b.slice(8), p.both_voted, p.same_pct]), split: d.voting_record && d.voting_record.split_votes.length })), accounts: out.accounts.map((a) => [a.account, a.roles.length, a.lp_staked_in_tla_usd.now, a.rewards_luna_a_week.now, a.vote_lock_power]) }));
}
