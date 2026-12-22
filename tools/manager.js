// PREPSPHERE Standalone Accessible Question Bank Manager
// Supports JSON + Excel-compatible CSV import/export, duplicate detection, and validation.

const LETTERS = ['A', 'B', 'C', 'D'];
let questions = [];

const $ = (id) => document.getElementById(id);

function announce(msg) {
  const live = $('mgr-live');
  live.textContent = '';
  setTimeout(() => { live.textContent = msg; }, 50);
  const st = $('mgr-status');
  st.textContent = msg;
  st.classList.remove('hidden');
}

function escapeHTML(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// RFC-4180 CSV parser (handles quoted cells with commas and newlines)
function parseCSV(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') { cell += '"'; i++; }
      else if (ch === '"') inQuotes = false;
      else cell += ch;
    } else {
      if (ch === '"') inQuotes = true;
      else if (ch === ',') { row.push(cell); cell = ''; }
      else if (ch === '\r' && next === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; i++; }
      else if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
      else cell += ch;
    }
  }
  if (cell.length || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

function csvToQuestions(csvText) {
  const rows = parseCSV(csvText);
  if (rows.length < 2) return [];
  const headers = rows[0].map((h) => h.trim().toLowerCase());
  const col = (r, name) => {
    const i = headers.indexOf(name);
    return i >= 0 ? (r[i] || '').trim() : '';
  };

  return rows.slice(1).map((r, idx) => {
    const q = {
      id: col(r, 'id') || `IMPORT-${Date.now()}-${idx + 1}`,
      exams: (col(r, 'exams') || 'kerala-psc').split(/[;|]/).map((s) => s.trim()).filter(Boolean),
      subject: col(r, 'subject') || 'gk',
      topic: { en: col(r, 'topic') || 'General', ml: col(r, 'topic_ml') || col(r, 'topic') || 'General' },
      difficulty: (col(r, 'difficulty') || 'medium').toLowerCase(),
      answer: (col(r, 'answer') || 'A').toUpperCase(),
      isPYQ: col(r, 'is_pyq').toLowerCase() === 'true' || col(r, 'is_pyq') === '1',
      year: col(r, 'year') ? Number(col(r, 'year')) : undefined,
      verified: col(r, 'verified').toLowerCase() !== 'false',
      needsReview: col(r, 'needs_review').toLowerCase() === 'true',
      source: col(r, 'source') || '',
      permittedLanguages: [],
    };
    const enQ = col(r, 'en_question');
    if (enQ) {
      q.permittedLanguages.push('en');
      q.en = {
        question: enQ,
        options: [col(r, 'en_a'), col(r, 'en_b'), col(r, 'en_c'), col(r, 'en_d')],
        hint: col(r, 'en_hint'),
        explanation: col(r, 'en_explanation'),
      };
    }
    const mlQ = col(r, 'ml_question');
    if (mlQ) {
      q.permittedLanguages.push('ml');
      q.ml = {
        question: mlQ,
        options: [col(r, 'ml_a'), col(r, 'ml_b'), col(r, 'ml_c'), col(r, 'ml_d')],
        hint: col(r, 'ml_hint'),
        explanation: col(r, 'ml_explanation'),
      };
    }
    return q;
  });
}

function renderTable() {
  $('q-count').textContent = String(questions.length);
  const tbody = $('q-table-body');
  if (!questions.length) {
    tbody.innerHTML = '<tr><td colspan="6">No questions loaded yet. Load an existing pack, import CSV/JSON, or add one above.</td></tr>';
    return;
  }
  tbody.innerHTML = questions
    .map((q, idx) => {
      const preview = (q.en?.question || q.ml?.question || '(empty)').slice(0, 90);
      const status = q.needsReview ? 'Needs Review' : q.verified ? (q.isPYQ ? 'Verified PYQ' : 'Verified Model') : 'Unverified';
      return `
        <tr>
          <th scope="row">${escapeHTML(q.id)}</th>
          <td>${escapeHTML((q.exams || []).join(', '))} / ${escapeHTML(q.subject)}</td>
          <td>${escapeHTML(preview)}</td>
          <td><strong>${escapeHTML(q.answer)}</strong></td>
          <td>${escapeHTML(status)}</td>
          <td>
            <div class="row">
              <button type="button" class="btn btn-sm" data-edit="${idx}">Edit</button>
              <button type="button" class="btn btn-sm btn-danger" data-del="${idx}">Delete</button>
            </div>
          </td>
        </tr>
      `;
    })
    .join('');

  tbody.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => loadIntoForm(Number(b.dataset.edit))));
  tbody.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', () => {
    const i = Number(b.dataset.del);
    const removed = questions.splice(i, 1)[0];
    renderTable();
    announce(`Deleted question ${removed?.id}.`);
  }));
}

