# Silage acres by county, 2026

State forecast split by each county's 2022 Census share; **not a county model**.

`county acres 2026 = state 2026 silage forecast (B-S6) × county share of the state's 2022 Census corn-for-silage acres`.
`lo80` and `hi80` are scaled by the same share. County values in a state add up to the state forecast.

Run: `.venv/bin/python test_models/countySilage/build_county_silage.py [--force]` (skips if the output exists).

## Inputs (already in the repo)
- `data/Quickstats Data/corn_silage_harvested_acres_county_2015_2025.csv`: NASS Quick Stats, CENSUS 2022,
  `CORN, SILAGE - ACRES HARVESTED`, domain TOTAL, county level. 2,035 counties in 48 states.
- `data/Quickstats Data/corn_silage_harvested_acres_state_2015_2025.csv`: Census 2022 state totals.
- `data/Quickstats Data/corn_grain_harvested_acres_county_2015_2025.csv`: Census 2022 corn-for-grain acres
  harvested per county (used only to split withheld acres).
- `test_models/boardExport/out/board_forecast.csv`: rows `model == "B-S6"`, `target == "silage"`.

Nothing was downloaded.

## Withheld counties ("(D)")
The Census withheld 531 of 2,035 counties to protect individual farms. For each state, the remainder
(state Census total minus published counties) is split among its withheld counties in proportion to
their 2022 corn-for-grain acres. Withheld counties with no published grain number get no share and
stay empty. If none of a state's withheld counties has a grain number, the remainder is split evenly.

| method | counties |
|---|---|
| published | 1,504 |
| by_grain | 385 |
| even | 13 |
| withheld (empty) | 133 |

## Output
`out/county_silage_2026.csv`: `fips, state, county, share_of_state, acres_2026, lo80, hi80, source_year,
method, acres_2022_census`. Shares in every state add up to 1; county sums match the state forecast
within rounding (largest gap 7 acres).

## Caveats
- The 2022 county pattern is assumed to hold in 2026. Dairy moves (new herds in TX, ID, SD) are not captured.
- Allocated counties are an estimate of where withheld acres are, not a measurement.
