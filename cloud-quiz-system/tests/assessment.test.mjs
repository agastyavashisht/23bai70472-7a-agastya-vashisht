import test from "node:test";
import assert from "node:assert/strict";
import {
  scoreOf,
  percent,
  summarizeScores,
  answerStatus,
  quizStatus,
  matchesQuizFilter,
} from "../src/utils/assessment.js";

test("average and pass rate exclude ungraded and invalid attempts but include true zeros", () => {
  const attempts = [0, "1", 2, null, undefined, false, "", " ", -1, 3, NaN, Infinity].map((score) => ({
    score,
    total: "2",
  }));
  const { scores, average, passRate, passed } = summarizeScores(attempts);
  assert.deepEqual(scores, [0, 50, 100]);
  assert.equal(average, 50);
  assert.equal(passed, 2);
  assert.equal(percent(passRate), "66.7%");
  assert.equal(scoreOf({ score: 1, total: 0 }), null);
  assert.equal(scoreOf({ score: 1, total: Infinity }), null);
});

test("empty reports distinguish no scores from zero percent", () => {
  const empty = summarizeScores([]);
  assert.equal(percent(empty.average), "—");
  assert.equal(percent(empty.passRate), "—");
  assert.equal(percent(scoreOf({ score: 0, total: 4 })), "0%");
});

test("answer review keeps a valid first option distinct from a skipped answer", () => {
  const question = { id: "a", options: ["one", "two"], correctIndex: 0 };
  for (const a of [null, undefined, "", -1, 2, false])
    assert.equal(answerStatus(question, { a }), "Skipped");
  assert.equal(answerStatus(question, { a: 0 }), "Correct");
  assert.equal(answerStatus(question, { a: "1" }), "Incorrect");
});

test("draft takes priority over deadline and closure starts at the deadline", () => {
  const quiz = { status: "published", deadline: { toMillis: () => 1000 } };
  assert.equal(quizStatus(quiz, 999), "open");
  assert.equal(quizStatus(quiz, 1000), "closed");
  assert.equal(quizStatus({ ...quiz, status: "draft" }, 1000), "draft");
  assert.equal(quizStatus({}, 1000), "open");
  assert.equal(quizStatus({ deadline: "2025-12-31T00:00:00Z" }, Date.UTC(2026, 0, 1)), "closed");
});

test("source and availability filters work independently", () => {
  const quiz = { status: "draft", aiGenerated: true, deadline: 2 };
  for (const filter of ["all", "ai", "draft"]) assert.ok(matchesQuizFilter(quiz, filter, 3));
  for (const filter of ["closed", "manual", "open"]) assert.ok(!matchesQuizFilter(quiz, filter, 3));
});
