import test from "node:test";
import assert from "node:assert/strict";
import { begin, publicSession, grade, checkpoint } from "../backend/examLogic.js";
import { createExamService } from "../backend/examService.js";

const quiz = { id: "q", createdBy: "teacher", duration: 10, title: "A test", status: "published" };
const item = {
  id: "a",
  questionText: "Choose two",
  options: ["One", "Two"],
  correctIndex: 1,
  explanation: "Two is correct",
};
const start = () => begin(quiz, [item], "student", "attempt", 1000);
test("closed, empty, incomplete and draft quizzes stay unavailable", () => {
  for (const [q, items] of [
    [{ ...quiz, deadline: 500 }, [item]],
    [quiz, []],
    [quiz, [{ ...item, correctIndex: -1 }]],
    [{ ...quiz, status: "draft" }, [item]],
  ]) {
    assert.throws(() => begin(q, items, "s", "id", 1000), { status: 409 });
  }
});
test("server sets duration and caps it at the closing time", () => {
  assert.equal(start().endsAt, 601000);
  assert.equal(
    begin({ ...quiz, deadline: { toMillis: () => 1200 } }, [item], "s", "id", 1000).endsAt,
    1200,
  );
});
test("no explanation or answer key travels in an active session", () => {
  const q = publicSession(start(), 1100).questions[0];
  assert.equal(q.correctIndex, undefined);
  assert.equal(q.explanation, undefined);
});
test("grades use the original key and ignore invented scores and invalid choices", () => {
  const session = checkpoint(
    start(),
    { revision: 1, score: 99, correctIndex: 0, answers: { a: 5, b: 0 } },
    1500,
  );
  const { attempt, review } = grade(session, 1600);
  assert.equal(attempt.total, 1);
  assert.equal(attempt.score, 0);
  assert.deepEqual(review.answers, {});
});
test("answers can be cleared and older checkpoints cannot overwrite them", () => {
  const saved = checkpoint(
    start(),
    { revision: 2, answers: { a: 1 }, confidence: { a: "Sure" }, activityCount: 5 },
    1500,
  );
  assert.equal(grade(saved, 1600).attempt.analysis.correctSure, 1);
  assert.equal(checkpoint(saved, { revision: 1 }, 1700), saved);
  const cleared = checkpoint(saved, { revision: 3, answers: {} }, 1800);
  assert.equal(grade(cleared, 1900).attempt.score, 0);
  assert.equal(grade(cleared, 1900).attempt.suspiciousActivity, true);
});
test("late answers are ignored, including at the exact deadline", () => {
  const s = start();
  assert.equal(checkpoint(s, { revision: 2, answers: { a: 1 } }, s.endsAt), s);
  assert.equal(grade(s, s.endsAt + 1).attempt.submittedAt, s.endsAt);
});

// Small sequential Firestore double. Real contention and access rules need a staging project.
function fixture() {
  const records = new Map([
    ["quizzes/q", quiz],
    ["quizzes/q/questions/a", item],
  ]);
  const read = (path) => ({
    data: () => structuredClone(records.get(path)),
    exists: records.has(path),
  });
  let count = 0;
  function collection(path) {
    const doc = (id = String(++count)) => ({
      id,
      path: path + "/" + id,
      collection: (key) => collection(path + "/" + id + "/" + key),
      get: async () => read(path + "/" + id),
    });
    const docs = () =>
      Array.from(records.keys())
        .filter((k) => k.startsWith(path + "/") && !k.slice(path.length + 1).includes("/"))
        .map((k) => ({ id: k.split("/").pop(), ref: doc(k.split("/").pop()), ...read(k) }));
    return {
      doc,
      get: async () => ({ docs: docs() }),
      where: (key, op, n) => ({
        limit: (max) => ({
          get: async () => ({
            docs: docs()
              .filter((d) => d.data()[key] <= n)
              .slice(0, max),
          }),
        }),
      }),
    };
  }
  const db = {
    collection,
    runTransaction: (fn) =>
      fn({
        get: (ref) => ref.get(),
        set: (ref, data) => records.set(ref.path, data),
        create: (ref, data) => {
          assert(!records.has(ref.path));
          records.set(ref.path, structuredClone(data));
        },
        update: (ref, patch) =>
          records.set(ref.path, { ...records.get(ref.path), ...structuredClone(patch) }),
        delete: (ref) => records.delete(ref.path),
      }),
  };
  return { ...createExamService(db), records };
}
test("resume uses the saved work and original key even after teacher edits", async () => {
  const { run, results, records } = fixture();
  const { id } = await run("s", "q", "start");
  await run("s", "q", "save", { id, revision: 1, answers: { a: 1 } });
  records.set("quizzes/q/questions/a", { ...item, correctIndex: 0 });
  const resumed = await run("s", "q", "start");
  assert.equal(resumed.id, id);
  assert.equal(resumed.progress.answers.a, 1);
  await run("s", "q", "submit", { id, revision: 2, answers: { a: 1 } });
  assert.equal((await results("s", id)).score, 1);
});
test("submission retries return the same grade, private to the student", async () => {
  const { run, results, records } = fixture();
  const { id } = await run("s", "q", "start");
  const submit = (answers) => run("s", "q", "submit", { id, revision: 1, answers });
  assert.deepEqual(await submit({ a: 1 }), await submit({ a: 0 }));
  assert.equal((await results("s", id)).score, 1);
  await assert.rejects(results("other", id), { status: 404 });
  await assert.rejects(run("other", "q", "submit", { id, revision: 3 }), { status: 409 });
  assert.equal([...records.keys()].filter((k) => /^attempts\/[^/]+$/.test(k)).length, 1);
});
test("expired sessions finalize once from the last valid checkpoint", async () => {
  const { run, closeExpired, results, records } = fixture();
  const { id } = await run("s", "q", "start");
  await run("s", "q", "save", { id, revision: 1, answers: { a: 1 } });
  const k = [...records.keys()].find((k) => k.startsWith("activeExams/"));
  records.get(k).endsAt = Date.now() - 5;
  await closeExpired();
  await closeExpired();
  assert.equal(records.has(k), false);
  assert.deepEqual(await run("s", "q", "submit", { id, revision: 2, answers: { a: 0 } }), {
    resultId: id,
  });
  assert.equal((await results("s", id)).score, 1);
});