function loadIntoForm(idx) {
  const q = questions[idx];
  if (!q) return;
  $('edit-index').value = String(idx);
  $('f-id').value = q.id || '';
  $('f-exams').value = (q.exams || []).join(', ');
  $('f-subject').value = q.subject || '';
  $('f-topic').value = typeof q.topic === 'object' ? (q.topic.en || '') : (q.topic || '');
  $('f-difficulty').value = q.difficulty || 'medium';
  $('f-answer').value = q.answer || 'A';
  $('f-source').value = q.source || '';
  $('f-year').value = q.year || '';
  $('f-pyq').checked = Boolean(q.isPYQ);
  $('f-verified').checked = Boolean(q.verified);
  $('f-needsreview').checked = Boolean(q.needsReview);
  $('f-noshuffle').checked = Boolean(q.noShuffle);

  $('f-en-q').value = q.en?.question || '';
  $('f-en-a').value = q.en?.options?.[0] || '';
  $('f-en-b').value = q.en?.options?.[1] || '';
  $('f-en-c').value = q.en?.options?.[2] || '';
  $('f-en-d').value = q.en?.options?.[3] || '';
  $('f-en-hint').value = q.en?.hint || '';
  $('f-en-exp').value = q.en?.explanation || '';

  $('f-ml-q').value = q.ml?.question || '';
  $('f-ml-a').value = q.ml?.options?.[0] || '';
  $('f-ml-b').value = q.ml?.options?.[1] || '';
  $('f-ml-c').value = q.ml?.options?.[2] || '';
  $('f-ml-d').value = q.ml?.options?.[3] || '';
  $('f-ml-hint').value = q.ml?.hint || '';
  $('f-ml-exp').value = q.ml?.explanation || '';

  $('f-id').focus();
  announce(`Loaded ${q.id} into form for editing.`);
}

function runQualityCheck() {
  const issues = [];
  const seenIds = new Set();
  const seenTexts = new Map();

  questions.forEach((q, i) => {
    const label = `#${i + 1} (${q.id || 'no-id'})`;
    if (!q.id) issues.push(`${label}: Missing permanent ID.`);
    else if (seenIds.has(q.id)) issues.push(`${label}: Duplicate ID "${q.id}".`);
    else seenIds.add(q.id);

    if (!LETTERS.includes(String(q.answer || '').toUpperCase())) {
      issues.push(`${label}: Invalid answer "${q.answer}". Must be A, B, C, or D.`);
    }
    if (!q.en && !q.ml) issues.push(`${label}: Must have English or Malayalam question text.`);

    for (const lang of ['en', 'ml']) {
      if (!q[lang]) continue;
      if (!q[lang].question?.trim()) issues.push(`${label} (${lang}): Missing question text.`);
      if (!Array.isArray(q[lang].options) || q[lang].options.filter((o) => String(o || '').trim()).length !== 4) {
        issues.push(`${label} (${lang}): Must have 4 non-empty options.`);
      }
      if (!q[lang].explanation?.trim()) {
        issues.push(`${label} (${lang}): Missing explanation (recommended).`);
      }
    }

    const norm = (q.en?.question || q.ml?.question || '').toLowerCase().replace(/\s+/g, ' ').trim();
    if (norm && seenTexts.has(norm)) {
      issues.push(`${label}: Possible duplicate text with ${seenTexts.get(norm)}.`);
    } else if (norm) {
      seenTexts.set(norm, q.id);
    }
  });

  const out = $('qc-output');
  if (!issues.length) {
    out.innerHTML = `<div class="alert alert-success">All ${questions.length} questions passed quality checks with zero issues!</div>`;
    announce(`Quality check passed for all ${questions.length} questions.`);
  } else {
    out.innerHTML = `
      <div class="alert alert-warning">
        <strong>Found ${issues.length} item(s) to review:</strong>
        <ul>${issues.map((m) => `<li>${escapeHTML(m)}</li>`).join('')}</ul>
      </div>
    `;
    announce(`Quality check found ${issues.length} issues.`);
  }
}

