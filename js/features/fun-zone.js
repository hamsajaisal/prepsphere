// PREPSPHERE Fun Zone — Modular Adult Mini-Games & Brain-Teaser Puzzles
// - Isolated from exam system and study progress.
// - Vibrant visuals & animations for sighted players + accessible games clearly labelled.
// - Easy to add new games: append an entry to GAMES array!

import { t } from '../core/i18n.js';
import { announce, moveFocus, escapeHTML } from '../core/a11y.js';
import { playTone } from '../core/sound.js';

// Helper musical tones for Simon Memory
function playFreq(freq, dur = 0.28) {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    osc.connect(gain);
    gain.connect(ctx.destination);
    gain.gain.setValueAtTime(0.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    osc.start();
    osc.stop(ctx.currentTime + dur + 0.02);
  } catch { /* optional */ }
}

const GAMES = [
  {
    id: '2048',
    icon: '🧩',
    title: '2048 Tile Merge',
    category: 'Visual Strategy Puzzle',
    a11yBadge: 'Visual + Arrow Keys',
    duration: '3–10 min',
    desc: 'Slide and merge colourful numbered tiles to reach 2048. Addictive, smooth, and great for clearing your mind.',
    mount: mount2048,
  },
  {
    id: 'simon',
    icon: '🎵',
    title: 'Simon Sound & Colour Memory',
    category: 'Memory & Audio',
    a11yBadge: 'Screen Reader & Visual',
    duration: '2–5 min',
    desc: 'Watch the glowing pads and listen to the musical sequence, then repeat it as it grows longer!',
    mount: mountSimon,
  },
  {
    id: 'scramble',
    icon: '🔤',
    title: 'Word Scramble',
    category: 'Word Puzzle',
    a11yBadge: 'Screen Reader Friendly',
    duration: '2–5 min',
    desc: 'Unscramble jumbled words against your personal streak with optional clues.',
    mount: mountScramble,
  },
  {
    id: 'riddles',
    icon: '💡',
    title: 'Lateral Thinking Riddles',
    category: 'Logic & Fun',
    a11yBadge: 'Screen Reader Friendly',
    duration: '2–5 min',
    desc: 'Clever adult riddles and brain teasers — not an exam, just pure wit and aha moments!',
    mount: mountRiddles,
  },
  {
    id: 'sequence',
    icon: '🔐',
    title: 'Logic Vault (Number Patterns)',
    category: 'Logical Reasoning',
    a11yBadge: 'Screen Reader Friendly',
    duration: '2–5 min',
    desc: 'Crack the 4-level vault by predicting the next number in clever sequences.',
    mount: mountSequence,
  },
  {
    id: 'ttt',
    icon: '⭕',
    title: 'Tic-Tac-Toe vs AI',
    category: 'Classic Strategy',
    a11yBadge: 'Screen Reader & Visual',
    duration: '1–3 min',
    desc: 'Quick match against a Casual or Smart AI opponent on a clean animated 3×3 board.',
    mount: mountTicTacToe,
  },
  {
    id: 'rps',
    icon: '✊',
    title: 'Rock, Paper, Scissors (Best of 5)',
    category: 'Pure Fun',
    a11yBadge: 'Screen Reader & Visual',
    duration: '1–2 min',
    desc: 'Fast, light-hearted Best-of-5 showdown when you just want a 60-second smile.',
    mount: mountRPS,
  },
];

