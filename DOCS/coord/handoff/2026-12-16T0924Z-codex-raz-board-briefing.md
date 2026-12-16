# Briefing and guide on raz/board-edits

The user requested this branch, starting at 7127ffa. The briefing now names the models and shows the equations. Verified 11 steps on desktop and mobile, 24 comparison bars and the original forecast rows. No model data changed.

To resume, run `git switch raz/board-edits`, `git pull --ff-only`, `.venv/bin/python board/export_static.py`, `PROJ_NETWORK=OFF .venv/bin/python -m pytest -q tests` and `PROJ_NETWORK=OFF .venv/bin/python board/app.py`. Open http://localhost:7870 and choose Briefing mode.

Keep the board export as the source for the 2026 B-S6 total. See board/README.md for the 2026 lag in the separate main notebook. Main at b340340 lacks the coordination scripts and dashboard. The handshake script requires main, so this task used its separate claim branch and delivered to the requested board branch only.