test("one-attempt exams prevent retakes and postpone solutions until closing", async () => {
  const { run, results, records } = fixture();
  records.set("quizzes/q", { ...quiz, singleAttempt: true, deadline: Date.now() + 60000 });
  const { id } = await run("s", "q", "start");
  await run("s", "q", "submit", { id, revision: 1, answers: { a: 1 } });
  assert.deepEqual(await run("s", "q", "start"), { resultId: id });
  const pending = await results("s", id);
  assert.equal(pending.score, 1);
  assert.deepEqual(pending.questions, []);
  records.get("attempts/" + id).reviewAfter = Date.now() - 1;
  assert.equal((await results("s", id)).questions[0].correctIndex, 1);
});

test("a save retry is idempotent, but a changed answer with the same revision conflicts", async () => {
  const { run } = fixture();
  const { id } = await run("s", "q", "start");
  const save = (input) => run("s", "q", "save", input);
  const draft = { id, writer: "a", baseRevision: 0, revision: 2, answers: { a: 1 } };
  assert.equal((await save(draft)).revision, 2);
  assert.equal((await save({ ...draft })).revision, 2);
  await assert.rejects(save({ ...draft, answers: { a: 0 } }), { status: 409 });
  await assert.rejects(save({ ...draft, writer: "b" }), { status: 409 });
  await assert.rejects(save({ ...draft, revision: 1 }), { status: 409 });
  assert.deepEqual((await run("s", "q", "start")).progress.answers, { a: 1 });
});

test("stale tabs cannot save or submit even with a higher local revision", async () => {
  const { run, results } = fixture();
  const { id } = await run("s", "q", "start");
  const a = { id, writer: "a", baseRevision: 0, answers: { a: 0 } };
  const b = { id, writer: "b", baseRevision: 0, answers: { a: 1 } };
  await run("s", "q", "save", { ...a, revision: 2 });
  await run("s", "q", "save", { ...a, revision: 4 });
  for (const action of ["save", "submit"])
    await assert.rejects(run("s", "q", action, { ...b, revision: 8 }), { status: 409 });
  const resumed = await run("s", "q", "start");
  const next = { ...b, baseRevision: resumed.revision };
  await run("s", "q", "save", { ...next, revision: 6 });
  await assert.rejects(run("s", "q", "save", { ...a, revision: 7 }), { status: 409 });
  await run("s", "q", "submit", { ...next, revision: 8 });
  assert.equal((await results("s", id)).score, 1);
});

test("confidence is ignored on skips, including old checkpoints and cleared answers", () => {
  for (const confidence of ["Sure", "Guess"]) {
    const s = checkpoint(start(), { revision: 1, confidence: { a: confidence }, answers: { a: 0 } }, 1100);
    assert.equal(grade(s, 1200).attempt.analysis["wrong" + confidence], 1);
    const cleared = checkpoint(s, { revision: 2, confidence: { a: confidence }, answers: {} }, 1300);
    assert.deepEqual(cleared.progress.confidence, {});
    cleared.progress.confidence.a = confidence;
    assert.equal(grade(cleared, 1400).attempt.analysis["wrong" + confidence], 0);
  }
});
