# ASTRO Staking Whales Changelog

## astro-staking.html 1.0.1 — 2026-12-03 — the ASTRO price: the price file's final price, not one feed
- **Wrong in 1.0.0, for a few hours:** the page read the Astroport feed's ASTRO price directly. The price file itself flags that
  feed as stale for ASTRO (about twice its final price), so the staked value showed about 2× too high and the yearly rate about
  half of what it works out to.
- **Now:** the price file's `final_price_usd` — the same price the rest of the site uses — and the tile names its source.
  Gate 18/18, with a check that a disagreeing feed changes nothing.

## astro-staking.html 1.0.0 · tools.html 1.12 — 2026-12-03 — a new tool: who stakes ASTRO on Terra
- **The owner:** "maybe put whale tracker in tools maybe along with Fuel, Capa tools … not sure how much we should put it in TLA
  stats yet as it's not really added into TLA yet."
- **A new page under Tools** (tile *ASTRO Staking Whales*), not on the TLA tab bar: ASTRO staking is Astroport's, not part of the
  Liquidity Alliance, and the page says so.
- **What it shows**, all from the daily staking record (`yastro/current.json`, reader yastro 1.0.0):
  - staked ASTRO and its value, ASTRO waiting to unstake and the contract's own wait, how many hold it, the top-ten share;
  - what the staking pays a day and the yearly rate that works out to today (pay × 365 ÷ staked value, at Astroport's ASTRO price);
  - **every holder, largest first** — staked, share, rewards waiting, unstakes in progress with their release day; sortable by
    stake, rewards waiting or unstaking; find by address; each links to the explorer;
  - staked ASTRO day by day — the record starts 2026-12-03, so the line draws from the second day.
- **Honest limits, on the page:** rewards and unstakes are asked for the largest holders only and say "not asked" otherwise (never
  zero); no account is named; with no price the dollar values and the rate show as missing; with no record nothing is shown.
- **Gate:** `gate-astro-staking.mjs` 17/17 against the first real read.