export function renderFunZoneView(container, { navigate }) {
  let activeCleanup = null;

  function renderLobby() {
    if (activeCleanup) { activeCleanup(); activeCleanup = null; }

    container.innerHTML = `
      <section class="stack" aria-labelledby="fun-heading">
        <div class="fun-hero">
          <h1 id="fun-heading" tabindex="-1">${t('tiles.funTitle')}</h1>
          <p>${t('tiles.funDesc')} Enjoy a 2 to 10 minute break — your study progress stays safely paused.</p>
        </div>

        <div class="game-grid">
          ${GAMES.map(
            (g) => `
              <article class="game-card">
                <div class="row-between">
                  <span class="game-icon" aria-hidden="true">${g.icon}</span>
                  <span class="badge">${escapeHTML(g.duration)}</span>
                </div>
                <h2 style="margin:0; font-size: var(--text-lg);">${escapeHTML(g.title)}</h2>
                <div class="row">
                  <span class="badge badge-primary">${escapeHTML(g.category)}</span>
                  <span class="badge badge-success">${escapeHTML(g.a11yBadge)}</span>
                </div>
                <p style="font-size: var(--text-sm); margin:0;">${escapeHTML(g.desc)}</p>
                <div style="margin-top:auto; padding-top:8px;">
                  <button type="button" class="btn btn-primary" data-play-game="${g.id}" style="width:100%;">Play ${escapeHTML(g.title)}</button>
                </div>
              </article>
            `
          ).join('')}
        </div>

        <div class="row">
          <button type="button" class="btn" id="fun-home-btn">Return to Studies (${t('result.backHome')})</button>
        </div>
      </section>
    `;

    container.querySelectorAll('[data-play-game]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const game = GAMES.find((g) => g.id === btn.dataset.playGame);
        if (game) launchGame(game);
      });
    });

    container.querySelector('#fun-home-btn').addEventListener('click', () => navigate('home'));
  }

  function launchGame(game) {
    container.innerHTML = `
      <section class="card stack" aria-labelledby="game-active-heading">
        <div class="row-between">
          <div>
            <h1 id="game-active-heading" tabindex="-1">${game.icon} ${escapeHTML(game.title)}</h1>
            <p class="field-hint" style="margin:0;">${escapeHTML(game.desc)}</p>
          </div>
          <div class="row">
            <button type="button" class="btn btn-sm" id="back-to-fun">All Games</button>
            <button type="button" class="btn btn-sm btn-secondary" id="return-studies">Back to Studies</button>
          </div>
        </div>
        <div id="game-stage"></div>
      </section>
    `;

    container.querySelector('#back-to-fun').addEventListener('click', () => renderLobby());
    container.querySelector('#return-studies').addEventListener('click', () => {
      if (activeCleanup) activeCleanup();
      navigate('home');
    });

    const stage = container.querySelector('#game-stage');
    try {
      activeCleanup = game.mount(stage) || null;
    } catch (err) {
      console.error('Game failed to load:', err);
      stage.innerHTML = `<div class="alert alert-error">This game encountered an error and could not load. Your study data is completely unaffected.</div>`;
    }
    moveFocus(container.querySelector('#game-active-heading'));
  }

  renderLobby();
}

