# ASTRO staking (yASTRO) Changelog

## reader yastro 1.0.0 — 2026-12-03 — the first read: totals, every holder, what it pays; one row a day from here on
- **The owner:** "let's start trying to get as much data as possible on it collected and plug it in wherever we can."
- **What it is:** Astroport's ASTRO staking contract on Terra, labelled on chain "Astroport yASTRO". The contract is itself the
  yASTRO token. Seen on chain: people `stake` ASTRO into it, `claim` rewards, `unstake` (a waiting period the contract sets — 7 days
  when first read) and `withdraw`.
- **What is collected** (Action `yastro`, script `.github/scripts/yastro/read.mjs`), all the contract's own answers:
  - its settings, total staked, total unbonding, yASTRO supply, and each reward token's rate and round end;
  - **every holder** (the token lists its own accounts) with its balance and share of supply; contracts carry the chain's own label;
  - for the 60 largest: rewards waiting and unstakes waiting;
  - where the ASTRO and the reward tokens come from (the chain's denom trace).
- **Files:** `yastro/current.json` (totals + the 200 largest), `yastro/holders.json` (everyone, with the day each balance was
  asked), `yastro/history.json` (one row a day), `yastro/daily/<date>.json`.
- **Honest limits:** history starts today — nothing before 2026-12-03 is collected yet (that needs the archive node, by hand). A run
  that can't ask every balance carries the rest from the last time they were asked, marked with that day. No account is named.
  Dollar values are not in these files; prices are joined where the numbers are shown.
- **Public nodes only**, once a day at 04:43 UTC, at most 3,000 requests at 2 a second.
