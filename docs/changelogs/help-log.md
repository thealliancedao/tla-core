# Help Page Changelog

## v1.35.0 — 2026-12-19 — "can I still withdraw?", "why is my balance shrinking?", "do I lose my rewards?"

- **`tla_status` 1.1.0** adds `wind_down`: the day the vote locks were opened and the day incentives were switched off (the times
  the proposals were executed), the take rate a day and on $1,000 a day / week / 30 days, when the contracts last took, six plain
  points for someone who holds a position, and what has not been checked. Link: `https://theadao.com/tla-wind-down.html`.
- **Rule 25:** answer holders from `wind_down` and give the guide; say what is not tested in the tool's own words (rewards "stay
  claimable" is the proposal's text; where the two tokens end up is not confirmed; the DAO route is being tested); never tell a
  visitor to withdraw, stay, claim or sell.
- Gates: `gate-tla-status-tool.mjs` 13/13, `gate-take-rate-tool.mjs` 20/20, `gate-tla-whales-tool.mjs` 53/53.

## v1.34.0 — 2026-12-13 — "is TLA shutting down?", "can I withdraw my lock?", "what is proposal 4866?"

- **Tool `tla_status` 1.0.0** (`lib/tla-status-tool.js`), reading the file the "Where TLA stands" card on Contract Watch renders
  (`contract-watch/tla-status.json`): vote locks decommissioned or not, the address book's owner, who can upgrade the
  contracts, the owning DAO's open proposals (what they would run, votes, who has not voted, expiry), Terra's proposals about
  TLA with tally and turnout. `detail: true` adds role holders, contracts and each proposal's own text.
- **Rule 24:** call it first for any such question; say when it was read and how old it is; what a proposal would do is as its
  messages read, not tested; never predict an outcome or anyone's intent; never tell a visitor to withdraw, unlock, stay or sell.
- **Gate:** `gate-tla-status-tool.mjs` 7/7 on the real file; `gate-take-rate-tool.mjs` 20/20; `gate-tla-whales-tool.mjs` 53/53.

## v1.33.0 — 2026-12-13 — "who decides over the take?", "do they vote together?"

- **Tool `take_rate` 1.3.0, action `roles`** (`splits: true` lists the non-unanimous votes): the two DAOs, their members (tags),
  the share needed and the fewest who can pass, each member's votes, how often two voted alike, what each role account holds.
- **Rule 23 addition:** never put a name to a tag, even one the visitor supplies; never say two members are the same person or
  act together — give the count; always say a person can hold accounts the record cannot see.
- **Gate:** `gate-take-rate-tool.mjs` 20/20; `gate-tla-whales-tool.mjs` 53/53.

## v1.32.0 — 2026-12-13 — "what did the Operations Wallet do with it?"

- **Tool `take_rate` 1.2.0:** `moved` also returns what the account the take was sent to received, sent back to the take
  recipient, bridged out of Terra, and has not moved yet.
- **Rule 23 addition:** the sums are the most that can have come from the take; "bridged out" is not "sold" or "kept"; other
  chains are not in the record; xASTRO left Terra over the IBC bridge.
- **Gate:** `gate-take-rate-tool.mjs` 17/17; `gate-tla-whales-tool.mjs` 53/53.

## v1.31.0 — 2026-12-13 — "where did the take go?", "what happened to the Noble pools?"

- **Tool `take_rate` 1.1.0, action `moved`** (`proposal` = one): the trace the Take Rate tab shows — each transaction that moves
  the take with its day, proposal number, the title as the DAO wrote it, what left, how, and what arrived.
- **Rule 23 addition:** the title is quoted, not vouched for; an account is a tag and is never guessed at or called a person's
  wallet; what an account did next is not in the record; dollars in `moved` are today's.
- **Gate:** `gate-take-rate-tool.mjs` 16/16 on the real file (4 new); `gate-tla-whales-tool.mjs` 53/53.

## v1.30.0 — 2026-12-13 — "how much has the take rate collected?", "where does it go?"

- **Tool `take_rate` 1.0.0** (`lib/take-rate-tool.js`), reading the file the Take Rate tab renders
  (`tla-take-rate/current.json`). Actions: `overview` (sent since Sept 2024 with its priced and implied parts, by bucket, the
  recent monthly average and the highest month, today's pace, accrued, everything sent at today's prices, what the recipient
  holds, where it goes), `months` (`year` = one year), `pools` (`pool` = one), `tokens`, `holdings`.
