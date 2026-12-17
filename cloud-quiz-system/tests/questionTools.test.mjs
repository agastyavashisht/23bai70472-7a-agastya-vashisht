import test from "node:test";
import assert from "node:assert/strict";
import {
  missedQuestions,
  questionMap,
  questionWarnings,
  usableQuestion,
} from "../src/utils/questionTools.js";

const q = {
  id: "a",
  questionText: "Two plus two?",
  options: ["4", "3"],
  correctIndex: 0,
};
const questions = [q, { ...q, id: "b", correctIndex: "1" }, { ...q, id: "c" }];

test("practice is unavailable while the server is withholding review", () => {
  assert.deepEqual(missedQuestions({ questions, reviewPending: true }), []);
  assert.deepEqual(missedQuestions({}), []);
  assert.deepEqual(
    missedQuestions({ questions: [{ ...q, correctIndex: undefined }] }),
    [],
  );
});

test("practice includes skipped and incorrect answers without changing the original attempt", () => {
  const result = { questions, answers: { a: 0, b: 0 }, score: 1 };
  const before = structuredClone(result);
  assert.deepEqual(
    missedQuestions(result).map((x) => x.id),
    ["b", "c"],
  );
  assert.deepEqual(result, before);
  assert.deepEqual(
    missedQuestions({ questions, answers: { a: "0", b: 1, c: 0 } }),
    [],
  );
});

test("quiz checks catch duplicate answers and reordered repeats without changing the key", () => {
  const reversed = { ...q, options: ["3", "4"], correctIndex: 1 };
  const issues = questionWarnings([
    q,
    reversed,
    { ...q, options: ["x", " x "] },
  ]);
  assert.match(issues[0], /Question 2 repeats question 1/);
  assert.match(issues[1], /Question 3 has repeated/);
  assert.equal(q.options[q.correctIndex], "4");
  assert.deepEqual(questionWarnings([{ ...q, options: ["A", "a"] }]), []);
  for (const correctIndex of [undefined, null, "", -1, 2, false]) {
    assert.equal(usableQuestion({ ...q, correctIndex }), false);
  }
  assert.equal(usableQuestion({ ...q, correctIndex: "0" }), true);
});

test("navigator filters retain original indexes, marked answers and cleared answers", () => {
  const map = questionMap(
    questions,
    { a: 0, b: undefined },
    { a: true, c: true },
  );
  assert.deepEqual(
    map.unanswered.map((r) => r.index),
    [1, 2],
  );
  assert.deepEqual(
    map.marked.map((r) => r.index),
    [0, 2],
  );
  assert.equal(map.all.length, 3);
  assert.equal(map.marked[1].item.id, "c");
});
