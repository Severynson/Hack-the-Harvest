# B-S8: B-S6 plus a dairy and FSA correction (silage, test model)

Verdict: **not kept.** Over leave-one-year-out 2013-2024, B-S8's mean state error is 12.77%. B-S6's is 12.75%. The mean absolute US error is 2.65% for both. On 2025, scored once, B-S8 is worse: 13.40% state error against 13.14% for B-S6. Both have a +2.06% US error. Same-as-last-year scores 13.96% state error and +0.32% US error. The dairy and FSA signals have the expected signs, but they are too weak to move B-S6.

## Design (fixed before any result was seen)

- Base: B-S6 November predictions per state and year, from `test_models/boardExport/out/board_backtest.csv` (2012-2025). The 2026 base is B-S6 from `board_forecast.csv`.
- Target: `r = log(NASS silage acres / B-S6)`.
- Features. Each one is known by 15 Nov of the forecast year, and none is a same-year NASS silage number:
  - `d_cows`: log change in 1 January milk cows, year y against y-1. Source: NASS January Cattle report (`data/Quickstats Data/milk_cow_inventory_state_2000_2026.csv`). NASS published only 32 states in 2025 and 2026. For the other 17 states, the last published count is carried forward, so the change is 0.
  - `cows_per_acre`: log of (1 January milk cows / NASS final corn planted acres for y-1).
  - `fsa_loss`: FSA (failed + prevented) corn acres divided by (planted including failed + prevented), for year y. It uses the latest FSA vintage released by 15 Nov. That is the 1 Nov file, except in 2025, when FSA published no October or November file and the 2 Sep file is used. The 2026 value uses the 5 Nov file.
  - `fsa_silage`: log of FSA corn silage acres (intended use Silage, called "Forage" before 2019) in y against the same-month vintage of y-1. It uses Nov/Nov, except Sep/Sep for 2025 and 2026. It is set to 0 where y-1 has fewer than 2,000 acres, and clipped to ±0.7. In 2012 it is 0 because the 2011 workbook's intended-use column is unreadable.
- Model: weighted ridge on standardised features. Weights are last year's NASS silage acres. There is no intercept: the correction averages zero over the training years, so it cannot learn B-S6's average bias. The penalty is lambda = number of training rows (strong shrinkage), and the correction is capped at ±25%. Missing feature values are set to the training mean.
- Evaluation: leave one year out over 2012-2024, with the headline on 2013-2024. Errors come from `board.sources.errors_from_predictions`. The keep rule is that B-S8's state error must beat B-S6's on both 2013-2024 and 2012-2024. 2025 uses a model trained on 2012-2024 and was scored once. The 2026 forecast uses a model trained on 2012-2025.
- RMA was not used. `test_models/manrajModel` already found that the change in RMA insured silage acres has a 0.03 correlation with the change in NASS silage acres. RMA covers less than a fifth of silage acres. FSA's file is wider and comes in dated vintages, while the RMA files are today's vintage only.

## Results

| | B-S6 | B-S8 |
|---|---|---|
| LOYO 2013-2024 mean state error | 12.75% | 12.77% |
| LOYO 2013-2024 mean abs US error | 2.65% | 2.65% |
| LOYO 2012-2024 mean state error | 13.23% | 13.27% |
| LOYO 2012-2024 mean abs US error | 3.56% | 3.57% |
| 2025 state error / US error | 13.14% / +2.06% | 13.40% / +2.06% |

By year, B-S8 is better in 6 of 12 years (2014, 2015, 2017, 2021, 2022, 2023) and worse in the other 6 (`out/errors_by_year.csv`).

A sensitivity check was run after the result. It was not used to choose anything. With less shrinkage, B-S8 does worse: LOYO 2013-2024 state error is 12.86% with OLS and 12.84% with lambda x 0.1, and the 2025 state error is 13.63% and 13.60%. The signals are weak, not over-shrunk.

## Coefficients (fit on 2012-2024; standardised, then per unit)

