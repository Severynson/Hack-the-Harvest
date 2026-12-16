# silageRecon: B-S7

B-S6's silage state split scaled to one national total (silage twin of grain's A-G9).
Run: `.venv/bin/python test_models/silageRecon/recon.py` (reads `test_models/boardExport/out/` and
`data/Quickstats Data/corn_silage_harvested_acres_state_2000_2026.csv`).

Three national totals, fixed before any result: (a) last year's NASS US total, (b) mean of the last 3,
(c) sqrt(B-S6 US total x last year's NASS US total). Only earlier years' NASS finals are used.
Selection on 2012-2024 (asof nov): lowest rank sum of mean state error and mean |US error|.

| 2012-2024             | mean state error % | mean abs US error % |
|-----------------------|-------------------:|--------------------:|
| B-S6 (no reconcile)   | 13.23 | 3.56 |
| a last year           | 14.19 | 5.76 |
| b mean of 3           | 13.95 | 4.80 |
| c geometric blend     | 13.44 | 4.44 |

Chosen: c. All three are worse than plain B-S6 on 2012-2024.
2025 (scored once): B-S7 13.10% state, +1.19% US; B-S6 13.14%, +2.06%.
2026: B-S6 states x 0.9942 (US 6,259,400 -> 6,223,095); lo80/hi80 scaled by the same factor, so the
bands are B-S6's bands moved, not re-estimated.
Full table: `out/variants.csv`.