/* ---------------- GAME 1: 2048 Tile Merge ---------------- */
function mount2048(stage) {
  let grid = Array.from({ length: 4 }, () => [0, 0, 0, 0]);
  let score = 0;

  function addTile() {
    const empty = [];
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) if (grid[r][c] === 0) empty.push([r, c]);
    if (!empty.length) return;
    const [r, c] = empty[Math.floor(Math.random() * empty.length)];
    grid[r][c] = Math.random() < 0.9 ? 2 : 4;
  }

  function slideLine(line) {
    const nums = line.filter(Boolean);
    const out = [];
    for (let i = 0; i < nums.length; i++) {
      if (nums[i] === nums[i + 1]) {
        const merged = nums[i] * 2;
        score += merged;
        out.push(merged);
        i++;
      } else {
        out.push(nums[i]);
      }
    }
    while (out.length < 4) out.push(0);
    return out;
  }

  function move(dir) {
    const before = JSON.stringify(grid);
    if (dir === 'left') {
      grid = grid.map(slideLine);
    } else if (dir === 'right') {
      grid = grid.map((row) => slideLine(row.slice().reverse()).reverse());
    } else if (dir === 'up') {
      for (let c = 0; c < 4; c++) {
        const col = slideLine([grid[0][c], grid[1][c], grid[2][c], grid[3][c]]);
        for (let r = 0; r < 4; r++) grid[r][c] = col[r];
      }
    } else if (dir === 'down') {
      for (let c = 0; c < 4; c++) {
        const col = slideLine([grid[3][c], grid[2][c], grid[1][c], grid[0][c]]).reverse();
        for (let r = 0; r < 4; r++) grid[r][c] = col[r];
      }
    }
    if (JSON.stringify(grid) !== before) {
      addTile();
      playTone('click');
      render();
    }
  }

  function reset() {
    grid = Array.from({ length: 4 }, () => [0, 0, 0, 0]);
    score = 0;
    addTile();
    addTile();
    render();
  }

  function render() {
    stage.innerHTML = `
      <div class="row-between">
        <span class="badge badge-primary" style="font-size: var(--text-base);">Score: ${score}</span>
        <div class="row">
          <button type="button" class="btn btn-sm" id="g2048-read">Read Board</button>
          <button type="button" class="btn btn-sm btn-secondary" id="g2048-new">New Game</button>
        </div>
      </div>

      <div class="g2048-board" aria-label="2048 4 by 4 board">
        ${grid.flat().map((v) => `<div class="g2048-tile" data-val="${v}">${v || ''}</div>`).join('')}
      </div>

      <div class="row" style="justify-content:center;">
        <button type="button" class="btn" data-dir="left">← Left</button>
        <button type="button" class="btn" data-dir="up">↑ Up</button>
        <button type="button" class="btn" data-dir="down">↓ Down</button>
        <button type="button" class="btn" data-dir="right">→ Right</button>
      </div>
      <p class="field-hint" style="text-align:center;">Tip: Use your keyboard Arrow keys or the buttons above to slide tiles.</p>
    `;

    stage.querySelectorAll('[data-dir]').forEach((b) => b.addEventListener('click', () => move(b.dataset.dir)));
    stage.querySelector('#g2048-new').addEventListener('click', reset);
    stage.querySelector('#g2048-read').addEventListener('click', () => {
      const desc = grid.map((r, i) => `Row ${i + 1}: ${r.map((n) => n || 'empty').join(', ')}`).join('. ');
      announce(`Score ${score}. ${desc}`);
    });
  }

  const onKey = (e) => {
    const map = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };
    if (map[e.key]) {
      e.preventDefault();
      move(map[e.key]);
    }
  };
  window.addEventListener('keydown', onKey);
  reset();
  return () => window.removeEventListener('keydown', onKey);
}

/* ---------------- GAME 2: Simon Sound & Colour Memory ---------------- */
function mountSimon(stage) {
  const PADS = [
    { name: 'Green (1)', freq: 523.25 },
    { name: 'Red (2)', freq: 659.25 },
    { name: 'Amber (3)', freq: 783.99 },
    { name: 'Blue (4)', freq: 1046.5 },
  ];
  let sequence = [];
  let userStep = 0;
  let playingBack = false;
  let best = 0;

  stage.innerHTML = `
    <div class="row-between">
      <span class="badge badge-primary" id="simon-status">Press Start to hear and see the sequence</span>
      <span class="badge" id="simon-best">Best Round: 0</span>
    </div>
    <div class="simon-grid">
      ${PADS.map((p, i) => `<button type="button" class="simon-pad" data-pad="${i}">${p.name}</button>`).join('')}
    </div>
    <div class="row" style="justify-content:center;">
      <button type="button" class="btn btn-primary btn-lg" id="simon-start">Start New Round</button>
    </div>
  `;

  const statusEl = stage.querySelector('#simon-status');
  const bestEl = stage.querySelector('#simon-best');
  const pads = [...stage.querySelectorAll('.simon-pad')];

  function flash(idx) {
    pads[idx].classList.add('lit');
    playFreq(PADS[idx].freq);
    setTimeout(() => pads[idx].classList.remove('lit'), 320);
  }

  async function nextRound() {
    playingBack = true;
    userStep = 0;
    sequence.push(Math.floor(Math.random() * 4));
    statusEl.textContent = `Round ${sequence.length}: Watch and listen...`;
    announce(`Round ${sequence.length}: ${sequence.map((i) => PADS[i].name).join(', ')}`);
    for (let i = 0; i < sequence.length; i++) {
      await new Promise((r) => setTimeout(r, 520));
      flash(sequence[i]);
    }
    await new Promise((r) => setTimeout(r, 380));
    playingBack = false;
    statusEl.textContent = `Your turn! Repeat ${sequence.length} tones.`;
  }

  function handlePad(idx) {
    if (playingBack || !sequence.length) return;
    flash(idx);
    if (idx === sequence[userStep]) {
      userStep += 1;
      if (userStep === sequence.length) {
        best = Math.max(best, sequence.length);
        bestEl.textContent = `Best Round: ${best}`;
        statusEl.textContent = `Great! Round ${sequence.length} cleared!`;
        setTimeout(nextRound, 700);
      }
    } else {
      playTone('wrong');
      statusEl.textContent = `Oops! You reached Round ${sequence.length}. Press Start to try again.`;
      announce(statusEl.textContent);
      sequence = [];
    }
  }

  pads.forEach((p, i) => p.addEventListener('click', () => handlePad(i)));
  stage.querySelector('#simon-start').addEventListener('click', () => {
    sequence = [];
    nextRound();
  });

  const onKey = (e) => {
    if (['1', '2', '3', '4'].includes(e.key)) handlePad(Number(e.key) - 1);
  };
  window.addEventListener('keydown', onKey);
  return () => window.removeEventListener('keydown', onKey);
}

