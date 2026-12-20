// PREPSPHERE Flashcards & Searchable Study Notes

import { t, pick } from '../core/i18n.js';
import { getExams, getExamById } from '../core/exams.js';
import { getState, persistState, getTipRecord } from '../core/storage.js';
import { announce, escapeHTML, moveFocus, restoreFocus } from '../core/a11y.js';
import { loadTips, getAllTips, getTipSubjectLabel, renderTipCardHTML, wireTipCardActions } from '../core/tips.js';

let cachedFlashcards = null;
let cachedNotes = null;

async function ensureStudyData() {
  if (!cachedFlashcards) {
    try {
      cachedFlashcards = await (await fetch('data/study/flashcards.json')).json();
    } catch {
      cachedFlashcards = [];
    }
  }
  if (!cachedNotes) {
    try {
      cachedNotes = await (await fetch('data/study/notes.json')).json();
    } catch {
      cachedNotes = [];
    }
  }
}

export async function renderStudyView(container, { navigate, initialTab = null }) {
  await Promise.all([ensureStudyData(), loadTips()]);
  const state = getState();
  const exams = getExams();

  let activeTab = initialTab === 'tips' ? 'tips' : initialTab === 'notes' ? 'notes' : 'flashcards'; // 'flashcards' | 'notes' | 'tips'
  let examFilter = 'all';
  let tipStatusFilter = 'all'; // 'all' | 'saved' | 'understood' | 'later'
  let searchQuery = '';
  let cardIdx = 0;
  let flipped = false;

  function render() {
    const filteredCards = (cachedFlashcards || []).filter(
      (c) => examFilter === 'all' || c.examId === examFilter
    );
    if (cardIdx >= filteredCards.length) cardIdx = 0;
    const currentCard = filteredCards[cardIdx] || null;
    const cardStatus = currentCard ? state.flashcardStatus[currentCard.id] : null;

    const filteredNotes = (cachedNotes || []).filter((n) => {
      if (examFilter !== 'all' && n.examId !== examFilter) return false;
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        pick(n.title).toLowerCase().includes(q) ||
        pick(n.body).toLowerCase().includes(q) ||
        (n.subject || '').toLowerCase().includes(q)
      );
    });

    const allTips = getAllTips() || [];
    const filteredTips = allTips.filter((tp) => {
      if (examFilter !== 'all' && tp.examId !== 'all' && tp.examId !== examFilter) return false;
      const rec = getTipRecord(tp.id);
      if (tipStatusFilter === 'saved' && !rec.saved) return false;
      if (tipStatusFilter === 'understood' && rec.status !== 'understood') return false;
      if (tipStatusFilter === 'later' && rec.status !== 'later') return false;
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        (tp.title?.en || '').toLowerCase().includes(q) ||
        (tp.title?.ml || '').toLowerCase().includes(q) ||
        (tp.trick?.en || '').toLowerCase().includes(q) ||
        (tp.trick?.ml || '').toLowerCase().includes(q) ||
        (tp.example?.en || '').toLowerCase().includes(q) ||
        (tp.example?.ml || '').toLowerCase().includes(q) ||
        getTipSubjectLabel(tp).toLowerCase().includes(q)
      );
    });

    container.innerHTML = `
      <section class="stack" aria-labelledby="study-heading">
        <div class="card">
          <div class="row-between" style="flex-wrap: wrap; gap: 10px;">
            <div>
              <h1 id="study-heading" tabindex="-1">${t('tiles.studyTitle')}</h1>
              <p>${t('tiles.studyDesc')}</p>
            </div>
            <div class="row" role="tablist" aria-label="Study material type" style="flex-wrap: wrap;">
              <button type="button" class="btn ${activeTab === 'flashcards' ? 'btn-primary' : ''}" role="tab" aria-selected="${activeTab === 'flashcards'}" id="tab-fc">Flashcards (${filteredCards.length})</button>
              <button type="button" class="btn ${activeTab === 'notes' ? 'btn-primary' : ''}" role="tab" aria-selected="${activeTab === 'notes'}" id="tab-notes">Study Notes (${filteredNotes.length})</button>
              <button type="button" class="btn ${activeTab === 'tips' ? 'btn-primary' : ''}" role="tab" aria-selected="${activeTab === 'tips'}" id="tab-tips">💡 ${escapeHTML(t('tips.tipsBookTitle'))} (${filteredTips.length})</button>
            </div>
          </div>

          <div class="form-grid" style="margin-top: 14px;">
            <div class="field">
              <label for="st-exam-filter">Filter by Examination</label>
              <select id="st-exam-filter" class="select">
                <option value="all" ${examFilter === 'all' ? 'selected' : ''}>All Examinations</option>
                ${exams.map((ex) => `<option value="${ex.id}" ${examFilter === ex.id ? 'selected' : ''}>${escapeHTML(pick(ex.name))}</option>`).join('')}
              </select>
            </div>

            ${activeTab === 'tips' ? `
              <div class="field">
                <label for="st-tip-status">${escapeHTML(t('tips.filterStatusLabel'))}</label>
                <select id="st-tip-status" class="select">
                  <option value="all" ${tipStatusFilter === 'all' ? 'selected' : ''}>${escapeHTML(t('tips.filterAll'))}</option>
                  <option value="saved" ${tipStatusFilter === 'saved' ? 'selected' : ''}>★ ${escapeHTML(t('tips.filterSaved'))}</option>
                  <option value="understood" ${tipStatusFilter === 'understood' ? 'selected' : ''}>✓ ${escapeHTML(t('tips.filterUnderstood'))}</option>
                  <option value="later" ${tipStatusFilter === 'later' ? 'selected' : ''}>⏰ ${escapeHTML(t('tips.filterLater'))}</option>
                </select>
              </div>
            ` : ''}

            ${activeTab === 'notes' || activeTab === 'tips' ? `
              <div class="field">
                <label for="st-search">${activeTab === 'tips' ? escapeHTML(t('tips.searchTipsLabel')) : 'Search Study Notes'}</label>
                <input type="search" id="st-search" class="input" value="${escapeHTML(searchQuery)}" placeholder="${activeTab === 'tips' ? escapeHTML(t('tips.searchTipsPlaceholder')) : 'Search formulas, articles, dates, theories...'}">
              </div>
            ` : ''}
          </div>
        </div>

        ${activeTab === 'flashcards' ? `
          <div class="card stack">
            ${!currentCard ? '<p>No flashcards match this examination filter.</p>' : `
              <div class="row-between">
                <span class="badge badge-primary">Card ${cardIdx + 1} of ${filteredCards.length} · ${escapeHTML(currentCard.subject)}</span>
                ${cardStatus ? `<span class="badge ${cardStatus === 'known' ? 'badge-success' : 'badge-warning'}">${cardStatus === 'known' ? 'Known' : 'Needs Revision'}</span>` : ''}
              </div>

              <div class="card" id="flashcard-face" tabindex="-1" style="min-height: 170px; display:flex; flex-direction:column; justify-content:center; align-items:center; text-align:center; background: var(--bg-surface-alt);">
                <span class="field-hint" style="margin-bottom: 8px;">${flipped ? 'Answer / Explanation' : 'Concept / Prompt'}</span>
                <div style="font-size: var(--text-xl); font-weight: 700; white-space: pre-line; max-width: 60ch;">
                  ${escapeHTML(flipped ? pick(currentCard.back) : pick(currentCard.front))}
                </div>
              </div>

              <div class="row-between">
                <div class="row">
                  <button type="button" class="btn btn-primary" id="fc-flip-btn">${flipped ? 'Show Prompt' : 'Flip Card to See Answer'}</button>
                  <button type="button" class="btn btn-secondary" id="fc-known-btn">I Know This</button>
                  <button type="button" class="btn" id="fc-revise-btn">Revise Again</button>
                </div>
                <div class="row">
                  <button type="button" class="btn" id="fc-prev-btn" ${cardIdx === 0 ? 'disabled' : ''}>Previous</button>
                  <button type="button" class="btn" id="fc-next-btn" ${cardIdx >= filteredCards.length - 1 ? 'disabled' : ''}>Next</button>
                </div>
              </div>
            `}
          </div>
        ` : activeTab === 'notes' ? `
          <div class="stack">
            ${filteredNotes.length === 0 ? '<div class="card"><p>No study notes match your search.</p></div>' : filteredNotes
              .map(
                (n) => `
                  <article class="card">
                    <div class="row-between" style="margin-bottom: 6px;">
                      <h2 style="margin:0; font-size: var(--text-lg);">${escapeHTML(pick(n.title))}</h2>
                      <span class="badge">${escapeHTML(pick(getExamById(n.examId)?.name))} · ${escapeHTML(n.subject)}</span>
                    </div>
                    <p style="white-space: pre-line; color: var(--text-primary); margin-bottom: 0;">${escapeHTML(pick(n.body))}</p>
                  </article>
                `
              )
              .join('')}
          </div>
        ` : `
          <div class="stack">
            ${filteredTips.length === 0
              ? `<div class="card"><p style="margin-bottom: 0;">${escapeHTML(t('tips.noTipsMatch'))}</p></div>`
              : filteredTips.map((tp) => renderTipCardHTML(tp, { showSubject: true, showStatusBadge: true })).join('')}
          </div>
        `}

        <div class="row">
          <button type="button" class="btn btn-secondary" id="st-planner-btn">${t('tiles.plannerTitle')}</button>
          <button type="button" class="btn btn-secondary" id="st-focus-btn">${t('tiles.focusTitle')}</button>
          <button type="button" class="btn btn-secondary" id="st-challenges-btn">${t('tiles.challengesTitle')}</button>
          <button type="button" class="btn" id="st-home-btn">${t('result.backHome')}</button>
        </div>
      </section>
    `;

    container.querySelector('#tab-fc').addEventListener('click', () => { activeTab = 'flashcards'; render(); restoreFocus(container, '#tab-fc'); });
    container.querySelector('#tab-notes').addEventListener('click', () => { activeTab = 'notes'; render(); restoreFocus(container, '#tab-notes'); });
    container.querySelector('#tab-tips').addEventListener('click', () => { activeTab = 'tips'; render(); restoreFocus(container, '#tab-tips'); });

    // WAI-ARIA keyboard arrow navigation (ArrowLeft / ArrowRight / Home / End) for Study tabs
    const tabList = container.querySelector('[role="tablist"]');
    const tabOrder = [
      { id: '#tab-fc', name: 'flashcards' },
      { id: '#tab-notes', name: 'notes' },
      { id: '#tab-tips', name: 'tips' },
    ];
    tabList?.addEventListener('keydown', (e) => {
      const curIdx = tabOrder.findIndex((tItem) => tItem.name === activeTab);
      if (curIdx < 0) return;
      let nextIdx = -1;
      if (e.key === 'ArrowRight') nextIdx = (curIdx + 1) % tabOrder.length;
      else if (e.key === 'ArrowLeft') nextIdx = (curIdx - 1 + tabOrder.length) % tabOrder.length;
      else if (e.key === 'Home') nextIdx = 0;
      else if (e.key === 'End') nextIdx = tabOrder.length - 1;
      if (nextIdx >= 0) {
        e.preventDefault();
        activeTab = tabOrder[nextIdx].name;
        render();
        restoreFocus(container, tabOrder[nextIdx].id);
      }
    });
    container.querySelector('#st-exam-filter').addEventListener('change', (e) => {
      examFilter = e.target.value;
      cardIdx = 0;
      flipped = false;
      render();
      restoreFocus(container, '#st-exam-filter');
    });
    container.querySelector('#st-tip-status')?.addEventListener('change', (e) => {
      tipStatusFilter = e.target.value;
      render();
      restoreFocus(container, '#st-tip-status');
    });

    if (activeTab === 'tips') {
      wireTipCardActions(container, { onUpdate: () => render() });
    }

    const searchInput = container.querySelector('#st-search');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        searchQuery = e.target.value;
        render();
        const inp = container.querySelector('#st-search');
        if (inp) {
          inp.focus();
          inp.setSelectionRange(inp.value.length, inp.value.length);
        }
      });
    }

    if (activeTab === 'flashcards' && currentCard) {
      container.querySelector('#fc-flip-btn').addEventListener('click', () => {
        flipped = !flipped;
        render();
        const face = container.querySelector('#flashcard-face');
        announce(flipped ? `Answer: ${pick(currentCard.back)}` : `Prompt: ${pick(currentCard.front)}`);
        moveFocus(face, { scroll: false });
      });

      container.querySelector('#fc-known-btn').addEventListener('click', () => {
        state.flashcardStatus[currentCard.id] = 'known';
        persistState();
        announce('Marked as known.');
        if (cardIdx < filteredCards.length - 1) {
          cardIdx += 1;
          flipped = false;
        }
        render();
      });

      container.querySelector('#fc-revise-btn').addEventListener('click', () => {
        state.flashcardStatus[currentCard.id] = 'revise';
        persistState();
        announce('Marked for revision.');
        if (cardIdx < filteredCards.length - 1) {
          cardIdx += 1;
          flipped = false;
        }
        render();
      });

      container.querySelector('#fc-prev-btn').addEventListener('click', () => {
        if (cardIdx > 0) { cardIdx -= 1; flipped = false; render(); moveFocus(container.querySelector('#flashcard-face'), { scroll: false }); }
      });
      container.querySelector('#fc-next-btn').addEventListener('click', () => {
        if (cardIdx < filteredCards.length - 1) { cardIdx += 1; flipped = false; render(); moveFocus(container.querySelector('#flashcard-face'), { scroll: false }); }
      });
    }

    container.querySelector('#st-planner-btn').addEventListener('click', () => navigate('planner'));
    container.querySelector('#st-focus-btn').addEventListener('click', () => navigate('focus'));
    container.querySelector('#st-challenges-btn').addEventListener('click', () => navigate('challenges'));
    container.querySelector('#st-home-btn').addEventListener('click', () => navigate('home'));
  }

  render();
}
