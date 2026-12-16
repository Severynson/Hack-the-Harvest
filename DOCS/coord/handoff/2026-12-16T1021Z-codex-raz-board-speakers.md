# Two presenters for the five-minute briefing
Speaker 1 runs slides 1–6 and asks why silage is harder to predict. Speaker 2 answers at 2:28 and takes slides 7–11 through 4:55. The timing and handoff appear in the notes, DOCS/presentation_usda.md, the PDF and offline board. Use the saved fields in the timed talk. Live lookup latency varies.

Run `PROJ_NETWORK=OFF .venv/bin/python board/export_static.py` followed by `PROJ_NETWORK=OFF .venv/bin/python -m pytest -q tests`. The 60 tests passed. Verify the presenter window with N in the standalone dashboard, then advance from slide 6 to slide 7. Hosted updates use the existing raz/board-edits automatic pull. Maintain PDF and transcript in sync with board/story.js.
