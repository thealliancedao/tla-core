# TLA Take Rate Changelog

## tla-take-rate.html 1.0.0 · take-derive 1.1.0 · take-now 1.0.0 — 2026-12-13 — the Take Rate tab
- **The owner:** "Do we have much data on the take rate and how much was earned from the LPs for the chain? Maybe this should be
  a page in TLA stats, another tab, maybe Take Rate … paint a picture of what it has looked like over time and what current
  balances are." A ninth tab in the TLA bar, after Whales.
- **What the take rate is:** every LP on the TLA reward lists is charged a share of the staked LP tokens each year — 10% on every
  listed LP today. The staking contracts count it per LP (`taken`, then `harvested` once sent) and a keeper sends it about every
  four hours to the account the TLA address book names as `TAKE_RECIPIENT`.
- **The page** (reads one file, `tla-take-rate/current.json`): sent since the start, the pace a year, accrued and not yet sent,
  what the recipient holds; every month as bars by bucket; the running total; where it goes (the recipient as the chain names
  it, how many distributions were read and whether any went elsewhere); the recipient's coins; every pool with what it sent,
  what is held from it now and what became of it (kept · added to · part moved · moved out); the tokens inside what was sent;
  what the dollars leave out; how it is counted.
- **Where the amounts come from:** the staking contracts' own running counters, read at the start of every weekly round from
  2 Sep 2024 (round 97) with the archive node — 119 rounds × 4 buckets, 476 reads, none failed. **Not** from adding up
  transactions: the stored weekly record keeps under half of the distributions (2,299 read = 45.8% of the counters). Those
  2,299 are kept as the evidence of the recipient — the same account in every one.
- **Which dollars:** each round's LP tokens are valued with the pool's reserves and the prices of that week
  (`dex-data/state-history`, `price-history`). A pool side with no price that week is counted as equal to the priced side and
  shown apart ("implied"). xASTRO and tokens with no price history are not valued — the total is a floor.
- **First read:** about $484K priced + $117K implied ≈ **$601K sent since 2 Sep 2024**; about $85K in 2024 (Sep–Dec), $339K in
  2025, $177K in 2026; the highest month Dec 2024 (≈ $47K); lately about $12.6K a month; pace $46K a year on $464K staked;
  $4.2K accrued and not yet sent. Everything sent is worth about $331K at today's prices. The recipient holds about $248K of LP
  and $48K of coins, none of it staked back into TLA. By pool: kept 36 ($84K), added to 4 ($12K sent, $164K held), moved out 22
  ($235K sent at today's prices, $7 held).
- **"Moved out" is read from balances**, not from the transactions that moved it: it says the LP is no longer held in that pool,
  not what was done with it. Tracing those transactions is not done yet.
- **Kept current daily, no archive:** `take-now.mjs` reads the counters, the lists and the recipient's balances from a public
  node after the daily whales read (about 66 requests) and refuses to run if an archive address is set; `take-derive.mjs`
  rebuilds `current.json`. New rounds are folded into `counters.json` only within the first 36 hours of a round.
- **Archive runs (by hand, paced, capped, with stop rules):** `take-rate-history.yml` — 1,836 requests, 0 failed;
  `take-rate-counters.yml` — 476 requests, 0 failed. Neither is scheduled.
- **Checks:** `mock-take-history.mjs` 6/6 · `mock-take-derive.mjs` 8/8 · page gate `gate-tla-take-rate.mjs` 24/24 on the real
  file · tab-bar gate 42/42 (nine tabs) · Whales page gate 120/120 after the header change. Seen locally at desktop and phone
  width; the live page was not opened from the build session.
- **Site header 1.16.0:** the ninth TLA tab, Take Rate.