/* ---------------- GAME 3: Word Scramble ---------------- */
function mountScramble(stage) {
  const WORDS = [
    { word: 'CONSTITUTION', hint: 'Supreme law of India' },
    { word: 'PEDAGOGY', hint: 'Art and science of teaching' },
    { word: 'RENAISSANCE', hint: 'Period of social and cultural awakening' },
    { word: 'HYPOTHESIS', hint: 'A testable assumption in research' },
    { word: 'PERIYAR', hint: 'Longest river in Kerala' },
    { word: 'DEMOCRACY', hint: 'Government by the people' },
    { word: 'SYLLABUS', hint: 'Outline of topics for an examination' },
    { word: 'BACKWATERS', hint: 'Famous lagoons and canals of Kerala' },
    { word: 'STRATEGY', hint: 'A smart plan to achieve a goal' },
    { word: 'SYNTHESIS', hint: 'Combining ideas to form something new' },
  ];
  let idx = Math.floor(Math.random() * WORDS.length);
  let streak = 0;

  function scramble(w) {
    const arr = w.split('');
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr.join('') === w ? arr.reverse().join('') : arr.join('');
  }

  function render() {
    const cur = WORDS[idx];
    const jumbled = scramble(cur.word);
    stage.innerHTML = `
      <div class="row-between">
        <span class="badge badge-primary">Current Streak: ${streak}</span>
        <span class="badge">Clue: ${escapeHTML(cur.hint)}</span>
      </div>
      <div class="scramble-tiles" aria-label="Scrambled letters: ${jumbled.split('').join(' ')}">
        ${jumbled.split('').map((ch) => `<span class="letter-tile">${ch}</span>`).join('')}
      </div>
      <div class="row" style="justify-content:center;">
        <input type="text" id="scr-input" class="input" style="max-width: 280px; text-transform:uppercase;" placeholder="Type the word..." aria-label="Type your unscrambled word">
        <button type="button" class="btn btn-primary" id="scr-check">Check</button>
        <button type="button" class="btn" id="scr-skip">Skip</button>
      </div>
      <div id="scr-msg" class="alert hidden" role="status"></div>
    `;

    const inp = stage.querySelector('#scr-input');
    const msg = stage.querySelector('#scr-msg');

    const check = () => {
      const val = inp.value.trim().toUpperCase();
      msg.classList.remove('hidden', 'alert-success', 'alert-error');
      if (val === cur.word) {
        streak += 1;
        playTone('correct');
        msg.classList.add('alert-success');
        msg.textContent = `Spot on! The word is ${cur.word}. Streak: ${streak}!`;
        announce(msg.textContent);
        idx = (idx + 1) % WORDS.length;
        setTimeout(render, 1200);
      } else {
        playTone('wrong');
        msg.classList.add('alert-error');
        msg.textContent = 'Not quite — try again or click Skip.';
        announce(msg.textContent);
      }
    };

    stage.querySelector('#scr-check').addEventListener('click', check);
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') check(); });
    stage.querySelector('#scr-skip').addEventListener('click', () => {
      streak = 0;
      announce(`Skipped. The word was ${cur.word}.`);
      idx = (idx + 1) % WORDS.length;
      render();
    });
  }
  render();
}