The sign was the same in all 13 leave-one-year-out fits. The weighted correlation with r is in brackets.

- `d_cows` +0.0044 per SD (+0.109 per log unit) [+0.05]: a growing herd means more silage than B-S6's smoothed level, because silage follows feed demand.
- `cows_per_acre` -0.0082 per SD [-0.09]: in dairy-dense states B-S6 runs slightly high. A likely reason, not tested: silage there is already near the herd's needs, so it does not rise with drought or trend the way B-S6 assumes.
- `fsa_loss` +0.0040 per SD (+0.073 per unit share) [+0.04]: more failed or prevented corn means slightly more chopping than B-S6's yield-shortfall term already captures.
- `fsa_silage` +0.0074 per SD (+0.045 per log unit) [+0.08]: FSA's declared silage acres move in the same direction as NASS's. FSA covers about half of NASS silage, so the link is weak.

These effects are 1% or less of acres per standard deviation. That is why B-S8 tracks B-S6 so closely.

## 2026 forecast

The inputs exist: 1 January 2026 cows for 32 states and the FSA 5 Nov 2026 and 1 Sep 2026 files. `out/board_forecast.csv` has 48 states plus a US row. The B-S8 US total is 6,257,346 acres, against a B-S6 state sum of 6,259,400. lo80 and hi80 are B-S6's intervals multiplied by the same correction factor; they were not re-estimated. The US interval is B-S6's US interval scaled by the ratio of the B-S8 total to the B-S6 total.

## Files

- `extract_fsa.py`: reduces the raw FSA workbooks to `data/fsa_corn_state.csv`: corn planted (including failed), failed, prevented and silage acres per state, year and vintage. Run it with `python -I` on a folder outside the repo.
- `build.py`: builds the features, runs LOYO, scores 2025 and writes `out/`. Run `.venv/bin/python test_models/silageDairy/build.py`.
- `catalog_entry.json`: the proposed `board/catalog.json` entry (not applied).
- `out/board_backtest.csv`: B-S8 rows for 2012-2024 (LOYO) and 2025 (trained on 2012-2024), asof nov.
- `out/board_forecast.csv`, `out/board_models.json`: board files.
- `out/features.csv`, `out/results.json`, `out/errors_by_year.csv`: features per state and year, the summary, and errors per year.
- `openpyxl` was installed into `.venv` to read the FSA workbooks.

## Data

Data already in the repo: `data/Quickstats Data/milk_cow_inventory_state_2000_2026.csv` (NASS, 1 January milk cows, 2000-2026) and `data/Quickstats Data/corn_planted_acres_state_2000_2026.csv` (NASS, final planted acres).

FSA Crop Acreage Data was downloaded on 2026-12-15 from https://www.fsa.usda.gov/tools/informational/freedom-information-act-foia/electronic-reading-room/frequently-requested/crop-acreage-data. FSA rejects default agents, so a browser User-Agent is needed. The raw zips are 15-24 MB each and were not committed. Only the derived `data/fsa_corn_state.csv` is in git (61 KB, sha256 `e0df8faae4ab6062064dceab9158c36e296377ad1faa851d0e386913b0a94f39`).

The 2011 November detail file (`2011_fsa_acres_det_nov2011.zip`) was downloaded but dropped. Its intended-use column holds codes that do not match the documented layout: 16.9M "FG" acres of corn.

