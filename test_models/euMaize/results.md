# Does adding EU maize declarations improve the field classifier on Maryland?

Exploration only. Code: `test_models/euMaize/scripts/`. Raw outputs: `test_models/euMaize/out/`. Data sources and licenses: `SOURCES.md`.

## Caveat: Maryland is not an untouched holdout
The team has already inspected the 44 Maryland field-years (34 fields, 12 silage), both while building the model and in earlier reports. The "phys6" feature list came from another team, which also tuned against this same Maryland set. This table scores 10 configurations on those 44 rows. A good score on one configuration may be partly selection luck.

With n = 44, the 95% Wilson interval is wide:
- 37/44 = 0.84, interval [0.71, 0.92].
- 41/44 = 0.93, interval [0.82, 0.98].
- 43/44 = 0.98, interval [0.88, 1.00].

All differences below fall inside each other's intervals.

## Setup
- **Features:** `kernelag.s2_series` pulled the Sentinel-2 series from Planetary Computer L2A, unchanged (20 m, 20 m inner buffer, SCL mask). Features come from `kernelag.features.build_features`, also unchanged.
- **Model:** `kernelag.field_model.make_model` (median impute, standardize, `LogisticRegression(class_weight="balanced", C=0.5)`). Threshold 0.5. Nothing was tuned.
- **Scoring:** `field_model.scores`. Unassessable rows count as grain, but every row was assessable. F1 and balanced accuracy were added.
- **kernel6:** `field_model.MODEL_FEATURES`. These are max_drop, max_drop_rate, fade_days, green_at_cut, ndmi_before_cut and ndti_post.
- **phys6:** the other team's list, mapped to our features:
  - ndmi_before_cut (moisture before cut)
  - green_at_cut (green as share of peak)
  - max_drop_rate (browning rate)
  - drydown_days (dry-down length)
  - peak_to_cut = cut_doy - peak_doy (days from peak to cut)
  - ndti_post (residue after)
- **Training sources** (all parcels are at least 2 ha):
  - Quebec 2023 FADQ: 318 parcels, 138 silage. These are the existing labels.
  - Netherlands 2025 BRP: 750 parcels, 464 silage, from 8 cells of 10 km that are densest in grain maize.
  - Austria 2024 INVEKOS, Innviertel: 800 parcels, 400 silage.
  - EU total: 1,550 parcels, 864 silage.

## Maryland results (44 field-years, 12 silage)

| features | training | n train | accuracy | silage P | silage R | silage F1 | bal. acc | TP/FP/FN/TN |
|---|---|---|---|---|---|---|---|---|
| kernel6 | (a) Quebec only | 318 (QC 318) | 0.841 | 0.667 | 0.833 | 0.741 | 0.839 | 10/5/2/27 |
| kernel6 | (b) EU only | 1550 (NL 750, AT 800) | **0.955** | 1.000 | 0.833 | 0.909 | 0.916 | 10/0/2/32 |
| kernel6 | (c) Quebec + EU | 1868 | 0.932 | 0.909 | 0.833 | 0.869 | 0.901 | 10/1/2/31 |
| kernel6 | NL only | 750 | 0.886 | 1.000 | 0.583 | 0.737 | 0.791 | 7/0/5/32 |
| kernel6 | AT only | 800 | 0.909 | 0.833 | 0.833 | 0.833 | 0.885 | 10/2/2/30 |
| phys6 | (a) Quebec only | 318 | **0.977** | 1.000 | 0.917 | 0.957 | 0.959 | 11/0/1/32 |
| phys6 | (b) EU only | 1550 | 0.886 | 0.818 | 0.750 | 0.783 | 0.844 | 9/2/3/30 |
| phys6 | (c) Quebec + EU | 1868 | 0.932 | 0.909 | 0.833 | 0.869 | 0.901 | 10/1/2/31 |
| phys6 | NL only | 750 | 0.818 | 0.750 | 0.500 | 0.600 | 0.719 | 6/2/6/30 |
| phys6 | AT only | 800 | 0.795 | 0.600 | 0.750 | 0.667 | 0.781 | 9/6/3/26 |

- Run (a) with kernel6 reproduces the production `field_eval` exactly: 0.841, P 0.667, R 0.833 and F1 0.741.

## In-source check (5-fold GroupKFold on 2 km blocks, inside each training source)