/* ---------------- GAME 4: Lateral Thinking Riddles ---------------- */
function mountRiddles(stage) {
  const RIDDLES = [
    { q: 'I speak without a mouth and hear without ears. I have no body, yet I come alive with wind. What am I?', h: 'You hear me in hills and empty halls.', a: 'An Echo!' },
    { q: 'The more of this there is, the less you see. What is it?', h: 'Think about night time.', a: 'Darkness!' },
    { q: 'I have cities, but no houses. I have mountains, but no trees. I have water, but no fish. What am I?', h: 'Students use me in Geography.', a: 'A Map!' },
    { q: 'What has keys that open no locks, space but no room, and lets you enter yet never go inside?', h: 'You might be touching one right now!', a: 'A Keyboard!' },
    { q: 'What gets wetter the more it dries?', h: 'Found in every bathroom.', a: 'A Towel!' },
    { q: 'Forward I am heavy, but backward I am not. What am I?', h: 'Spell the word backwards.', a: 'A Ton (backward: Not)!' },
  ];
  let idx = 0;
  let showHint = false;
  let showAns = false;

  function render() {
    const r = RIDDLES[idx];
    stage.innerHTML = `
      <div class="card" style="background: var(--bg-surface-alt);">
        <span class="badge badge-primary">Riddle ${idx + 1} of ${RIDDLES.length}</span>
        <p style="font-size: var(--text-xl); font-weight: 700; color: var(--text-primary); margin-top: 12px;">${escapeHTML(r.q)}</p>
        ${showHint ? `<p class="alert alert-warning"><strong>Hint:</strong> ${escapeHTML(r.h)}</p>` : ''}
        ${showAns ? `<p class="alert alert-success"><strong>Answer:</strong> ${escapeHTML(r.a)}</p>` : ''}
      </div>
      <div class="row">
        <button type="button" class="btn" id="rid-hint">Show Hint</button>
        <button type="button" class="btn btn-primary" id="rid-ans">Reveal Answer</button>
        <button type="button" class="btn btn-secondary" id="rid-next">Next Riddle</button>
      </div>
    `;
    stage.querySelector('#rid-hint').addEventListener('click', () => { showHint = true; announce(`Hint: ${r.h}`); render(); });
    stage.querySelector('#rid-ans').addEventListener('click', () => { showAns = true; playTone('correct'); announce(`Answer: ${r.a}`); render(); });
    stage.querySelector('#rid-next').addEventListener('click', () => { idx = (idx + 1) % RIDDLES.length; showHint = false; showAns = false; render(); });
  }
  render();
}

