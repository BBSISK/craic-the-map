# Penned In county boards

Penned In's fields are real counties, so boards can't be made in the browser: most groups of
counties squared onto a grid have no single answer. These scripts search for ones that do.

Run from this folder (needs Python 3 with numpy and matplotlib):

1. `python3 fine.py` rasterises `public/counties.json` into `fine.npz` and `names.json`.
2. `python3 pool.py 6 6000 1` (and 7, 8; change the last number for a new search) picks random
   groups of neighbouring counties, squares them onto an n×n grid, nudges at most 2 border
   squares and keeps the boards with exactly one answer. Writes `pool<n><seed>.json`.
3. `python3 build_boards.py ../../public/penned/boards.js` merges the pools (one board per county
   group) into one 6×6, 7×7 and 8×8 board a day.
4. `node check_boards.js ../../public/penned/boards.js` re-solves every board and checks the answer.

Day N of the game uses `days[(N-1) % days.length]`, so append-only changes keep past days stable;
re-running build_boards.py reshuffles everything.
