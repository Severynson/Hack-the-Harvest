# Kernel presenter guide
The header opens board/briefing-guide.pdf. Press N in Briefing mode to follow the current slide with a cue, talk track and optional equation walkthrough. The 11 scripts and 15 equations live in board/story.js. The PDF captures the current results, so check it against the notes again when models change. The map opens the live picker directly. Slide 9 starts with the labeled field before the live check.

Run `PROJ_NETWORK=OFF .venv/bin/python board/export_static.py` to embed the PDF, then `PROJ_NETWORK=OFF .venv/bin/python -m pytest -q tests`. All 59 tests passed. Chrome verified both versions against all 11 slides and checked county and coordinate entry at 1440 and 390 px. The public Space needs a restart for the new PDF endpoint after the branch is pushed.
