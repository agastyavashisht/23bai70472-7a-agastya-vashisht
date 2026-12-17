import { answerStatus } from "./assessment.js";

export function usableQuestion(q) {
  const key = q?.correctIndex;
  return (
    !!q?.questionText?.trim() &&
    Array.isArray(q.options) &&
    q.options.length >= 2 &&
    q.options.every((s) => typeof s === "string" && s.trim()) &&
    (typeof key === "number" ||
      (typeof key === "string" && /^\d+$/.test(key))) &&
    Number.isInteger(Number(key)) &&
    Number(key) >= 0 &&
    Number(key) < q.options.length
  );
}

export function missedQuestions(result) {
  if (!result || result.reviewPending || !Array.isArray(result.questions))
    return [];
  return result.questions.filter(
    (q) =>
      usableQuestion(q) && answerStatus(q, result.answers || {}) !== "Correct",
  );
}

export function questionWarnings(questions) {
  const first = new Map();
  const warnings = [];
  questions.forEach((q, i) => {
    const label = "Question " + (i + 1);
    if (!usableQuestion(q)) {
      warnings.push(
        label + " needs a prompt, answer choices and a correct answer.",
      );
      return;
    }
    const options = q.options.map((s) => s.trim());
    if (new Set(options).size !== options.length)
      warnings.push(label + " has repeated answer choices.");
    const key = JSON.stringify([q.questionText.trim(), options.sort()]);
    if (first.has(key))
      warnings.push(label + " repeats question " + first.get(key) + ".");
    else first.set(key, i + 1);
  });
  return warnings;
}

export function questionMap(questions, answers, marked) {
  const all = questions.map((item, index) => ({ item, index }));
  return {
    all,
    unanswered: all.filter(({ item }) => answers[item.id] === undefined),
    marked: all.filter(({ item }) => marked[item.id]),
  };
}
