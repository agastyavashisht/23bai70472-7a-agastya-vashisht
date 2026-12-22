import test from "node:test";
import assert from "node:assert/strict";
import { createExamService } from "../backend/examService.js";
import { grade } from "../backend/examLogic.js";

function fixture(singleAttempt) {
  const quiz = { singleAttempt, duration: 5, deadline: Date.now() + 600000, title: "QA" };
  const question = { questionText: "Choose", options: ["A", "B"], correctIndex: 0 };
  const rows = new Map([["quizzes/q", quiz]]);
  const collection = path => ({
    path,
    doc: (id = "attempt") => ({
      id, path: path + "/" + id,
      collection: key => collection(path + "/" + id + "/" + key),
    }),
  });
  const tx = {
    get: async ({ path }) => path.endsWith("/questions")
      ? { docs: [{ id: "item", data: () => question }] }
      : { exists: rows.has(path), data: () => rows.get(path) },
    create: (ref, data) => rows.set(ref.path, data),
    set: (ref, data) => rows.set(ref.path, data),
    delete: ref => rows.delete(ref.path),
  };
  const service = createExamService({ collection, runTransaction: fn => fn(tx) });
  return { rows, run: (action, input) => service.run("student", "q", action, input) };
}

test("graded setup precedes the timer, resume and manual submission", async () => {
  const { rows, run } = fixture(true);
  for (const input of [{}, { cameraReady: true }, { fullscreen: true }]) {
    const reply = await run("start", input);
    assert.equal(reply.requiresSetup, true);
    assert.equal(reply.questions, undefined);
    assert.equal(rows.size, 1);
  }
  const ready = { cameraReady: true, fullscreen: true };
  const first = await run("start", ready);
  assert.equal(first.questions.length, 1);
  assert.equal((await run("start", { id: first.id })).requiresSetup, true);
  assert.equal((await run("start", ready)).endsAt, first.endsAt);
  const input = { id: first.id, revision: 1 };
  await assert.rejects(run("submit", input), { status: 428 });
  assert.equal((await run("submit", { ...input, ...ready })).resultId, first.id);
});

test("practice can start and submit without either permission", async () => {
  const { run } = fixture(false);
  const { id } = await run("start");
  assert.equal((await run("submit", { id, revision: 1 })).resultId, id);
  assert.equal((await run("start")).questions.length, 1);
});

test("activity alerts are independent from face detections", () => {
  for (const activityCount of [1, 4, 5]) {
    const { attempt } = grade({ questions: [], progress: { activityCount } }, 100);
    assert.equal(attempt.suspiciousActivity, activityCount >= 5);
    assert.equal(attempt.aiDetections.length, 0);
  }
});
