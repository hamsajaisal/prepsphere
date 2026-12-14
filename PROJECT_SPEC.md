# PREPSPHERE — Project Specification & Architecture Log

> **Design Philosophy:** Designed for everyone. Accessible to everyone. Enjoyable by everyone.

## 1. Vision
PREPSPHERE is a free, open-source, offline-first, universally accessible competitive examination preparation platform tailored for Kerala and India competitive exams:
- **Kerala PSC** (General objective papers: LDC, LGS, Degree Level, etc.)
- **KTET** (Categories I, II, III, IV — focusing initially on common/general portions)
- **Kerala SET** (Paper I — General Knowledge & Teaching Aptitude)
- **UGC NET** (Paper I — Teaching & Research Aptitude; official medium English/Hindi, no Malayalam translation)

Built as a completely independent project (inspired by helpful patterns from `Magic Home Tour`, without modifying it).

## 2. Core Technical Decisions (Zero-Build GitHub Pages Architecture)
- **Stack:** Pure HTML5, CSS3 (Custom Properties + responsive grid), and Vanilla ES Modules (`type="module"`).
- **Why zero-build?**
  1. Publishes directly to GitHub Pages with zero build pipelines or paid hosting.
  2. Works smoothly on ordinary smartphones and desktop computers.
  3. Non-programmers and future AI assistants can easily add questions, exams, study notes, or games without touching core app code.
  4. Runs locally on Windows with a single double-click (`start-prepsphere.bat`).
- **Offline & Storage:**
  - `sw.js` (Service Worker) caches the app shell and supports selective caching of exam question packs.
  - `localStorage` + structured JSON export/import for user progress, bookmarks, spaced repetition state, study plans, and settings (100% private on-device; no account required).
- **Universal Design & Accessibility:**
  - Built into the single standard interface (no separate "Blind Mode").
  - Automatic focus management on route changes, new questions, feedback, modals, and result screens (`js/core/a11y.js`).
  - Tested against NVDA, JAWS, TalkBack, VoiceOver principles: semantic landmarks, heading hierarchy, clean `aria-live` announcements without duplication, full keyboard operation, light/dark/high-contrast themes, adjustable text sizes, `prefers-reduced-motion` support.
  - Optional Web Speech API Read Aloud (disabled by default; never fights screen readers).

## 3. Repository Structure
```
index.html                 Main application entry point
manifest.webmanifest       PWA installability manifest
sw.js                      Offline Service Worker + selective pack caching
start-prepsphere.bat       Windows one-click local launcher
.nojekyll                  GitHub Pages static serving flag
PROJECT_SPEC.md            This living specification & progress log
css/
  tokens.css               Design tokens (Light, Dark, High-Contrast, typography, motion)
  base.css                 Reset, accessibility helpers, focus rings, landmarks
  components.css           Cards, buttons, modals, forms, progress bars, quiz UI
  views.css                Home, Practice, Mock Exam, Dashboard, Planner, Fun Zone layouts
data/
  lang/
    en.json                English UI strings
    ml.json                Malayalam UI strings
  exams/
    exams.json             Official exam profiles, rules, negative marking, allowed languages
  questions/
    manifest.json          Catalog of downloadable question packs (versioned, selective)
    psc-general.json       Kerala PSC starter & verified questions
    ktet-general.json      KTET Categories I-IV common portions
    set-paper1.json        Kerala SET Paper I questions
    ugc-net-paper1.json    UGC NET Paper I questions (English)
  study/
    flashcards.json        Subject/topic flashcards
    notes.json             Searchable study notes & formulas
js/
  app.js                   Main router & bootstrap
  core/
    a11y.js                Focus manager, screen reader announcer, dialog focus trap
    i18n.js                Interface language switcher (EN/ML) separate from question medium
    storage.js             Persistent state, session recovery, backup/restore
    sound.js               Optional Web Audio feedback & Read Aloud (off by default)
    exams.js               Exam profile loader & scoring engine (exam-specific rules)
    questions.js           Question bank loader, smart selection, difficulty progression, validation
    offline.js             Selective pack download manager & non-intrusive update manager
  features/
    home.js                Clean adult-oriented home dashboard
    practice.js            Practice setup & session controller
    quiz-engine.js         Shared accessible question runner (Practice, Mock, PYQ, Revision)
    mock-exam.js           Realistic exam simulator with timer, palette, extended time, rules
    pyq.js                 Previous Year Questions browser & original-order paper runner
    slate.js               Dual rough-work area (Canvas drawing + Accessible text calculator pad)
    revision.js            Wrong-answer revision, offline SM-2 spaced repetition, adaptive recommendations, bookmarks
    dashboard.js           Performance analytics (SVG charts + accessible tables & summaries)
    planner.js             Offline Smart Study Planner
    study.js               Flashcards & Study Notes
    focus.js               Focus & Break Timer (screen-reader respectful)
    challenges.js          Daily/Weekly challenges, Rapid Fire, streaks, achievements
    fun-zone.js            Modular game launcher + accessible adult mini-games
    downloads.js           Selective offline pack manager
    settings.js            Theme, contrast, font size, modes (Engaging/Minimal/Exam), backup/restore
    credits.js             Credits, sources, copyright notes
tools/
  server.js                Tiny Node.js static server for local testing
  manager.html             Standalone accessible Question Bank Manager (Excel/CSV/JSON)
```

## 4. Development Progress Log
- [x] Phase 0: Requirements analyzed, `magic-home-tour` reviewed, official exam rules checked, name **PREPSPHERE** approved.
- [x] Phase 1: Core foundation, Universal Design UI, Exam Profiles, Practice Mode, Mock Exam Mode, PYQ Mode, Smart Revision & Bookmarks, Selective Offline Downloads, Settings & Backup/Restore, Starter Question Packs.
- [x] Phase 2: Smart Revision, Adaptive Learning, Spaced Repetition, Bookmarks, Confidence Tracking, Performance Dashboard (SVG charts + accessible tables), Offline Study Planner, Flashcards & Study Notes, Focus & Break Timer, Daily/Weekly Challenges & Rapid Fire, Backup & Restore.
- [x] Phase 3: Fun Zone (7 adult mini-games: 2048 Tile Merge, Simon Sound & Colour Memory, Word Scramble, Lateral Thinking Riddles, Logic Vault, Tic-Tac-Toe vs AI, Rock-Paper-Scissors), Standalone Accessible Question Bank Manager (CSV/Excel/JSON import/export + duplicate/QC checker), Plain-language README & GitHub Pages Guide, Selective Downloads & Smart Updates.
- [ ] Ongoing: Import user-provided / official verified PYQ PDFs & Final Answer Keys (Kerala PSC LDC, KTET 2024+, Kerala SET Paper I, UGC NET Paper I), Manual NVDA / TalkBack / VoiceOver testing, Publish to GitHub Pages.
