// PREPSPHERE Credits, Official Sources & Copyright Information

import { t, pick } from '../core/i18n.js';
import { getExams } from '../core/exams.js';
import { getLoadedSourcesSummary } from '../core/questions.js';
import { escapeHTML } from '../core/a11y.js';

export function renderCreditsView(container, { navigate }) {
  const exams = getExams();
  const sources = getLoadedSourcesSummary();

  container.innerHTML = `
    <section class="stack" aria-labelledby="credits-heading">
      <div class="card">
        <h1 id="credits-heading" tabindex="-1">${t('credits.title')}</h1>
        <p>${t('credits.intro')}</p>
        <div class="alert alert-info">${t('credits.copyrightNote')}</div>
      </div>

      <div class="card">
        <h2>${t('credits.officialHeading')}</h2>
        <ul>
          ${exams
            .map(
              (ex) => `
                <li style="margin-bottom: 8px;">
                  <strong>${escapeHTML(pick(ex.name))}</strong> — ${escapeHTML(ex.authority.name)}
                  (<a href="${escapeHTML(ex.authority.url)}" target="_blank" rel="noopener noreferrer">${escapeHTML(ex.authority.url)}</a>)
                </li>
              `
            )
            .join('')}
        </ul>
      </div>

      <div class="card">
        <h2>${t('credits.bankSourcesHeading')}</h2>
        <div class="table-wrap">
          <table class="data-table">
            <caption>Question sources loaded in PREPSPHERE</caption>
            <thead>
              <tr>
                <th scope="col">Source</th>
                <th scope="col">Type</th>
                <th scope="col">Questions</th>
              </tr>
            </thead>
            <tbody>
              ${sources
                .map(
                  (s) => `
                    <tr>
                      <th scope="row">${s.url ? `<a href="${escapeHTML(s.url)}" target="_blank" rel="noopener noreferrer">${escapeHTML(s.name)}</a>` : escapeHTML(s.name)}</th>
                      <td>${s.isPYQ ? 'Official PYQ' : 'Model / Syllabus Practice'}</td>
                      <td>${s.count}</td>
                    </tr>
                  `
                )
                .join('')}
            </tbody>
          </table>
        </div>
      </div>

      <div>
        <button type="button" class="btn" id="cr-back-btn">${t('result.backHome')}</button>
      </div>
    </section>
  `;

  container.querySelector('#cr-back-btn').addEventListener('click', () => navigate('home'));
}