/* ---------------- GAME 5: Logic Vault (Number Sequences) ---------------- */
function mountSequence(stage) {
  const LEVELS = [
    { seq: '2, 6, 12, 20, 30, ?', ans: 42, exp: 'Differences increase by 2 each time: +4, +6, +8, +10, +12 -> 30 + 12 = 42.' },
    { seq: '1, 1, 2, 3, 5, 8, 13, ?', ans: 21, exp: 'Fibonacci sequence: each number is the sum of the previous two (8 + 13 = 21).' },
    { seq: '5, 11, 23, 47, ?', ans: 95, exp: 'Each term is (previous × 2) + 1: 47 × 2 + 1 = 95.' },
    { seq: '81, 27, 9, 3, ?', ans: 1, exp: 'Divide by 3 each step: 3 ÷ 3 = 1.' },
    { seq: '4, 9, 16, 25, 36, ?', ans: 49, exp: 'Perfect squares: 2², 3², 4², 5², 6², 7² = 49.' },
  ];
  let idx = 0;
  let cracked = 0;

  function render() {
    const lv = LEVELS[idx];
    stage.innerHTML = `
      <div class="row-between">
        <span class="badge badge-primary">Vault Level ${idx + 1} of ${LEVELS.length}</span>
        <span class="badge badge-success">Cracked: ${cracked}</span>
      </div>
      <div class="card" style="text-align:center; background: var(--bg-surface-alt);">
        <div style="font-family: var(--font-mono); font-size: var(--text-2xl); font-weight: 800; color: var(--brand-primary);">${lv.seq}</div>
      </div>
      <div class="row" style="justify-content:center;">
        <input type="number" id="seq-inp" class="input" style="max-width: 180px;" placeholder="Next number" aria-label="Enter next number in sequence">
        <button type="button" class="btn btn-primary" id="seq-check">Unlock</button>
        <button type="button" class="btn" id="seq-next">Next Puzzle</button>
      </div>
      <div id="seq-msg" class="alert hidden" role="status"></div>
    `;
    const inp = stage.querySelector('#seq-inp');
    const msg = stage.querySelector('#seq-msg');
    const check = () => {
      msg.classList.remove('hidden', 'alert-success', 'alert-error');
      if (Number(inp.value) === lv.ans) {
        cracked += 1;
        playTone('correct');
        msg.classList.add('alert-success');
        msg.textContent = `Vault unlocked! ${lv.exp}`;
      } else {
        playTone('wrong');
        msg.classList.add('alert-error');
        msg.textContent = 'Locked! Try checking the difference or ratio between consecutive numbers.';
      }
      announce(msg.textContent);
    };
    stage.querySelector('#seq-check').addEventListener('click', check);
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') check(); });
    stage.querySelector('#seq-next').addEventListener('click', () => { idx = (idx + 1) % LEVELS.length; render(); });
  }
  render();
}

/* ---------------- GAME 6: Tic-Tac-Toe vs AI ---------------- */
function mountTicTacToe(stage) {
  const WINS = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
  let board = Array(9).fill('');
  let winLine = null;
  let status = 'Your turn (X). Choose any empty square.';

  function checkWinner(b) {
    for (const line of WINS) {
      const [a, c, d] = line;
      if (b[a] && b[a] === b[c] && b[a] === b[d]) return { winner: b[a], line };
    }
    if (b.every(Boolean)) return { winner: 'draw', line: null };
    return null;
  }

  function aiMove() {
    const empty = board.map((v, i) => (v ? null : i)).filter((i) => i !== null);
    if (!empty.length) return;
    // Try winning or blocking move first, else center, else random
    for (const mark of ['O', 'X']) {
      for (const i of empty) {
        board[i] = mark;
        if (checkWinner(board)?.winner === mark) {
          board[i] = 'O';
          return;
        }
        board[i] = '';
      }
    }
    const pickIdx = empty.includes(4) ? 4 : empty[Math.floor(Math.random() * empty.length)];
    board[pickIdx] = 'O';
  }

  function render() {
    stage.innerHTML = `
      <div class="row-between">
        <span class="badge badge-primary" role="status">${escapeHTML(status)}</span>
        <button type="button" class="btn btn-sm btn-secondary" id="ttt-reset">New Match</button>
      </div>
      <div class="ttt-board" role="grid" aria-label="Tic Tac Toe 3 by 3 board">
        ${board
          .map((cell, i) => {
            const r = Math.floor(i / 3) + 1;
            const c = (i % 3) + 1;
            const cls = [
              'ttt-cell',
              cell === 'X' ? 'x-mark' : cell === 'O' ? 'o-mark' : '',
              winLine?.includes(i) ? 'win-cell' : '',
            ].filter(Boolean).join(' ');
            return `<button type="button" class="${cls}" data-cell="${i}" ${cell || winLine ? 'disabled' : ''} aria-label="Row ${r} Column ${c}, ${cell || 'empty'}">${cell}</button>`;
          })
          .join('')}
      </div>
    `;

    stage.querySelectorAll('[data-cell]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const i = Number(btn.dataset.cell);
        if (board[i] || winLine) return;
        board[i] = 'X';
        playTone('click');
        let res = checkWinner(board);
        if (!res) {
          aiMove();
          res = checkWinner(board);
        }
        if (res) {
          winLine = res.line;
          if (res.winner === 'X') { status = 'You win! Well played!'; playTone('complete'); }
          else if (res.winner === 'O') { status = 'AI wins this round! Try again.'; playTone('wrong'); }
          else { status = 'It is a draw! Close match.'; }
        } else {
          status = 'Your turn (X).';
        }
        announce(status);
        render();
      });
    });

    stage.querySelector('#ttt-reset').addEventListener('click', () => {
      board = Array(9).fill('');
      winLine = null;
      status = 'New match started! Your turn (X).';
      announce(status);
      render();
    });
  }
  render();
}