// Form submission
$('q-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const q = {
    id: $('f-id').value.trim(),
    exams: $('f-exams').value.split(',').map((s) => s.trim()).filter(Boolean),
    subject: $('f-subject').value.trim(),
    topic: { en: $('f-topic').value.trim() || 'General', ml: $('f-topic').value.trim() || 'General' },
    difficulty: $('f-difficulty').value,
    answer: $('f-answer').value,
    permittedLanguages: [],
    isPYQ: $('f-pyq').checked,
    year: $('f-year').value ? Number($('f-year').value) : undefined,
    verified: $('f-verified').checked,
    needsReview: $('f-needsreview').checked,
    noShuffle: $('f-noshuffle').checked || undefined,
    source: $('f-source').value.trim(),
  };

  if ($('f-en-q').value.trim()) {
    q.permittedLanguages.push('en');
    q.en = {
      question: $('f-en-q').value.trim(),
      options: [$('f-en-a').value.trim(), $('f-en-b').value.trim(), $('f-en-c').value.trim(), $('f-en-d').value.trim()],
      hint: $('f-en-hint').value.trim(),
      explanation: $('f-en-exp').value.trim(),
    };
  }
  if ($('f-ml-q').value.trim()) {
    q.permittedLanguages.push('ml');
    q.ml = {
      question: $('f-ml-q').value.trim(),
      options: [$('f-ml-a').value.trim(), $('f-ml-b').value.trim(), $('f-ml-c').value.trim(), $('f-ml-d').value.trim()],
      hint: $('f-ml-hint').value.trim(),
      explanation: $('f-ml-exp').value.trim(),
    };
  }

  const editIdx = Number($('edit-index').value);
  if (editIdx >= 0 && editIdx < questions.length) {
    if (questions[editIdx].images) q.images = questions[editIdx].images;
    questions[editIdx] = q;
    announce(`Updated question ${q.id}.`);
  } else {
    questions.push(q);
    announce(`Added question ${q.id}.`);
  }
  $('edit-index').value = '-1';
  $('q-form').reset();
  renderTable();
});

$('clear-form-btn').addEventListener('click', () => {
  $('edit-index').value = '-1';
  $('q-form').reset();
});

$('load-pack-btn').addEventListener('click', async () => {
  const file = $('load-pack-select').value;
  if (!file) return;
  try {
    const res = await fetch(`../data/questions/${file}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    questions = await res.json();
    renderTable();
    announce(`Loaded ${questions.length} questions from ${file}.`);
  } catch (err) {
    announce(`Could not load ${file}: ${err.message}`);
  }
});

$('import-file-input').addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const text = await file.text();
    let incoming = [];
    if (file.name.toLowerCase().endsWith('.csv')) {
      incoming = csvToQuestions(text);
    } else {
      const parsed = JSON.parse(text);
      incoming = Array.isArray(parsed) ? parsed : (parsed.questions || []);
    }
    questions = questions.concat(incoming);
    renderTable();
    announce(`Imported ${incoming.length} questions from ${file.name}. Run Quality Check to verify.`);
  } catch (err) {
    announce(`Import failed: ${err.message}`);
  }
});

$('download-csv-tpl').addEventListener('click', () => {
  const header = 'id,exams,subject,topic,difficulty,answer,is_pyq,year,verified,source,en_question,en_a,en_b,en_c,en_d,en_hint,en_explanation,ml_question,ml_a,ml_b,ml_c,ml_d,ml_hint,ml_explanation';
  const sample = 'PSC-SAMPLE-001,kerala-psc,gk,Kerala History,easy,B,true,2024,true,"Kerala PSC LDC 2024 Final Key","In which year was Aruvippuram Prathishta held?","1885","1888","1891","1903","Late 1880s","Held on Maha Shivaratri in 1888.","അരുവിപ്പുറം പ്രതിഷ്ഠ നടന്ന വർഷം?","1885","1888","1891","1903","1880-കളുടെ അവസാനം","1888-ലെ മഹാശിവരാത്രി നാളിൽ നടന്നു."';
  const blob = new Blob(['\uFEFF' + header + '\n' + sample + '\n'], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'prepsphere-question-template.csv';
  a.click();
  URL.revokeObjectURL(url);
  announce('Excel-compatible CSV template downloaded.');
});

$('export-json-btn').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(questions, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `prepsphere-pack-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
  announce(`Exported ${questions.length} questions as JSON.`);
});

$('run-qc-btn').addEventListener('click', runQualityCheck);

// Load locally reported issues from main app storage
try {
  const raw = localStorage.getItem('prepsphere_state_v1') || localStorage.getItem('lakshyam_state_v1');
  if (raw) {
    const parsed = JSON.parse(raw);
    const reports = parsed?.reportedIssues || [];
    if (reports.length) {
      $('reported-list').innerHTML = `<ul>${reports.map((r) => `<li><strong>${escapeHTML(r.questionId)}</strong> (${new Date(r.createdAt).toLocaleDateString()}): ${escapeHTML(r.note)}</li>`).join('')}</ul>`;
    }
  }
} catch { /* ignore */ }

renderTable();
