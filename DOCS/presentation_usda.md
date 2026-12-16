# Kernel: five-minute presentation to USDA NASS

The talk runs on the model board's **Briefing mode**: 11 steps on the live map, one per USDA ask.
What you say below matches the speaker notes the board shows when you press **N**.
Numbers are from the board's data as of 2026-12-16. If the board shows a different number, say the board's number.

Scoring rubric (25 points): Technical quality 20%, Innovation 20%, Feasibility 20%, Presentation 40%.
Each step lists the criterion it serves.

## Before you go on (2 minutes)

1. Open https://huggingface.co/spaces/rakd23/kernel-board and hard-refresh it (Cmd+Shift+R).
   - If the Wi-Fi is bad, open `board/kernel_board_snapshot.html` from your laptop instead.
   - Everything works offline except the live "Any field in the US" check.
2. Click **Briefing** in the header. The board goes full screen on step 1.
3. Press **N**. The speaker-notes window opens with the script, the next step and a clock.
   - Drag it to your laptop screen.
   - Put the main window on the projector.
4. Advance with **→**, **Space** or a clicker. From either window you can also use:
   - **←** to go back.
   - **1–9** and **0** to jump to a step.
   - **Esc** to leave.
5. Check the clock in the notes window. It reads `0:00 / 5:00`. "behind" turns red when you run long.

## The script

Times are cumulative. **Do** is what you click; **Say** is what you say.

### 1. Kernel (0:00–0:20) · Presentation
- **Screen:** title card, team names, 2026 silage map.
- **Say:** "Good morning. We are Team Kernel. USDA asked one question: how many acres of corn will be harvested for grain, how many chopped for silage, and can you tell us before NASS publishes in January? Here is our answer, on a live map."

### 2. Your ask (0:20–0:45) · Presentation
- **Screen:** your own quote, "I just need effectively two numbers…", and the five asks.
- **Say:** "At the Q and A you told us five things:
  - two numbers, for the US and for each state;
  - earlier is better;
  - how confident are you;
  - explain why you can or can't;
  - and one more signal with a consistent bias, ideally from data NASS doesn't use yet.

  Each of the next screens answers one of these."

### 3. 2026 (0:45–1:13) · Technical quality
- **Screen:** grain 88.75M, range 87.28M–90.24M. Silage 6.26M, range 6.10M–6.66M. 48 states, plus 2,035 counties for silage.
- **Do:** optional: click Wisconsin or California to open its numbers, then close it.
- **Say:** "This is the deliverable. For 2026: 88.75 million acres of corn for grain, 6.26 million for silage, with an 80 percent range on each, for every state. Grain starts from FSA's certified acres, scaled by each state's usual ratio to NASS. Silage starts from each state's recent level, plus chopping when drought hits. No NASS acreage forecast goes in."

### 4. Graded 2025 (1:13–1:43) · Technical quality
- **Screen:** four tiles.
  - Grain: US −0.9%; by state 1.6%, against 9.2% for "same as last year".
  - Silage: US +2.1%; by state 13.1%, against 14.0%.
- **Say:** "We held 2025 out and scored it once against NASS's final.
  - Grain: the US total was off by 0.9%. State by state it was 1.6%, against 9.2% if you just copy last year.
  - Silage: the US total was off by 2.1%. By state, 13.1% against 14.0%.

  To be straight with you: on the silage US total, copying last year did better this year, +0.3%. The next screen shows why one year isn't the test."
- **Why say it:** the reps value honesty about bias. Stating the weak number first makes it a strength.

### 5. Every year (1:43–2:08) · Technical quality
- **Screen:** two charts of each year since 2013. Gold is us, gray dashes are "same as last year". Grain won 13 of 13 years, silage 12 of 13.
- **Do:** point at the gold line sitting under the gray one.
- **Say:** "Every year back to 2013 was replayed as of November 15, using only what was known then. Gold is us, gray is copying last year. Grain beat last year in 13 of 13 years. Silage beat it in 12 of 13. The bias is small and stable, which is what you said you need from one more signal."

### 6. Ranges (2:08–2:28) · Technical quality
- **Screen:** NASS 2025 fell inside our range in 36 of 41 grain states and 40 of 48 silage states. The backtest rates were 81.1% and 81.6%.
- **Say:** "You asked how confident we are. An 80 percent range should miss about one state in five. In 2025, NASS's final fell inside our grain range in 36 of 41 states and our silage range in 40 of 48. The widening was fixed before we looked at 2025."

