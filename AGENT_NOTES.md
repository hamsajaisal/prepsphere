# PrepSphere — Working Notes (for future sessions)

## Already done by the owner (via Claude/cloud) — do NOT redo
- Sociology questions added (`data/questions/set-p2-sociology-pyq.json`).
- Kerala SET Paper II **subject selection option** added (`subjectWise: true`, subject list in `data/exams/exams.json`).
- Extra Paper II subjects added: Political Science, Botany, History
  (files `set-p2-political-science-pyq.json`, `set-p2-botany-pyq.json`, `set-p2-history-pyq.json`).
- Political Science, `manifest.json`, `exams.json`, `sw.js` changes were still uncommitted in git when last checked (2026-12-20).

## Fixed product rules
- Fully offline, no login, no ads, no paid AI. Do not change.
- Keep screen-reader / low-vision accessibility. English + Malayalam.
- Owner is not a programmer: explain everything in simple Malayalam.

## Smart Tips Feature — status
- **Kerala SET tips DONE** (`data/study/tips.json` — 100 bilingual tips across all 9 SET subjects + general strategies, web-verified).
- **UGC NET Paper 1 tips DONE** (`data/study/tips.json` — 50 bilingual tips across all 9 NET Paper 1 subjects + general strategies, web-verified).
- **KTET tips DONE** (`data/study/tips.json` — 41 bilingual tips across all KTET subjects + general strategy, web-verified).
- Total in `tips.json`: 191 bilingual tips (Phase 1 & Phase 2 expansions complete).
- Smart Tips ON/OFF toggle in Settings (`showSmartTips`) + gentle check-in after 2+ tips (`Continue with Tips` / `Turn Off Tips` with Settings instructions & Undo).
- Smart Tips engine (`js/core/tips.js`) + storage (`tipStatus`, `questionTime`) + integrations in Revision, Quiz (wrong-answer inline trick + result screen), Dashboard, and Study (Tips Book tab).
- Included extra features #1 (Mistake Reason advice), #3 (Weak-Topic Quick Practice button), #5 (Tips Book with search/save/filter).
- Next after owner verifies SET: add **UGC NET** tips to `data/study/tips.json`, then KTET/PSC.
