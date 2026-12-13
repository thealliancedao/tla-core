# TLA Take Rate Changelog

## tla-take-rate.html 1.3.0 · take-roles 1.0.0 · take-derive 1.4.0 — 2026-12-13 — who decides
- **The owner:** "we want people to understand what is actually going on, who is benefiting and who is best positioned to
  benefit."
- **Read from the chain** (`take-rate-roles.yml`, public node, by hand, 391 requests): the take recipient's DAO and the DAO it
  administers ("Liquidity Alliance" — "holds LA locks and chain owned liquidity"): the voting group, the rule to pass, every
  proposal and every vote on it. Then, with no network, the same accounts in files this repo already publishes (Whales
  earnings, vote-lock power, the take trace).
- **Found:** the same four accounts, equal weight, vote in both DAOs. Stewardship needs 75% and Liquidity Alliance 67% — any
  three of the four in both. Only a member can execute. 318 and 50 proposals; 17 and 0 votes that were not unanimous. Pairs of
  current members voted alike 93.8%–99.3% of the times both voted. One earlier voter is no longer a member.
- **What the role accounts hold themselves:** none has LP staked in TLA today. Three of the four hold vote locks of about
  0.8–0.95% of all vote-lock power each (ranks 15–19 of 214); the fourth holds almost none. One member was sent about $419 by
  the take recipient (proposal 156, "Unwrap WH assets"). The "Operations Wallet" is not a member.
- **An account is a tag — no address, no name.** The chain does not say who a member is. A person can hold other accounts the
  page cannot see; the card says so. Counts only, no verdict.
- **Also here:** `take-who.mjs` 1.1.0 (one-off public-node read of a DAO's name, admin, group, rules, LP tokens).
- **Checks:** page gate 45/45 on the real file (7 new). Seen locally at desktop and phone width.

## tla-take-rate.html 1.2.0 · take-follow 1.0.0 · take-derive 1.3.0 — 2026-12-13 — what the account it was sent to did next
- **The owner:** "we can just run it in the public repo … all these things are being brought to light."
- **How:** `take-rate-follow.yml` (archive, by hand) takes the account from one public proposal execution and reads its own
  transactions from June 2025: 9 requests, none failed, 103 transactions. No address is an input or written; accounts are tags.
- **The account** is the one the proposals' titles call the "Operations Wallet". It received tokens from the take recipient 7
  times (6 Jun 2025 → 10 Dec 2026), about $71K at today's prices.
- **Sent back to the take recipient: about $32K today** — 16,118 USDC.inj, 5,821 USDt, 783 EURe, 210 SOLID and 333,000 LUNA on
  23 and 28 Nov 2026, after withdrawing the Skeleton Swap LP it had been sent and swapping USDC.n for USDC.inj 1:1.
- **Bridged out of Terra: at most about $32K today** — 0.27 WBTC.axl (Axelar), up to 0.21 WBTC.osmo (Osmosis), 1.77 wstETH
  (Neutron), 2,398 USDC.n (Noble), LUNA (Osmosis, Neutron). What happens on another chain is not in this record.
- **Received and not moved since:** 10 Dec 2026, about $8.6K (ampCAPA, a wBNB LP, wBNB).
- **"At most":** the account holds tokens from other sources too. Each move is counted as the take's first, so the sums are a
  ceiling, and a row says so where the move was larger than the take can explain.
- **xASTRO corrected:** the "account" it went to is the chain's IBC transfer module (its address is the bech32 of
  sha256("transfer")[:20]) — the xASTRO was bridged out, as the proposal titles say, not paid to an account. The tab now shows
  it as "bridged out of Terra".
- **Checks:** `mock-take-derive.mjs` 10/10 · page gate 38/38 on the real file (5 new). Seen locally at desktop and phone width.

## tla-take-rate.html 1.1.0 · take-trace 1.1.0 · take-derive 1.2.0 — 2026-12-13 — what the recipient did with what left
- **The owner:** "next step please" — the tab said 22 pools were "moved out" from balances alone. This reads the transactions.
- **How:** a DAO contract moves tokens only when a passed proposal is executed. One paged search on the archive node for every
  transaction in which the recipient contract itself acted — 288 of them, 5 Aug 2024 → 12 Dec 2026, 7 requests a run, none
  failed (by hand: `take-rate-trace.yml`; it first asks only how many there are and stops above 3,000).
- **What is kept:** only the 18 that move the take — a token the take sent leaving, liquidity being added, a swap, or a token
  released by an earlier withdrawal being sent on. The contract's other transactions are read and dropped. **An account (not a
  contract) is kept as a tag** (`account-<6 hex>`, the same account the same tag), never its address; contracts in full. No
  memo is read; who pressed "execute" is not stored. (The first two commits of `trace-txs.json.gz`, minutes earlier, held every
  transaction unnarrowed; the file was replaced, history was not rewritten.)
- **Result — all 22 pools are accounted for** ($235K of $235K at today's prices):
  - *Withdrawn through its pool* — 11 pools, about $179K today. Of that $164K is the four Noble-USDC pools, withdrawn on
    8 Oct 2026 (proposal 276), the USDC.n swapped 1:1 for USDC.inj (280), and added to four USDC.inj pools on 14 Oct (283) —
    the "added to" rows of the tab.
  - *Sent to an account* — 16 tokens, about $56K today plus xASTRO and two unnamed LP tokens that are not valued; two accounts.
    One received xASTRO in five proposals titled "[astro-wars] transfer xASTRO to Neutron"; the other received Skeleton Swap LP
    tokens and unwrapped bridge assets in proposals whose titles call it the "Operations Wallet".
- **Titles:** each proposal's title is read once from a public node by the daily step (`trace-proposals.json`) and shown as the
  DAO wrote it — quoted, not vouched for.
- **Limits, said on the page:** dollars in this card are today's; LUNA released by a withdrawal joins the contract's other LUNA
  and is not followed; the record does not say who an account belongs to or what it did after receiving tokens.
- **Bug found on the way:** the node gives a bank transfer's attributes as amount, recipient, sender in some transactions and
  recipient, sender, amount in others — the first read missed 45 of 54 outgoing transactions until the parser stopped assuming
  an order.
- **Checks:** `mock-take-trace.mjs` 10/10 · `mock-take-derive.mjs` 9/9 · page gate 33/33 on the real file (9 new, incl. no
  account address anywhere, a title with markup shown as text, no trace → no card). Seen locally at desktop and phone width.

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