### 7. Why / why not (2:28–3:00) · Feasibility
- **Screen:** three fixes we tried, each a negative result.
  - Forecast later: silage 13.4% → 13.2%.
  - Add dairy and FSA data (B-S8): 13.2% → 13.3%.
  - Pin states to a national total (B-S7): 13.2% → 13.4%.
- **Say:** "You asked us to explain why we can or can't. Grain we can: the acres are on paper by early fall, and each month sharpens the number. Silage we can't yet, and we tested three fixes: forecasting later, the dairy and FSA data you pointed us to, and a national total. None moved it. The choice to chop is made in the field, at harvest. So the missing signal is the harvest itself."
- **Why say it:** the reps called "explain why you can't" "an important component". This is that step; don't rush it.

### 8. Weather (3:00–3:24) · Innovation
- **Screen:** the what-if drought map. If 2012 repeats, 670k more acres go to silage (US silage 6.26M → 6.93M). Milk cows, 2022 Census: 9.3M.
- **Say:** "You warned us not to look at the satellite alone. Weather is already in the model. When drought cuts the yield, growers near dairies chop the crop instead of waiting for grain. If 2012's drought came back this year, our model moves about 670 thousand acres from grain to silage, and you can see which states carry it."

### 9. From space (3:24–4:00) · Innovation
- **Screen:** the field card opens with USDA's Maryland test fields: 42 of 44 right, cut-off under 17.5 days.
- **Do:** click a field marked "silage ✓" in the list and point at the cliff in its greenness curve.
  - Only if you are well ahead of time: open "Any field in the US (live)" and click a corn field. It takes about 20–60 seconds.
- **Say:** "This is the new signal. NASS uses greenness for yield, not for how corn is harvested. Chopping takes a field from green to bare in days; grain fades over weeks. One rule, under 17.5 days means silage, learned in Quebec, called 42 of 44 of USDA's Maryland fields right. It first checks USDA's Cropland Data Layer, so it only reads corn. These are proxy labels from one farm, and field calls don't feed the state numbers yet: that's the next step."

### 10. Traps (4:00–4:27) · Feasibility
- **Screen:** the five traps USDA named, each with our answer. The map shows when half of each state's silage is chopped.
- **Say:** "You named five traps.
  - Harvest calendars: half the silage is chopped by Aug 25 in North Carolina and Oct 8 in Massachusetts, so each field is read from its own peak.
  - Soil colour: each field is measured against itself.
  - Clouds are dropped pixel by pixel.
  - Weather and admin data go in first.
  - And it was trained in one country and tested in another."

### 11. $100M? (4:27–4:55) · Presentation
- **Screen:** "Grain: yes. Silage: not yet, and we know the next step." The 2026 county silage map.
- **Say:** "You asked: would we bet 100 million dollars on it? On grain, yes: it beats last year every year and lands inside the 3% NASS's own forecast usually hits, two months early. On silage, not yet, and we've shown you why. The next step is rolling the field-by-field harvest read into the state numbers. It's all open, on public data. Pick any county to see its 2026 silage estimate. Thank you."
- **Do:** stop on this screen for questions. Don't press Finish.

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
- The 2025 test shows it works: 81.1% of grain and 81.6% of silage state-years fell inside in the backtest.

**Silage is 13% off by state. Is that useful?**
- At the national level, yes: +2.1% in 2025.
- By state, it beats "same as last year" in 12 of 13 years, but not by much.
- That gap is why we built the field signal.
- Our research note `DOCS/research/gap_fsa_ratio_baseline_2026.md` estimates that knowing, by state, which planted acres were not harvested for grain would cut silage error to 8.9% (2020–2025).

**How far does 42 of 44 go?**
- Those are labels from one USDA research farm in Maryland.
- The rule was learned on Quebec fields, so Maryland is a test in another country and on another soil.
- The team has looked at these 44 fields before, so they are not an untouched holdout.
- Adding public EU maize declarations as extra training lifted a separate field classifier from 37 to 41 of 44. With only 44 fields, that gain is within the noise (`test_models/euMaize/results.md`).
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
