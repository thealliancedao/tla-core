# social-board

The published output of the Terra social board: `public/` — the public board (`index.html`), the Method page
(`method.html`), and `data/` (manifest with per-group content hashes, the dataset without message text, coverage,
the edits/deletions ledger as counts, overrides/exclusions, the last run log). Served at https://theadao.com/social/.

Every build is a dated commit to this folder by the nightly job. The code that produces it lives in
https://github.com/thealliancedao/platform-crons/tree/main/social-board — read the Method page first.
