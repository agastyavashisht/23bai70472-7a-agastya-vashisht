// Accept numeric strings from older records without treating a missing score as zero.
function numeric(value) {
  return typeof value === "number" || (typeof value === "string" && value.trim()) ? Number(value) : NaN;
}

export function scoreOf(attempt) {
  const score = numeric(attempt.score);
  const total = numeric(attempt.total);
  return Number.isFinite(score) && Number.isFinite(total) && total > 0 && score >= 0 && score <= total
    ? (score / total) * 100
    : null;
}

export const percent = (n) => (Number.isFinite(n) ? Number(n.toFixed(1)) + "%" : "—");

export function summarizeScores(attempts) {
  const scores = attempts.map(scoreOf).filter((value) => value !== null);
  const passed = scores.filter((score) => score >= 50).length;
  const average = scores.length ? scores.reduce((sum, n) => sum + n, 0) / scores.length : null;
  const passRate = scores.length ? (100 * passed) / scores.length : null;
  return { scores, average, passRate, passed };
}

export function quizStatus(quiz, now) {
  if (quiz.status === "draft") return "draft";
  const raw = quiz.deadline?.toMillis?.() ?? quiz.deadline;
  const deadline = Number(raw) || Date.parse(raw);
  return quiz.deadline && deadline <= now ? "closed" : "open";
}

export function matchesQuizFilter(quiz, filter, now) {
  if (filter === "all") return true;
  if (filter === "ai") return Boolean(quiz.aiGenerated);
  if (filter === "manual") return !quiz.aiGenerated;
  return quizStatus(quiz, now) === filter;
}

export function answerStatus(question, answers) {
  const selected = numeric(answers[question.id]);
  if (!Number.isInteger(selected) || selected < 0 || selected >= question.options.length)
    return "Skipped";
  return selected === Number(question.correctIndex) ? "Correct" : "Incorrect";
}