| features | source | accuracy | silage P | silage R | bal. acc |
|---|---|---|---|---|---|
| kernel6 | Netherlands 2025 | 0.723 | 0.792 | 0.748 | 0.715 |
| kernel6 | Austria 2024 | 0.802 | 0.848 | 0.738 | 0.803 |
| kernel6 | Quebec 2023 | 0.704 | 0.647 | 0.703 | 0.704 |
| phys6 | Netherlands 2025 | 0.689 | 0.752 | 0.744 | 0.672 |
| phys6 | Austria 2024 | 0.792 | 0.834 | 0.730 | 0.792 |
| phys6 | Quebec 2023 | 0.604 | 0.533 | 0.696 | 0.615 |

## Reading
1. **Primary comparison, decided before looking: kernel6 run (a) against run (c).** Adding EU parcels moves Maryland from 37/44 to 41/44 (c), or to 42/44 with EU data only (b).
   - Every gain is in false positives: FP falls from 5 to 1 or 0. Recall stays at 10/12.
   - EU-only kernel6 scores 42/44, the same as the other team's reported result.
   - The direction is consistent, but the gain is within the n = 44 noise.
2. **The feature set matters as much as the data.** phys6 trained on Quebec alone scores 43/44.
   - Yet phys6 is worse than kernel6 in every in-source check, including Quebec at 0.60 against 0.70.
   - phys6 is also worse on Maryland when trained on EU data.
   - So the 43/44 looks like a lucky fit to Maryland, not a better feature set. Do not adopt it on this evidence.
3. **Maryland is easier than the training regions.** In-source accuracy is only 0.70 to 0.80, but Maryland reaches 0.84 to 0.98.
   - The Maryland research-farm fields separate cleanly. Silage has median max_drop 0.55 and drydown 8.5 days; grain has 0.20 and 20 days.
   - Declared commercial parcels overlap far more, for example the NL silage drydown median is 20 days.
   - Expect weaker results on real US commercial fields than the Maryland numbers suggest.
4. **Source differences:**
   - Austria is closest to Maryland: silage drops harder and earlier, and moisture before cut is higher.
   - NL alone loses silage recall (7/12). NL silage is often cut late and looks grain-like, and its residue after cut (median ndti_post 0.05) differs from the other regions.
   - Quebec has a median drydown of 0 days for both classes, which suggests few clear looks before the cut.
5. **Recommendation:** use kernel6 trained on Quebec + EU (run c) as the more defensible training set, because it is more diverse and does not depend on Maryland-tuned features. Quote it as about 0.93 on Maryland, with interval [0.82, 0.98] and the holdout caveat above.
   - The next test should be a cleaner holdout: train on NL + QC and test on AT, and the other pairings, using leave-one-region-out.
   - More years would also help: the AT API holds 2015 to 2026.

## Reproduce
```
# from repo root
export KERNEL_DATA_DIR=$PWD/test_models/euMaize/data/kdata KERNEL_NO_MANIFEST=1
cd test_models/euMaize/data && ../../../.venv/bin/python -I ../scripts/build_nl.py nl_brp_2025_raw nl_fields_2025.parquet 8 && cd -
cd test_models/euMaize/data/at_invekos_2024_raw && for n in KÖRNERMAIS SILOMAIS; do ../../../../.venv/bin/python -I ../../scripts/fetch_at.py i009501:invekos_schlaege_2024_2_polygon $n 13.35,48.12,13.65,48.32 ${n:0:4}.json; done; cd -
cd test_models/euMaize/data && ../../../.venv/bin/python -I ../scripts/build_at.py at_invekos_2024_raw at_fields_2024.parquet 400 && cd -
.venv/bin/python -m kernelag.s2_series --fields test_models/euMaize/data/nl_fields_2025.parquet --cells 0 --parallel 4
.venv/bin/python -m kernelag.s2_series --fields test_models/euMaize/data/at_fields_2024.parquet --cells 0 --parallel 4
unset KERNEL_DATA_DIR; PYTHONPATH=$PWD .venv/bin/python test_models/euMaize/scripts/experiment.py
```

The NL raw grain pages (`korrel_*.json`) were fetched with curl from the PDOK WFS, filtering on gewascode 316 with `count=1000` and `startIndex` 0 to 3000 (see `SOURCES.md`). The NL pull took about 25 min and the AT pull about 14 min on a laptop. Each pull ran 4 cells in parallel.
