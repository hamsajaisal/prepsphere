// PREPSPHERE Examination Profiles & Official Scoring Engine

let examList = [];

export async function loadExams() {
  const res = await fetch('data/exams/exams.json');
  const data = await res.json();
  examList = data.exams || [];
  return examList;
}

export function getExams() {
  return examList;
}

export function getExamById(examId) {
  return examList.find((e) => e.id === examId) || examList[0] || null;
}

export function getPaperById(examId, paperId) {
  const exam = getExamById(examId);
  if (!exam) return null;
  return exam.papers.find((p) => p.id === paperId) || exam.papers[0] || null;
}

export function getSubjectById(examId, subjectId) {
  const exam = getExamById(examId);
  if (!exam) return null;
  return exam.subjects.find((s) => s.id === subjectId) || null;
}

/**
 * Determine permitted question languages for an exam + optional subject.
 */
export function getPermittedLanguages(examId, subjectId = null) {
  const exam = getExamById(examId);
  if (!exam) return ['en'];
  if (subjectId) {
    const subj = getSubjectById(examId, subjectId);
    if (subj && Array.isArray(subj.permittedLanguages) && subj.permittedLanguages.length) {
      return subj.permittedLanguages;
    }
  }
  return exam.permittedLanguages || ['en'];
}

/**
 * Calculate official exam score using exact exam-specific rules.
 */
export function calculateOfficialScore(paper, { correctCount, wrongCount, unansweredCount }) {
  const marksPerCorrect = paper?.marksCorrect ?? 1;
  const neg = paper?.negativeMark ?? 0;
  const unans = paper?.unansweredMark ?? 0;

  const positiveMarks = correctCount * marksPerCorrect;
  const negativeDeducted = wrongCount * neg;
  const unansweredMarks = unansweredCount * unans;
  const totalMarks = positiveMarks - negativeDeducted + unansweredMarks;

  return {
    positiveMarks: Number(positiveMarks.toFixed(2)),
    negativeDeducted: Number(negativeDeducted.toFixed(2)),
    totalMarks: Number(totalMarks.toFixed(2)),
    maxMarks: (correctCount + wrongCount + unansweredCount) * marksPerCorrect,
  };
}
