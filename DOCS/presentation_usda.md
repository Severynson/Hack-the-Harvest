# Kernel | USDA NASS briefing for two speakers

| Speaker | Slides | Time | Topic |
|---|---|---|---|
| 1 | 1–6 | 0:00–2:28 | Grain and silage forecasts, accuracy and uncertainty |
| 2 | 7–11 | 2:28–4:55 | Model choices, drought, the field demonstration and closing |

## Before the talk

1. Open the [standalone board](https://rakd23-kernel-board.hf.space/) or `board/kernel_board_snapshot.html`. Select **Briefing mode** and press **N**. Keep the timer on the laptop and the main window on the projector. On the [embedded Space](https://huggingface.co/spaces/rakd23/kernel-board), **N** opens the corresponding page of the [printable guide](../board/briefing-guide.pdf).
2. Use the arrows or Next to move. The timestamps below run from the beginning of the talk. Read the paragraphs aloud. The italic lines are directions. Save the shaded equation explanations in the PDF for questions.
3. Speaker 1 advances to slide 7 after the question at 2:28. Speaker 2 answers and takes the controls. Use the saved fields during the timed talk. The optional live check needs internet and may take longer than the slide.
4. If an updated export changes a number, use the live notes. This transcript reflects the December 16, 2026 export.

## Speaker 1 · The forecast and the evidence

### 1. Kernel · 0:00–0:20

*Start with the US silage map. Pause after the question.*

How much corn will farmers harvest for grain, and how much will they chop for silage to feed livestock? We’re Team Kernel. We estimate both on November 15, about two months before USDA publishes its January totals.

### 2. Your ask · 0:20–0:45

*Read the quote. Point to Iowa on the map.*

Take Iowa. Last year, farmers harvested 13.15 million acres for grain and chopped 250,000 for silage. USDA needs both numbers for each state and the nation. Can we deliver them early, show our uncertainty and check the harvest from space?

### 3. 2026 · 0:45–1:13

*Read the two US totals, then point to the formulas below.*

For 2026, we forecast 88.75 million acres of grain and 6.26 million acres of silage. A-G9 multiplies reported grain acres by a historical correction. B-S6 starts with recent silage acreage and adds what farmers might chop because of drought. How close were we last year?

### 4. Graded 2025 · 1:13–1:43

*Compare the outlined states. Red means high and blue means low.*

We kept 2025 out of training. Our US grain forecast was 0.9% low and silage was 2.1% high. Repeating last year came closer on the US silage total. But Iowa was 100,300 high and Wisconsin 98,000 low. Those errors almost cancel. Counting both misses, we cut state error from 14.0% to 13.1%.

### 5. Every year · 1:43–2:08

*Trace the gold and gray lines. Lower means less error.*

Gold is Kernel. Gray repeats last year’s acreage. Across 2013–2024, grain beat that baseline in 12 of 12 years. Silage beat it in 11 of 12. The harder question is how wide a range we need around each forecast.

### 6. Ranges · 2:08–2:28

*Point to Iowa. Ask the last question, then pass to Speaker 2.*

Our ranges aim to cover four out of five outcomes. In 2025, they covered 36 of 41 grain states and 40 of 48 silage states. Iowa’s silage total fell below its range. Why is silage harder to predict?

**Handoff at 2:28**

*Advance to slide 7 and pause for Speaker 2.*

## Speaker 2 · The harvest decision and the field test

*Listen for “Why is silage harder to predict?” Start as slide 7 appears.*

### 7. Why / why not · 2:28–3:00

*Take over on slide 7. Answer the question and point to the blue states.*

Because a farmer can change plans. Corn planted for grain can become silage if drought hits. Waiting until November helped grain more than silage. We tried adding dairy and farm reports in B-S8 and adjusting the national total in B-S7. B-S8 helped in the blue states, but both alternatives raised overall state error slightly. We kept B-S6.

### 8. Weather · 3:00–3:24

*Point to Illinois, then give the national increase.*

What if we replayed the 2012 drought on today’s acres? When yield falls more than 10% below trend, we estimate how much extra corn farmers might chop. Illinois alone adds about 169,000 acres. Nationally, we add about 670,000 silage acres. Can we see that harvest decision from space?

### 9. From space · 3:24–4:00

*Show Field 280, then click Field 24. Run the live check only if time permits.*

Here’s one USDA research farm in Beltsville, Maryland. We checked 34 fields across 44 field-seasons. The gold outline marks Field 280. Its greenness dropped in 11 days. That’s under 17.5 days, a sign it was chopped green for silage. Field 24 faded over 26 days as grain dried. USDA confirms both. We got 42 of 44 right. Would the same rule work elsewhere?

**Optional live check**

*Any field in the US (live) → paste 39.02840, -76.88785 → Set pin → Season 2021 → Check this field. The live check samples a 45 m radius. Compare its drop time with the whole field. If the archive is slow, return to USDA test fields → 2021 → Field 280.*

“We’re checking a 45 m radius inside Field 280. The whole field took 11 days.”

*Read the live result when it appears. The rehearsal sample took 10 days and also indicated silage.*

### 10. Traps · 4:00–4:27

*Move from Maryland to the two outlined states. Read their dates.*

Timing is the challenge. Half the silage harvest typically happens by Aug 25 in North Carolina and Oct 8 in Massachusetts. We start each field’s clock at its own peak and measure the drop against its own range. We learned the cutoff in Quebec and tested it in Maryland. We still need evidence from more regions.

### 11. $100M? · 4:27–4:55

*Pause on the final question. Click Finish after the closing line.*

So where would we put our money? Grain. For silage, we’d report the range and keep watching the harvest. Our next test is whether field observations reduce state errors across regions. For now, the satellite check stays separate from both acreage forecasts. Thank you.

## If something goes wrong

- **The page is slow or blank:** switch to `board/kernel_board_snapshot.html`. It has the same 11 steps.
- **The field card is slow on step 9:** say the line anyway, then press → to move on. The tiles carry the numbers.
- **You are more than 20 seconds behind at step 6:** on step 8, say only the first and last sentences.
- **The notes window doesn't open:** allow pop-ups for the page, or read this file from your phone.

## Questions to expect, with straight answers

**Does the grain number depend on NASS?**
- It uses no NASS forecast for the current year.
- It uses NASS history: each state's past ratio of NASS final to FSA certified acres.
- The silage model uses NASS's in-season yield forecast to size drought chopping.

**Why do the 2026 ranges look narrow?**
- The 2026 ranges come from each state's past misses.
- The ×1.45 widening behind the 2025 ranges has not been applied to them yet. The card says so.
- The earlier backtest covered 81.1% of grain and 81.6% of silage state-years. In 2025 the counts were 36 of 41 and 40 of 48.

**Silage is 13% off by state. Is that useful?**
- At the national level, yes: +2.1% in 2025.
- By state, it beats "same as last year" in 11 of the 12 shared years from 2013 through 2024.
- That gap is why we built the field signal.
- Our research note `DOCS/research/gap_fsa_ratio_baseline_2026.md` estimates that knowing, by state, which planted acres were not harvested for grain would cut silage error to 8.9% (2020–2025).

**How far does 42 of 44 go?**
- Those are labels from one USDA research farm in Maryland.
- The rule was learned on Quebec fields, so Maryland is a test in another country and on another soil.
- The team has previously examined these 44 field-seasons from 34 distinct fields.
- Adding public EU maize declarations as extra training lifted a separate field classifier from 37 to 41 of 44. With only 44 field-seasons, that gain is within the noise (`test_models/euMaize/results.md`).
- It is not a national accuracy number.

**Can you add up field calls to get acres?**
- Not directly: rare classes and classifier error bias a raw sum.
- The plan is to sample fields within each state and use the sampled share as a ratio estimate on planted acres.

**How early can you do this?**
- The state models were replayed from September 15. By state, grain was 2.2% off on Sep 15 and 1.9% on Nov 15; silage was 13.4% and 13.2%.
- A field can be called once its drop is seen, which happens at harvest.

**What would it cost NASS to run?**
- All inputs are public: FSA, NASS Quick Stats, NOAA, Drought Monitor, Sentinel-2.
- The board and the models run on one laptop.
- The field check reads only a small window around each field from Sentinel-2.

## Where each number comes from

| Number | Source |
|---|---|
| 2026 forecasts and ranges | `test_models/boardExport/out/` (A-G9, B-S6), served by `/api/board` |
| 2025 grades, years, lead times, ranges | `board/scorecard.py` → `/api/scorecard` (`test_models/intervals2025/out/`) |
| B-S7, B-S8 comparisons | `test_models/silageRecon/`, `test_models/silageDairy/` |
| 42 of 44, 17.5 days | `board/fields_md.json`, `board/fieldrule.py` |
| Drought what-if | `board/drought.py` → `/api/drought` |
| Harvest dates, milk cows, county silage | `board/extras.py` → `/api/extras` |
| "Within 3%", the quote, the traps | USDA rep Q&A, `DOCS/research/usda_reps_qa.md` |
