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
      get: async () => ({ data: () => rows.get(path + "/" + id) }),
      collection: key => collection(path + "/" + id + "/" + key),
    }),
  });
  const tx = {
    get: async ({ path }) => path.endsWith("/questions")
      ? { docs: [{ id: "item", data: () => question }] }
      : { exists: rows.has(path), data: () => rows.get(path) },
    create: (ref, data) => rows.set(ref.path, data),
    update: (ref, data) => rows.set(ref.path, { ...rows.get(ref.path), ...data }),
    set: (ref, data) => rows.set(ref.path, data),
    delete: ref => rows.delete(ref.path),
  };
  const service = createExamService({ collection, runTransaction: fn => fn(tx) });
  return { rows, service, run: (action, input) => service.run("student", "q", action, input) };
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

const ready = { cameraReady: true, fullscreen: true };

test("closed and draft exams fail before asking for permissions", async () => {
  const { rows, run } = fixture(true);
  const quiz = rows.get("quizzes/q");
  quiz.status = "draft";
  await assert.rejects(run("start"), { status: 409 });
  quiz.status = "published";
  quiz.deadline = Date.now() - 100;
  await assert.rejects(run("start"), { status: 409 });
  assert.equal(rows.size, 1);
});

test("a resume shows remaining time without releasing questions or resetting the clock", async () => {
  const { run } = fixture(true);
  const first = await run("start", ready);
  const resume = await run("start", { id: first.id });
  assert.equal(resume.endsAt, first.endsAt);
  assert.equal(resume.serverTime <= resume.endsAt, true);
  assert.equal(resume.progress, undefined);
  assert.equal(resume.questions, undefined);
});

test("retries preserve monitoring history and completed submissions are idempotent", async () => {
  const { run, rows, service } = fixture(true);
  const { id } = await run("start", ready);
  const draft = { id, revision: 1, activityCount: 1,
    aiDetections: [{ timestamp: 100, reasons: ["Multiple faces"] }] };
  await run("save", draft);
  assert.equal((await run("save", draft)).revision, 1);
  await assert.rejects(run("save", { ...draft, index: 2 }), { status: 409 });
  const final = { ...ready, id, revision: 2, aiDetections: [] };
  await run("submit", final);
  assert.equal((await run("submit", final)).resultId, id);
  assert.equal(rows.get("attempts/" + id).aiDetections[0].reasons[0], "Multiple faces");
  await assert.rejects(service.results("other", id), { status: 404 });
  const result = await service.results("student", id);
  assert.equal(result.reviewPending, true);
  assert.equal(result.questions.length, 0);
});

test("timeout grades only previously saved answers, including after camera loss", async () => {
  const { rows, run } = fixture(true);
  const { id } = await run("start", ready);
  await run("save", { id, revision: 1, answers: { item: 0 } });
  const session = [...rows.values()].find(row => row.id === id);
  session.endsAt = Date.now() - 1;
  assert.equal((await run("submit", { id, revision: 2, answers: { item: 1 } })).resultId, id);
  assert.equal(rows.get("attempts/" + id).score, 1);
});

test("reject malformed requests without starting an attempt", async () => {
  const { rows, run } = fixture(false);
  for (const input of [null, [], "invalid"]) {
    await assert.rejects(run("start", input), { status: 400 });
  }
  assert.equal(rows.size, 1);
});