/* ---------------- GAME 7: Rock, Paper, Scissors (Best of 5) ---------------- */
function mountRPS(stage) {
  const CHOICES = [
    { id: 'rock', label: 'Rock', icon: '🪨', beats: 'scissors' },
    { id: 'paper', label: 'Paper', icon: '📄', beats: 'rock' },
    { id: 'scissors', label: 'Scissors', icon: '✂️', beats: 'paper' },
  ];
  let you = 0;
  let cpu = 0;
  let lastRound = { youIcon: '❔', cpuIcon: '❔', text: 'First to 3 wins! Make your move.' };

  function render() {
    const over = you >= 3 || cpu >= 3;
    stage.innerHTML = `
      <div class="row-between">
        <span class="badge badge-primary">You: ${you}</span>
        <span class="badge">Computer: ${cpu}</span>
      </div>
      <div class="rps-arena" aria-hidden="true">
        <span>${lastRound.youIcon}</span>
        <span style="font-size: 1.2rem; font-weight:800;">VS</span>
        <span>${lastRound.cpuIcon}</span>
      </div>
      <p class="alert alert-info" style="text-align:center;" role="status">${escapeHTML(lastRound.text)}</p>
      <div class="row" style="justify-content:center;">
        ${CHOICES.map((c) => `<button type="button" class="btn btn-lg btn-primary" data-rps="${c.id}" ${over ? 'disabled' : ''}>${c.icon} ${c.label}</button>`).join('')}
        ${over ? `<button type="button" class="btn btn-lg btn-secondary" id="rps-reset">Play Again</button>` : ''}
      </div>
    `;

    stage.querySelectorAll('[data-rps]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pickYou = CHOICES.find((c) => c.id === btn.dataset.rps);
        const pickCpu = CHOICES[Math.floor(Math.random() * 3)];
        let outcome = '';
        if (pickYou.id === pickCpu.id) {
          outcome = `Draw! Both chose ${pickYou.label}.`;
          playTone('click');
        } else if (pickYou.beats === pickCpu.id) {
          you += 1;
          outcome = `You win this round! ${pickYou.label} beats ${pickCpu.label}.`;
          playTone('correct');
        } else {
          cpu += 1;
          outcome = `Computer wins this round! ${pickCpu.label} beats ${pickYou.label}.`;
          playTone('wrong');
        }
        if (you >= 3) { outcome += ' Match won by you!'; playTone('complete'); }
        else if (cpu >= 3) { outcome += ' Computer wins the Best-of-5!'; }
        lastRound = { youIcon: pickYou.icon, cpuIcon: pickCpu.icon, text: outcome };
        announce(outcome);
        render();
      });
    });

    stage.querySelector('#rps-reset')?.addEventListener('click', () => {
      you = 0; cpu = 0;
      lastRound = { youIcon: '❔', cpuIcon: '❔', text: 'New Best-of-5 match! Make your move.' };
      render();
    });
  }
  render();
}