| vintage | URL | bytes | sha256 |
|---|---|---|---|
| y2012_nov | https://www.fsa.usda.gov/sites/default/files/documents/2012_fsa_acres_nov_2012.zip | 22611161 | `407c4500c7a1839122d27bbcc431efe4718fcc79a894b20e70ab9b000191d285` |
| y2013_nov | https://www.fsa.usda.gov/sites/default/files/documents/2013_fsa_acres_nov_2013.zip | 19741043 | `19cdcde01ea5d00b72cf8ca470c35f5edbff1f7d24078016f6a766d48f09df4e` |
| y2014_nov | https://www.fsa.usda.gov/sites/default/files/documents/2014_fsa_acres_nov2014.zip | 19522761 | `015d2e540d771b4fb0d0e55950f06fc5a06c18c57333f0925d69957b4dbd38e4` |
| y2015_nov | https://www.fsa.usda.gov/sites/default/files/documents/2015_fsa_acres_11022015.zip | 21750361 | `717a9180711c580d97e9967daf489b13e8dc6e5f202c6b32bcc69fd5c5798dae` |
| y2016_nov | https://www.fsa.usda.gov/sites/default/files/documents/2016_fsa_acres_nov2016_dd36.zip | 21572855 | `38dc1a1b84c9f5f1b25d326eab16d8a411e4c6420d9ebe66d2d0fbfa3a9ed0e7` |
| y2017_nov | https://www.fsa.usda.gov/sites/default/files/documents/2017_fsa_acres_nov2017gru14.zip | 22818441 | `e1d198f246bf529993f5c953e4ca59adbed4b9fe5b824f4d425ccea7ad6f90ec` |
| y2018_nov | https://www.fsa.usda.gov/sites/default/files/documents/2018_fsa_acres_Nov_2018_grufs%21.zip | 19115539 | `bdf7c1d7acf9643b9a7f2ed51336b2c76ab80a58563f57b7340e7d9ea1a68c5b` |
| y2019_nov | https://www.fsa.usda.gov/sites/default/files/documents/2019_fsa_acres_nov_2019_ohnot.ZIP | 22153531 | `35467143c4c13d87262c4cb440566417a54e7d402dac960c60fa1e0b999a3685` |
| y2020_nov | https://www.fsa.usda.gov/sites/default/files/documents/2020_FSA_Acres_web_as_of_110220-vkfNG6.zip | 22184303 | `3429f3ed82a07f07d1f7e17ec78c50a7e340f18df5a004be45620bb8d2062f90` |
| y2021_nov | https://www.fsa.usda.gov/sites/default/files/documents/2021_fsa_acres_web_as_of_110921.zip | 21577478 | `656d6dafb554909031cfdb4b6bb11c085022b0304b8776217dd5f355e5db803a` |
| y2022_nov | https://www.fsa.usda.gov/sites/default/files/documents/NEBP1OybFfUr83utFEB2.zip | 21443286 | `0150f01f4873d572bfda3f7385f6ad0be4b0b2c4204e4c8f965603267e18ebff` |
| y2023_nov | https://www.fsa.usda.gov/sites/default/files/documents/XoNdctf9jmvWFGY.zip | 21591624 | `6d6ba06ade58062b8d28cb972bd9779d24b4ced48eaf29286c99aa258920e5d9` |
| y2024_nov | https://www.fsa.usda.gov/sites/default/files/2024-11/kmWMJUc631qPEbuuKeWH.zip | 21051273 | `1f90c4b02354c7efb100575f2cdadccc75bacc516b7a8d588032fd858d7cf9bc` |
| y2024_sep | https://www.fsa.usda.gov/sites/default/files/documents/ZarlPtaEjGLZ.zip | 21232021 | `1669f22fc4bbbf97c0344e55d24477d3547255c6a7792b8f22d39f38daee17a2` |
| y2025_sep | https://www.fsa.usda.gov/sites/default/files/2025-09/AwCPYHfbDXJx.zip | 21747164 | `9a70366c6b4540d6aa75d41691d6aa117719838968586e9551cbcb7ea3a047b5` |
| y2026_sep | https://www.fsa.usda.gov/sites/default/files/2026-09/06OAypAHYasf.zip | 24307767 | `4c32739342acbc76f604b239a7ce602545a87fd1777e221da750e7a22831950a` |
| y2026_nov | https://www.fsa.usda.gov/sites/default/files/2026-11/Wrcdk92KC1587MaHom35213.zip | 23760260 | `48d9af3df37b7f8f108afeaa7eca0c1bf0373a2a1abb8cd29fd587c4ffc69cf6` |
