# PREPSPHERE — Your Complete Competitive Exam Preparation Hub

> **Designed for everyone. Accessible to everyone. Enjoyable by everyone.**

PREPSPHERE is a free, open-source, offline-first, universally accessible web application for candidates preparing for **Kerala PSC**, **KTET (Categories I–IV)**, **Kerala SET (Paper I)**, and **UGC NET (Paper I)**.

- Works on **Android, Windows, iPhone, and Mac** — installable directly from the browser (no Play Store needed).
- Works **offline** once opened and content packs are downloaded.
- **100% Private:** No login, no ads, no tracking, no paid AI subscriptions. All study progress stays on your device, with one-click Backup & Restore.
- Built with **Universal Design** from day one: attractive visuals, charts, and animations for sighted learners, and automatic focus management, clean screen reader announcements, high-contrast themes, and keyboard navigation for NVDA, JAWS, TalkBack, and VoiceOver users.

---

## 1. How to Run PREPSPHERE on Your Computer (Windows)

1. Make sure **Node.js** is installed (download the **LTS** version from <https://nodejs.org> if needed).
2. Open the project folder and double-click **`start-prepsphere.bat`**.
3. A small window opens and PREPSPHERE automatically opens in your browser at `http://localhost:8080`.
4. To test on your phone over the same Wi-Fi, open the `http://192.168.x.x:8080` address shown in that window.

> **Why not double-click `index.html` directly?** Modern browsers block local web pages from loading JSON question files directly from disk. `start-prepsphere.bat` runs a tiny local server so everything works smoothly.

---

## 2. How to Publish PREPSPHERE on GitHub Pages (Free Hosting)

1. Create a new public repository on GitHub (`prepsphere`).
2. Upload or push all files from this folder to the `main` branch of your new repository.
3. Open your repository on GitHub → click **Settings** → **Pages** (in the left sidebar).
4. Under **Source**, choose **Deploy from a branch**, select branch **`main`** and folder **`/ (root)`**, then click **Save**.
5. Within 1–2 minutes, your live website will be available at `https://<your-username>.github.io/<repo-name>/` — ready to install on phones and computers!

---

## 3. How to Add New Questions (No Coding Required)

1. Start the app with `start-prepsphere.bat` and open **`http://localhost:8080/tools/manager.html`** (or click **Question Bank Manager** on the Home screen).
2. **To add many questions using Excel:**
   - Click **Download Excel CSV Template**.
   - Open the `.csv` file in Microsoft Excel or Google Sheets, fill in your questions and answers, and save as **CSV (UTF-8)**.
   - Click **Import CSV (Excel) or JSON** in the Manager.
3. **To edit an existing pack:** Choose it in **Load an existing pack...** and click **Load Selected Pack**.
4. Click **Run Quality Check Now** to automatically detect duplicates, missing options, or invalid answer keys.
5. Click **Export JSON Pack** to download the validated `.json` file.
6. Put the downloaded file inside `data/questions/` (replacing the old file, or adding a new filename and listing it in `data/questions/manifest.json`).
7. Upload the updated file to GitHub.

> **Important:** Official Previous Year Questions should have `isPYQ: true`, `year`, and `source` filled in and verified against the **Final Answer Key**. Model questions must always have `isPYQ: false`.

---

## 4. How to Add a New Examination or Change Exam Rules

Open **`data/exams/exams.json`** in any text editor (like Notepad):
- Each examination has its own `papers` list with `totalQuestions`, `durationMinutes`, `maxMarks`, `marksCorrect`, `negativeMark`, and `permittedLanguages`.
- To change a rule (for example, if an authority updates duration or negative marking), edit the number next to that field and save.
- To add a new examination (such as SSC or Bank exams), copy one exam block from `{` to `}`, give it a unique `id`, update its name, papers, and subjects, and add a matching question pack in `data/questions/manifest.json`.

---

## 5. How to Add Flashcards & Study Notes

- **Flashcards:** Edit **`data/study/flashcards.json`** and add a new object with `id`, `examId`, `subject`, `front` (`en` / `ml`), and `back` (`en` / `ml`).
- **Study Notes:** Edit **`data/study/notes.json`** and add a new object with `id`, `examId`, `subject`, `title`, and `body`.

No changes to the main application code are needed!

---

## 6. How to Add a New Game to the Fun Zone

Games live in **`js/features/fun-zone.js`** inside the `GAMES` list. Each game is isolated in a `try/catch` wrapper so a broken game can never crash the examination platform.

---

## 7. How to Release Updates to Existing Users

When you publish new features or updated files to GitHub Pages:
1. Open **`sw.js`** and change `APP_VERSION` at the top (for example, from `'prepsphere-v1.3.2'` to `'prepsphere-v1.3.3'`).
2. Push your changes to GitHub.
3. Existing users will automatically see a gentle **"Update Now"** banner next time they open PREPSPHERE online — it will never interrupt an active exam and will preserve all their scores, bookmarks, and study plans!

---

## 8. Accessibility Testing Checklist (Manual Verification)

Before every major public release, verify with **NVDA (Windows)**, **TalkBack (Android)**, or **VoiceOver (Apple)**:
- [ ] Skip-to-main-content link appears on first `Tab` press.
- [ ] Starting a practice session or mock exam automatically moves focus to the question text.
- [ ] Selecting an answer announces clear feedback without repeating speech.
- [ ] Switching question language mid-question preserves the current question and option order.
- [ ] Rough Work Accessible Text Pad evaluates math expressions cleanly and announces the result.
- [ ] Mock Exam timer does NOT interrupt speech every second; "Check Remaining Time" announces cleanly.
- [ ] Ending a session automatically moves focus to the Result heading, and topic breakdown is readable as a table.
- [ ] High-Contrast mode and Extra Large text size remain crisp and readable on mobile and desktop.
- [ ] Export Backup and Restore Backup preserve all progress.