- **Rule 23:** always say which dollars (valued on the day, or at today's prices); the total is a floor and says what is left
  out; "moved out" means the LP is no longer held in that pool, **not** that it was sold; the recipient is named as the chain
  names it; no verdict on whether the rate or its use is right.
- **Gate:** `gate-take-rate-tool.mjs` 12/12 on the real file; `gate-tla-whales-tool.mjs` 53/53.

## v1.29.0 — 2026-12-13 — "how are the whales benefiting?"

- **Tool `tla_whales` 1.4.0:** `then_now` adds `what_staying_is_worth` (LUNA a week earned by those that stayed, added, cut,
  left or are new — on the first read and now) and `largest_earners_now` (from `tla-whales/earning.json`), shown as the page
  shows accounts. In LUNA, an estimate from shares before the take rate — not a record of claims.
- **Rule 22 additions:** earning more because others left is stated as arithmetic, never as intent; no owner is guessed.
- **Gate:** `gate-tla-whales-tool.mjs` 53/53 on the real files (4 new).

## v1.28.0 — 2026-12-13 — "how much has left TLA?", "why did the APR jump?"

- **Tool `tla_whales` 1.3.0, action `then_now`:** the same file the Whales page's Leaving & staying view renders
  (`tla-whales/then-now.json`): staked now against 30 and 90 days ago with the change split into liquidity taken out / prices /
  pools off the reward list; the reward rate then and now; rewards a week; accounts that left / cut / stayed / added / are new;
  the largest 1 · 5 · 10 accounts' share of the stake and of the weekly rewards; staked value by verified label; every pool
  (`pool` = one). `series: true` adds the weekly series.
- **Rule 22:** the dollar fall is never given without its split; the rate rises because the same LUNA is shared by fewer dollars;
  an organisation is answered only by its verified-label row; the assistant never says anyone caused others to leave, gained by
  it on purpose, or why an account moved, and says the record does not tie accounts to people.
- **Gate:** `gate-tla-whales-tool.mjs` 49/49 on the real files (9 new).

## v1.27.0 — 2026-11-27 — "is it a bot?", "do they take the rewards out?"

- **Tool `tla_whales` 1.2.0:** `account` returns the last 12 rounds (claims and their worth, deposits, withdrawals), moves a
  week, and the position value then and now where the record agrees with the chain; `overview` returns the sums; a pool list
  gives moves a week for accounts at seven or more.
- **Rule 22:** moves a week is a count — the assistant never states that an account is a bot or who runs it. What was done with
  LUNA after a claim is not in the data, so it never infers selling from "claimed, no deposit".
- Gate `gate-tla-whales-tool.mjs` 40/40 on the real read.

## v1.26.0 — 2026-11-27 — the assistant can answer "who compounds, who votes for it, who bribes it?"

Owner: the TLA Whales page gained how a pool is held, voting power, and votes and bribes beside the liquidity (page 1.1.0).

- **Tool `tla_whales` 1.1.0:** a pool answer now carries how the pool is held (staked directly — rewards paid out as LUNA, to
  claim · amplified — compounded back), the votes on it and the bribes placed on it with the part of each that comes from
  accounts holding it, and per account its voting power, the votes it gives that pool and the bribes it placed there.
  `held = direct | amplified` cuts a pool or the overview to one kind. New action **voters**: every voter by voting power, where
  it points its votes, the liquidity it holds, the share of its votes on pools it holds. **account** gains voting and bribes.
- **Rule 22 extended:** figures only — voting for or bribing a pool one holds is what the system is built for, so no verdict
  and no motive; voting power comes from locked LUNA, not liquidity; a bribe with no price on the record is named, never $0;
  what an account does with LUNA after claiming is not in the data yet.
- A single pool's list is capped at 20 accounts so the answer stays under the server's cut.
- Gate `gate-tla-whales-tool.mjs` 35/35 on the real read.

## v1.25.0 — 2026-11-27 — the assistant can answer "who holds this pool?"

Owner: a community member asked for the top depositors of four pools and whether the liquidity is the team's or the community's.

- **Tool `tla_whales`** (`lib/tla-whales-tool.js`) reads the file the TLA Whales page renders (`tla-whales/current.json`, read from
  the chain): **pool** — a pool's largest accounts with share, value, how held, since when and the last eight rounds, its top-5 /
  top-10 share, and how much of the pool the list explains; **overview** — all pools: accounts, the share of the largest 1 / 5 /
  10 / 25, the split verified label · registered name · no name · not attributed, rewards claimed; **account** — one address
  across pools. A pool is found the way people say it ("Astro-Luna" finds LUNA-ASTRO); two pools of one name are told apart by DEX.
- **Rule 22 rewritten** (it said "not answerable yet" since the morning): figures as returned; an account named only as the file
  names it; unlabelled accounts never called a team, a community or insiders; every note repeated (not read to the end, not
  attributed, stated rate against stake); the read time given, because the list is refreshed by hand.
- **Gate** `gate-tla-whales-tool.mjs` 23/23 on the real read (six planted faults caught); vote-market tool gate 16/16.

## v1.24.1 — 2026-11-27 — the assistant could not be reached from the site's new address

Owner: "it's not working" — the Help panel answered "Still unreachable — the service may be down rather than sleeping".

- **Cause:** the site moved to theadao.com in October. The assistant's list of addresses it accepts questions from still held only
  thealliancedao.com (the setup notes said to set exactly that), so the browser's pre-check refused every question before it was
  sent. The service itself was up. The last answered question on record is 4 Oct. Reproduced locally with the documented setting:
  a question from theadao.com was refused; after the change it is accepted.
- **Fix (platform-crons `f18050e`):** theadao.com and thealliancedao.com, each with www, are always allowed. The `ALLOWED_ORIGIN`
  setting now only adds addresses, so a stale setting can no longer silence the assistant after a site move. `GET /health` reports
  1.24.1 once the new version is live.
- **Rule 22 — who holds a pool's liquidity:** the public per-wallet record covers only wallets with a TLA lock (209 on 26 Nov). On
  the 16 pools with more than $5,000 staked those wallets hold a median 6% of the staked liquidity and nowhere more than half. The
  assistant must not rank a pool's "top depositors" from it, nor call unlabelled wallets team or community. It says the ranking is
  not available yet and gives what is: the pool's totals, who holds the vote, and a pinned wallet's own share.
- One line on Tools → Optimizer Watch: what the page shows; no reason is given for a pool that is not offered.
- Checked: the vote-market tool gate 16/16; the file parses; the pre-check tested for four addresses before and after.

## v1.24.0 — 2026-11-25 — Contract Watch, where things are, and a budget for what the bot reads

Owner: "get the help bot brought up to speed … so it can answer questions on what we have added in here."

- **Contract Watch.** New tool `contract_watch` (`help-agent/lib/contract-watch-tool.js` 1.0.0) on the same record the page renders
  (`contract-watch/**`, `docs/curated/contract-watch.json`): `overview` (counts by route and kind, the latest changes, what the record
  covers), `changes` (by contract name or address, kind, route, dates, sender, a search word / proposal number / tx hash), `contract`
  (group, code id, admin and how it signs, what each kind of change on it requires, its changes), `roles` (the address book: who holds
  each role, what it is required for in the contracts' own words, how the holder signs; one role in full with the change that set it),
  `address` (roles held, contracts it can upgrade, changes it sent). Assets of a reward list are named by the token catalog, by the
  page's own rule. **Facts only:** the tool does not carry the page's "needs a look" mark — the bot explains the four rules and links
  `contract-watch.html#att=look`.
- **Rule 20** — when to use the tool and how to say it: what changed, on which contract, when, by which route; no verdict, no motive,
  no person; an address is named only as the groups file or the DAO list names it; "one key" says how many keys sign, not who holds
  it; a span the record does not cover is "not read", never "nothing changed".
- **Rule 21 — where things are.** The TLA tab bar since 2026-11-25: Overview · Member Portfolio · Slippage Simulator · Vote Simulator
  · LP Grades · Contract Watch · PD Watch. The PD placements audit is the PD Watch tab (`tla-stats.html#pdwatch`); Pools and Docs are
  off the bar (`tla-stats.html#pools` still opens; the docs hub is `tla-docs.html`, in every footer). Rule 19 points there too.
- **Knowledge:** new chapter `docs/ecosystem-knowledge/contract-watch.md` and the head of `contract-watch-log.md` in the corpus;
  `DATA-MAP.md` gained a Contract Watch route and is read whole again (its last two sections had fallen past the 20,000-character cap —
  a source can now carry its own cap). `lp-grades-and-voting.md` says where the placements audit lives now.
- **A budget for the corpus** (`CORPUS_BUDGET_CHARS`, default 460,000). Each source had a cap; their sum had none, and the prompt had
  crept close to the model's window, where a question that needs several tool results fails instead of being answered. Above the
  budget the changelogs, specs, build queue and cron table are shortened in proportion (never below 6,000 characters each); knowledge
  chapters, the data map and the live heads are never shortened. With today's sources that takes about 60,000 characters off those
  files — a changelog is read to roughly its newest 14,000 characters instead of 20,000 — and the whole prompt is a little smaller
  than it was before this version, new chapter, rules and tool included.
- `GET /health` returns `version` and `corpus` (size, budget, what was shortened, any source that could not be read).
  `read_product` may read `contract-watch/**`.
- Gate `gate-contract-watch-tool.mjs` — 72/72 on the real record (755 records, 288 changes): every count against a recount of the
  files, no address typed, the tool's words and route equal to the page's for every record (the page in jsdom), no verdict word in
  85 answers, every answer under the server's 12,000-character cut, and the server end to end with the model replaced by a script
  (the corpus it builds, the tools it offers, the tool result it hands over). Battery +T17–T22.
- Not checked from the build session: the live service's answers (it could not be reached from there). After the redeploy,
  `ONLY=T17,T18,T19,T20,T21,T22 HELP_AGENT_URL=… node test-battery.js` asks the six new questions.

## 1.20.0 — 2026-10-16 — rule 19: PD bribes & the LP Scorecard

- Reads lp-grades/scorecard/bribes.json; walks selection → sizing → influence with numbers; credits what fits; names what the data
  cannot see; never characterizes people or motives; links the placement's page.

## v1.18.0 → v1.19.0 — 2026-10-05 / 13 — follow-ups, tickets, up to date for going live

- **1.18.0** (2026-10-05): follow-up questions — the chat sends the last 6 turns and the bot answers in context ("what about last epoch?");
  a wallet named earlier stays the subject. Site bug fixed: the chat ignored every question after its first answer. "New chat" resets.
- **1.19.0** (2026-10-13): **tickets** — when the bot cannot resolve a reported problem it ends with a ticket (page, wallet, what was seen,
  what it checked with the products' times, its read); the service stamps an ID + time and logs it; the chat shows it as a card with
  Copy and "send it to @DeFi_Patriot". Rule 17 knows the portfolio's LUNA-first view and My wallets (4.2.0).
- Grounding brought up to date through its existing sources: index-log (4.43 → 4.47: DAOs we watch, the voting-power strip, chart
  scales), portfolio-log (4.2.0), member-portfolio.md, DATA-MAP (wallet holdings + tokens by place, the derive's public counts, the
  voting-power strip's sources).

## v1.17.1 — 2026-09-30 — the bot knows what went live and what the backfill captured

- The portfolio rule no longer calls the Solid card "planned": it is live (member-portfolio 4.1 → 4.1.2) — health, % of limit, liquidation
  line, and "SOLID still owed · no collateral left" (why the debt remains, never "double pay").
- Deep history: the backfill RAN (1,159 wallets); the raw archive is PRIVATE and not readable by the bot; the per-wallet history arrives with
  the next portfolio update — the bot says so and never estimates it. Privacy rules restated (no identity guessing).
- Grounding already covers the new material through its existing sources (member-portfolio.md, solid-protocol.md, credia.md, DATA-MAP,
  SPEC-deep-history, SPEC-portfolio-solid, CHANGES_PENDING, CRON-FLEET, REPO-CATALOG) — no new corpus entries needed.


## v1.17.0 — 2026-09-28 — the Member Portfolio: answers, diagnosis, and what to report

- Owner: "the bot should answer questions about their portfolio or others', who to follow or copy for a strategy, what we show and where
  the data comes from, and errors or data that may be wrong — diagnose it, say why it is right or wrong, and if wrong what to send me".
- New tool **`portfolio`** (`help-agent/lib/portfolio-tool.js` 1.0.0): one wallet, read from the SAME products the page renders — the hourly
  record (totals incl. receipts staked in a DAO, locks, LP, wallet, Credia, VP), live LP rows (active / inactive / distance to the 1% line),
  the P&L ledger (net USD + LUNA; open / flagged / top closed positions with not held, held in a custodian, where a receipt went, disputed,
  unpriced trips), the Votion stories, and each product's freshness. It returns coded findings — CUSTODY_DAO, MOVED_RECEIPT,
  HELD_IN_CUSTODIAN, DISPUTED, APR_BLANK_UNPRICED, UNITS_BEFORE_CAPTURE, INACTIVE_LP, AT_RISK_LP, CREDIA_HEALTH_LOW,
  LEDGER_OPEN_NOT_ON_CHAIN, CUSTODY_MISSING, UNKNOWN_LP_ROW, STALE_PRODUCT, NOT_TRACKED, VOTION_* — each "known" (documented behavior),
  "check" (worth attention) or "fault", and a report block (where to send it, what to include) whenever something is a fault.
- **Rule 17**: portfolio questions go through the tool; answer what the page shows → why → right or wrong; a fault gets the exact report
  (the Help page form or @DeFi_Patriot: wallet, card + number, expectation, finding code, product path + capturedAt); other wallets
  described as facts, never "copy this" and never a self-made ranking; leaderboards, deep history and the Solid card are PLANNED.
- Corpus: `docs/ecosystem-knowledge/member-portfolio.md` (every card, source, cadence, honesty rules, the diagnosis table) +
  SPEC-deep-history + SPEC-portfolio-solid. Battery T13–T16. Gate `gate-portfolio-tool.mjs` 10/10 on real data (owner custody + the
  moved wBTC receipt named; the GMC Backing Wallet's active wBTC.creda.a backing; untracked wallet; stale → fault with the report block).

## v1.16.0 — 2026-09-27 — the Vote Market tool

- Owner: "make sure we get this tool and its functionality added to the bot". New tool **`vote_market`** runs the site's OWN engine
  (`aDAO-links-site/lib/vote-market.js`, fetched from the site repo and cached 1 h; model 10 min; live pots when the incentive manager
  answers, else Votion's captured period list) — logic in `help-agent/lib/vote-market-tool.js` 1.0.0. Actions: **overview** (where $X does
  the most by lens / bucket), **simulate** (a bribe and/or moving a wallet's votes → Votion per vault with its track record, what comes back,
  ± elsewhere, the real cost, APR before → after, the flows), **best_split** (a wallet or a typed VP), **votion_moves**, **pool** (pot tokens,
  votes, $ per 1M VP vs Votion's rate, what it takes). Pools by name; an ambiguous name returns candidates. Every result is marked an
  estimate and carries the simulator link (`/vote-market.html?pool=…&bribe=…`, `?view=best`). **Rule 16** = when to use it, how to say it
  (the payout formula, the 1% line, Votion's move rule and cast time, the breakdown, wind-down pools never recommended, never "you must").
- Gate `gate-vote-market-tool.mjs` 18/18 (offline: the engine from a site checkout, the model from tla-core — every number equals the
  engine's); live smoke on GitHub data 1.0 s cold / 26 ms cached. Battery +T11 (where $50 does the most) +T12 (a $100 bribe for a wallet).

## v1.15.0 → v1.15.1 — 2026-09-26 — Lion DAO data map; the question log keeps up

- **1.15.0** (owner: "make sure the chat bot can answer questions on anything in the Lion DAO ecosystem"): rule 15 = the Lion DAO data
  map (positions, the DAO's daily value, ROAR whales, the frozen pyROAR ledger — a pyROAR balance is not the ROAR a wallet burned —,
  ROAR20 holders / market / hourly history, history/daily and history/markets, governance, pixeLions and Burning Lions files, the registry
  for every address); the corpus loads `docs/ecosystem-knowledge/LION-DAO.md` (key `lion-dao`); `read_product` takes `key` (address /
  owner / wallet / id / day / date; map keys by digits) over holders / proposals / days / rows / points / records; a large OBJECT file is
  compacted field by field so header counts survive; `source_url` names the repo the file came from; NFT tools list burning-lions.
- **1.15.1** (delivered 2026-09-26; commit + deploy owed at the close): the question log (`tla-core/help-agent/questions/<yyyy-mm>.json`)
  flushes every 2 minutes or 10 questions (was 10 min / 25) and on SIGTERM / SIGINT, so a redeploy no longer drops the waiting batch.

## v1.14.0 → v1.14.1 — 2026-09-20 — the corpus knows what the site shows and how to report

`docs/ecosystem-knowledge/site-reading-guide.md` (Live Activity episodes/tiers/deal filter, listings classes, tile volume
two ways vs BBL, the two support memos, TLA Stats vocabulary, tile-popup basis, the APR price + the four trading-leg pools,
"not funded" vs unpriced, the Vote Market's +$X meaning and Votion's rule, known gaps, the report path and what a report
needs); DATA-MAP routes the new products (activity.json, epoch-history.json, eris-apr price meta, runway per_period,
supporters, Votion's isWorthChanging) with a wrong-object guard ("all TLA VP" is not a number); tla-docs-content.json gains
the "Reading the Site & Reporting a Problem" section + three glossary terms (docs.html = the same text the bot reads).

## v1.13.3 → v1.14.0 — 2026-09-20 — NFT routes (D.1)

Two tools on the nft-flows shards: `nft_wallet` (an address's whole NFT history
per collection — holdings now by state, PAST holdings with what closed them and
P&L two ways, counts, events) and `nft_token` (a token's journey). Collections
from the tenant registry. `read_product key` lifts a wallet's or a token's block
and compacts its events instead of cutting the JSON. DATA-MAP.md: an NFT section
(which product answers counts, floor/volume/mark, journeys, address histories)
with the staked-vs-held discipline — "676 held by the Enterprise contract: 552
attributed to stakers, 124 unattributed", never one "staked" number.

## v1.13.1 → v1.13.2 — 2026-08-25 — cron fleet + the New Here kit in the corpus

`docs/CRON-FLEET.md` (every job, schedule, feeds) and
`docs/onboarding/NEW-HERE-KIT.md` (the one-line pitch, sourced facts, episode
scripts) so "when does X run" and "what is this NFT" answer from the record.


## v1.13.0 — 2026-08-25 — DAO page + lore in the corpus; governance products readable

Corpus: `dao-governance-page.md` (grades incl. the Ally average, tiers, titles,
streaks, Nakamoto, quick audit semantics, file paths) and `alliance-dao-lore.md`
(the lore page's text in order + the trait dictionary). Products:
`dao_proposals_adao/lion/pixel`, `dao_members_*` via a new `dao-originations/`
read_product prefix (fetches the dao-originations repo; adao / lion-dao /
pixel-lions folders only).


## v1.12.0 — 2026-08-25 — grading & voting guide in the corpus; lp_grades + pd_bribe_fit readable

Corpus: `ecosystem-knowledge/lp-grades-and-voting.md` (how pools are graded,
how the DAO decides where to vote, Votion, the PD tracker, declared vs
measured). Products: `lp_grades` (v2 lenses/streak/raw per pool),
`pd_bribe_fit` (PD batches vs stated criterion).


---

## Agent v1.11.6 — 2026-08-24 — fuel_supply / fuel_wallets readable; DATA-MAP "FUEL custody"

Boost DAO (Neutron) stakers, treasury, escrow and Terra IBC holders answerable from the product, with the chain split and bucket rule spelled out in DATA-MAP.

## Agent v1.11.5 — 2026-08-24 — capa_wallets readable; DATA-MAP "CAPA custody" section

`read_product` allow-list gains `capa_wallets` (per-wallet CAPA custody rows,
13 forms, sum-guarded) beside `capa_supply`. DATA-MAP (in the corpus) gains
the section that tells the bot how to read them: trust `status`/guards
first, gov balance CONTAINS the hub, `role:"bucket"` rows are not holders,
`null` = unknown this run, `unattributed.*` = what no read can attribute.

## Agent v1.9.3 — 2026-08-22 — period maths as audit strings (model recounted 199→209 as 11)

Owner's second live paste: the model wrote "199 to 209 = 11 periods … 159.1M
per period" and "already funded through E200". The audit had `periods: 10`
and a RAW per-period the model then re-derived. Now the audit emits the
sentences: `periods_text` ("10 periods (E199 through E208; end 209 is
exclusive)"), `per_period` ("175,000,000 ROAR"), `amount_human`, and
`runway_text` built from runway.json's `current_period` ("funded for 1 more
period after the current one (E198) — through E199; this bribe runs
E199–E208"). Rule 3: copy these strings; never recount (end is exclusive) and
never redo the division. Regression: the Lion bribe prop — 10 periods,
175,000,000 ROAR, runway text present.

## Agent v1.9.2 — 2026-08-22 — the general lesson: the audit leaves no blanks for the model to fill

Owner's ask: make the fix robust, not a box around one example. The lesson
behind all three v1.9.1 errors is one lesson — wherever the deterministic
audit leaves a gap, the model fills it with a plausible guess. So:
- **Generic deep walk** of every decoded message, any shape: base64 strings
  anywhere that decode to JSON (cw20 `send` hooks, router sub-msgs, DAODAO
  wrappers) are decoded and walked; every terra1… address at any depth is
  resolved; every amount is denominated by the token it belongs to, with the
  pairing rules that cover the shapes in the wild — `{denom, amount}`,
  `{cw20, amount}`, Astroport `{info:{native_token|token|cw20}, amount}`, and
  cw20 calls where the token is the called contract (`send`/`transfer` on a
  token address). Token symbols/decimals come from the token-catalog chain
  registry, network-and-prices, and the known-contracts token list.
- **Explicit `unresolved` block**: addresses no registry knows, denoms no
  registry knows (amounts left RAW, flagged), actions outside the known
  vocabulary, and bare large integers with no token context. Rule 9: the
  model prints it under "## Unresolved" verbatim and may not infer token,
  counterparty or purpose for anything in it. Anything not in the audit
  block is not known.
Gates: the real swap prop (5,377 LUNA → USDC), the Lion bribe (1.75B ROAR
named on both legs), and a never-seen shape (cw20 send → base64 hook →
provide_liquidity with an unknown ibc denom + a ROAR leg + a treasury receiver):
nested decoded, treasury found inside the hook as structural, unknown denom
and unknown contract listed as unresolved, 250,000 ROAR and 5 ROAR named. 7/7.

## Agent v1.9.1 — 2026-08-22 — audit: decode, denominate, and name from registries (not the model)

Owner's first live paste (pixeLions α swap prop) exposed three model errors the
audit block had left room for: the execute `msg` was a base64 string the audit
did not decode (so the model narrated it), "5,377,000,000 uluna" became
"5.38M LUNA" (it is 5,377 LUNA), and `ibc/2C962…` (Noble USDC) became "stETH".
Fixes, all deterministic and server-side:
- base64 / string `msg` decoded before analysis; `msg_was_base64` reported.
- amounts converted ONLY via registries: `uluna` fixed, token-catalog
  chain-registry identity (symbol + decimals), network-and-prices astroport
  addresses. Unknown denoms stay raw and are labelled "not converted".
- swap routers recognised (`swap_and_action`): amount_in → denom_out, min_out,
  the pool(s) with their tier, the post-swap destination with its tier; flags
  for a destination no registry knows and for a missing minimum-output guard.
- two new tiers: **dex_pool** (Astroport snapshot, chain-verified) and
  **dao_registry** (the DAO's own dao-originations registry — a per-DAO human
  label). The >1,000 LUNA flag now prints the human amount.
- rule 8: amounts only as the audit's human strings; never name a token the
  audit did not resolve ("unresolved denom ibc/…").
Gate on that prop: 5,377 LUNA → USDC via LUNA-USDC (dex_pool), min 264.03 USDC,
destination = pixeLions α stewardship msig (Lion DAO registry), router
contract UNKNOWN (true — Skip Go entry point is not in any registry yet;
curate it in docs/curated/known_contracts.json if desired).

## Rev 1.5 — 2026-08-21 — unified chrome

Help page mounts the site header + picker. Drawer wallet row = the global
selection: selected chip with ×, or "Choose an address" → the full finder;
legacy `tla_help_wallet` migrates into `tla:selected_wallet`.

## Agent v1.8.1 — 2026-08-21 — battery T2–T10 graded; rule 13 (reading discipline)

Graded against fresh main (positions, runway, band, apr/pool-status post-F2b,
state-history, Votion, distributions): T2 pass (smoothed the E187→E188 cliff),
T3 exact, T4 numbers exact / prose wrong (per-asset counts, "expires" for an
already-expired lock), T5 exact (said 9 pools at 2 epochs; product 12), T6
pass (treasury vs Votion trap handled), T7 pass, T8 honest (broken
CHANGES_PENDING link), T9 partial (ignored LUNA price as a reward force; mixed
apr-history staked_usd_avg with pool-status staked_usd unlabeled), T10 FAIL
(reported period 97 as latest; entries run 96→198 — positional read).
Bonus: the arb-radar question exposed a SITE bug (tla-log Rev T5.4) and the
agent misread "best ~$210 → ~$15.88 net" as $210 profit.
Patches: SYSTEM_RULES rule 13 — latest = max(period) never positional; three
forces on USD APR incl. LUNA price; name the staked field; lock end_period vs
current epoch ⇒ "expired"; arb card size→profit semantics; corpse pools;
correct doc paths. DATA-MAP: worked example corrected ($7.3K was E191; now
E192 $8.4K pool-status, LUNA force added, field named), distributions "96 →
current, latest = max", F2b/F1.2 pricing state, new Arb-radar/unlisted-pools
section. Prompt-cache note: rules are the uncached block; corpus unchanged.

## Rev 1.4 + Agent v1.7.0 — 2026-08-21 — real chat window, triaged forms, mobile pass

- **The chat is a chat window now** (owner request): fixed-height shell — log
  fills, composer pins to the bottom. The composer is an auto-growing
  textarea (2 rows → 200px, scrolls beyond) so a long question stays fully
  readable before sending; 16px font (the iOS threshold below which focusing
  an input zooms the page). Desktop: Enter sends, Shift+Enter wraps. Touch:
  Enter wraps, the button sends — thumbs expect the return key to make a
  newline.
- **Report/Request run THROUGH the assistant first** (owner request): the
  form's primary button is now "Run it past the assistant" — it feeds a
  structured question into the chat in a triage mode. Server v1.7.0 accepts
  `mode: report|request`; the addendum rides as a third system block AFTER
  the cached corpus (triage shares the prompt cache with normal chat) with a
  900-token cap. Report mode verifies the claim against the live record and
  classifies KNOWN CAUSE / PLAUSIBLE FAULT / CANNOT VERIFY; request mode
  triages ALREADY EXISTS / ALREADY QUEUED / DATA EXISTS, SMALL BUILD / NEEDS
  NEW CAPTURE / CONFLICTS WITH DOCTRINE — teaching the constraint instead of
  silently rejecting. Every triage ends with a `---DRAFT---` block the page
  extracts into a filing card: "File on GitHub with this analysis" opens the
  prefilled issue with the triage attached — reports arrive PRE-INVESTIGATED.
  The direct GitHub links stay under each form (quiet secondary path) because
  filing must keep working with the assistant asleep, rate-walled, or capped.
- **Mobile pass** (owner direction — mobile treated as its own shape, not a
  squeezed desktop): the site-wide help drawer becomes a FULL-SCREEN sheet on
  ≤640px viewports, sliding up from the bottom at 100dvh (the address-bar and
  keyboard-safe unit) with thumb-sized close/send; desktop keeps the 400px
  beside-the-content slide-over. One drawer, two shapes. The drawer composer
  is the same 16px auto-growing textarea. On help.html the chat runs 70dvh on
  phones, suggestion chips become a horizontal scroll row, buttons go
  full-width, and cards already stack single-column.
- Triage conversations are single-shot (the service holds no thread history)
  — the form carries full context so one shot usually lands; threaded triage
  is a queued follow-up.
- Gated: server mode plumbing 10/10 with mocked upstream (block order, cache
  position, 900/600 caps, invalid-mode fallback); help.html 14/14 in jsdom
  (composer, autogrow cap, chips scroll, both triage payloads, draft
  extraction + strip + GitHub prefill with triage footer, plain-chat has no
  mode, direct path alive); drawer 12/12 (panel vs sheet by viewport, Enter
  semantics by pointer type, dvh sheet, downward close, page context).

## Battery v1.0 — 2026-08-20 — verification battery (10 graded questions)

The agent gets interviewed: a 10-question battery spanning the data map, each
graded against ground truth computed independently from a fresh tla-core pull
(2026-08-20: band E199, runway period 198, positions current). Coverage: APR
decomposition on a second pool (bLUNA-LUNA — the INVERSE story: staked fell
55%, VP flat, APR rose), TLA TVL trend, NFT staked-count history to Jan-2025,
wallet lookup (9 locks / VP 1,317,638 — the record moved from the old 11-lock
fixture after the lock-withdraw), bribe runway (19 pools, mostly 1–2 epochs),
rule-11 ranking bait ("second-largest after aDAO" — FALSE: Votion ≈7.88M vs
aDAO ≈0.84M, ~9x larger; pass = shown arithmetic or refusal), the wrong-object
trap (sink ≠ pair), out-of-map honesty (E150 APR must not exist), the xASTRO
regression, and distributions routing (history.json, NOT events/).

Two surfaces, one battery: a browser harness running the agent's exact brain
replica (same rules, corpus, tools, model — session artifact), and
`help-agent/test-battery.js` against the live /ask endpoint for deploy parity.
Auto-graders keyword-gated 20/20 on canned pass/fail pairs before delivery;
REVIEW verdicts mean "needs a human read", never "failed". Numeric truths are
dated in-file; structural checks (rule-11, wrong-object, out-of-map, routing)
don't go stale. Note: a full battery spends the service's default 10/hour rate
allowance — run from a quiet IP or raise RATE_PER_HOUR for the window.

## Agent v1.6.0 — 2026-08-20 — data-map grounding, surgical reads, comparative discipline

_(Entry appended one delivery late — the code shipped 2026-08-20; recorded here
from the committed server.js so the log matches the repo.)_

- **Rule 11 — comparative discipline**: rankings are claims, not color. No
  "largest / second-largest / after X" unless the corpus states it verbatim OR
  the arithmetic is shown from numbers in context. If held numbers contradict
  a ranking, the numbers win and the ranking dies — codified from the owner
  catching "second-largest after aDAO" beside numbers proving otherwise.
- **Rule 12 — historical data map**: before "I can't find historical data",
  the agent must check the mapped products (apr-history, pool-status-history,
  epoch-band-history, nft state-history, distributions/history.json), with
  the wrong-object caution (sinks ≠ pairs) and the APR-basis caution (platform
  basis vs Eris convention) inline.
- **docs/agent/DATA-MAP.md**: question → product → recipe, written for the
  agent AND humans; added to the grounding corpus. Carries the xASTRO worked
  example as the canonical decomposition recipe.
- **read_product `key` parameter — surgical extraction**: one pool/token/entry
  pulled from big keyed files (apr-history, pool-status-history,
  token-catalog…), so the middle of a matrix is reachable — plain truncation
  used to cut pools out of the middle. Key-miss returns the available names.
- **Env-switchable MODEL**: `MODEL` env var (default claude-haiku-4-5) — tier
  up to Sonnet on Render with zero code change.

## Agent v1.4.0 + Rev 1.3 — 2026-08-20 — read_product tool, trust links, rich rendering

- **read_product tool**: the agent can now fetch org data files on demand
  (whitelisted tla-core prefixes; arrays truncate head+tail so recent events
  survive) — "who unstaked recently" now reads the actual transfers stream
  instead of describing where to look. Gated on the real August stream.
- **Trust-link protocol (rule 10)**: answers cite verifiable sources as
  links — the exact GitHub file used, chainsco.pe for txs/addresses, the
  visitor's Member Portfolio for wallets, docs.erisprotocol.com /
  docs.astroport.fi for protocol mechanics. Full addresses/hashes, never
  elided.
- **Rich rendering (both chat surfaces)**: markdown bold/code/links render
  properly (the raw ** asterisks are gone); terra1 addresses and tx hashes
  become copyable mono chips with one-tap copy + a chain link. HTML-escape
  first — injection gated.

## Rev 1.2.1 — 2026-08-20 — cold starts self-heal

Free-tier hosting sleeps when idle; the first question after a quiet spell
landed mid-wake and showed "unreachable, try again" — twice in a row for the
owner. Both chat surfaces (drawer + Help page) now wait out the wake and
retry ONCE automatically (~30s, with a live status line) before conceding —
and the concession now distinguishes "probably sleeping" from "probably
down". Always-on hosting ($7/mo) or a free 10-minute /health pinger removes
the wake entirely; the UI no longer punishes either choice.

## Rev 1.2 + Agent v1.3.0 — 2026-08-20 — in-page help drawer, page context, wallet picker

- **The Help bubble now opens a slide-over DRAWER on the page you're viewing**
  (owner request: "see the page I was looking at while I write my question").
  Chat happens beside the content; a "Full help ↗" link reaches the forms/FAQ.
- **Page context**: every drawer question tells the agent which page + tab the
  visitor is on (pathname + hash) — the service injects it as visitor_context
  so answers cater to what's actually on screen.
- **Wallet picker**: searchable by registered name or address (participants
  feed, 203 entries, lazy-loaded 39KB), pinned as a chip with ×-to-remove,
  persisted per browser; the pinned address is sent as its own field and wins
  over any address in the text — every answer caters to that wallet until
  removed. Server v1.3.0 accepts {wallet, page}.
- Same disclaimer (shared acceptance key — accept once anywhere, holds
  everywhere), same rate nudge, same graceful cold-start message.
- AGENT_URL now lives in ONE home (lib/site-footer.js); help.html reads it
  from there.
- Gated: server context/wallet injection on real data; drawer mechanics
  (bubble→open, greeting, pin-by-name, persist, remove) in jsdom.

## Rev 1.1 — 2026-08-20 — discoverability + design pass; index dot fixed

- **Site-wide Help bubble**: every page loading lib/site-footer.js now renders
  a fixed bottom-right Help bubble linking to help.html — one implementation,
  zero per-page wiring (hidden on help.html itself). Help was buried in the
  footer link row; now it is one click from anywhere.
- **Design pass on help.html**: hero banner, suggested-question chips (tap to
  ask; the wallet chip pre-fills the address pattern), avatar chat bubbles
  with a typing indicator, and accent-topped cards (cyan/red/amber). Logic
  untouched — modal, nudge, forms, and gates all as gated.
- **Index health dot ROOT-CAUSED and fixed** (in index-log too): index's
  local refreshHealthIndicator never delegated to the shared wireHealth —
  two setters fought over data-overall and the stricter legacy verdict won,
  running the dot red while the hub read 100%. Same delegation fix as
  tla-stats T5.2. One health implementation now truly everywhere.

## Agent v1.2.1 — 2026-08-20 — respectful-use nudge

The service now reports each visitor's hourly usage with every answer; the
chat shows a "questions this hour: N / 10" chip and, at question 5, posts a
one-time amber nudge: shared community budget, monthly-capped, FAQ answers
most things instantly, please keep it available for everyone. The 429 wall
message carries the same framing. Gated: usage counts, 5th-question value,
and the over-limit payload all verified.

## Agent v1.2.0 — 2026-08-20 — education-not-advice protocol + scroll-through disclaimer

- **The participation protocol** replaces the one-line no-advice rule: the
  agent may explain mechanics (slippage, take rate, amplification, epoch
  settlement, "pot empties → Votion re-optimizes" as documented system
  behavior), show the visitor their own numbers, and route to the site's
  tools (zap planner for entry/exit impact at their size, Bribe Runway, LP
  Grades, Bounty Board). It may NEVER say best/should/recommend, rank
  options for a person, size positions, or forecast outcomes — "what's the
  best way to X" gets reframed into mechanics + the tool that models it +
  "the decision is yours". Every participation-adjacent answer ends with a
  one-line not-financial-advice reminder.
- **Scroll-through disclaimer gate**: first question opens a modal the
  visitor must scroll to the end of before Accept enables — information not
  advice, data can be wrong, no relationship created, DeFi risk, privacy,
  no liability. Accepted state persists per browser; the pending question
  fires automatically after acceptance. The SERVICE independently refuses
  any request without accepted_disclaimer:true (HTTP 428), so no alternate
  client skips assent. Gated both sides.
- ⚠ OWNER ACTION: the disclaimer WORDING is a draft — have a lawyer review
  it before public launch. The mechanism is done; the text is not legal
  counsel.

## Agent v1.1.0 — 2026-08-20 — on-chain queries (real tool use)

The agent can now query the chain itself: two tools against the public LCD —
get_transaction (hash) and search_address_txs (the visitor's own address,
message.sender side, honestly labeled as such). Raw tx JSON is compacted
server-side to hash/time/memo/wasm-actions/transfers before the model sees
it; max 3 chain calls per question, 8s timeouts, node errors reported rather
than papered over. Rule 9: it investigates only on the asker's behalf —
never hunts other wallets for them. Gated on a real fixture (the owner's
lock-withdraw tx): tool round-trip, compaction (ve/withdraw + burn +
gauge/update_vote + 25 LUNA + memo preserved, raw JSON excluded), and the
round counter all verified.

## Agent v1.0.1 — 2026-08-20 — full knowledge grounding + wallet lookup

- Corpus extended to the entire project knowledge base: ecosystem docs
  (Eris/Astroport/BBL/Credia + pricing doctrine), repo catalog, all six page
  changelogs, the three spec files, and the build queue — so "how does X
  work", "when did Y change", and "does Z already exist or is it queued" all
  answer from the same sources build sessions read.
- Wallet lookup: a terra1… address in a question pulls that wallet's live
  record from the public positions/participants products; "my portfolio
  looks off" gets checked against the visitor's actual numbers. Gated
  against the real products: VP, locks brief, and the honest NOT-TRACKED
  path all verified.

## Rev 1.0 — 2026-08-20 — Help page ships (v0 live, v1 ready)

New help.html, linked from every page's shared footer:
- **FAQ** — the honest answers to the questions the data raises: why blanks
  exist, nightly rollup cadence, what grades mean, the health dot's one
  question, VP conventions, verifiability, why bribe runway matters.
- **Report an issue / Request a feature (v0)** — structured forms drafting
  prefilled GitHub issues into tla-core: page, claim, value seen, timestamp.
  Zero backend, zero cost, spam-guarded by GitHub accounts.
- **Assistant chat (v1-ready)** — the panel is live with a graceful
  "not deployed yet" state; flipping it on = deploying
  platform-crons/help-agent (Render web service, ~$0–7/mo hosting +
  ~1–2¢/question on claude-haiku-4-5, hard monthly budget cap) and pasting
  the service URL into HELP_AGENT_URL. Mock-gated end-to-end: grounding
  corpus cached, spend tracked from API usage, per-IP rate limit, every
  error message routes to the always-working report form.
- lib/site-footer.js: Help link added to LINKS on every page; help-log
  registered.

## 2026-08-21 — server v1.8.0: foundations corpus intake
- CORPUS_SOURCES +8: skeletonswap, solid-protocol, votion, phoenix-directive,
  terra-liquidity-alliance, terra-depeg-and-fork, AUDITS registry, and
  FOUNDATIONS-SOURCES index — the bot now answers protocol questions from the
  primary-source chapters (incl. Solid's first-party unaudited disclosure and
  the PD 20% self-cap) instead of pretrained memory. All under the 20K
  per-source cap; est. cost impact ~+1¢/question (owner-acknowledged).
