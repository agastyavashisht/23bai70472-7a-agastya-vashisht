import test from "node:test";
import assert from "node:assert/strict";
import { memory } from "./memory.mjs";
import { workspaceService } from "../backend/workspaceService.js";
import { classAccess, examGate, scopedStore } from "../backend/classAccess.js";
import { createExamService } from "../backend/examService.js";
import { parseRoster } from "../src/pages/Workspaces/roster.js";
const as = (uid, platform = false) => ({
  uid,
  platform,
  email: uid + "@example.edu",
});
const owner = as("owner"),
  student = as("student"),
  teacher = as("teacher"),
  other = as("other"),
  platform = as("admin", true);
const denied = { status: 403 };
async function setup() {
  const db = memory(),
    run = workspaceService(db);
  const { wid } = await run(owner, {
    action: "create",
    kind: "personal",
    name: "Personal",
  });
  const { cid } = await run(owner, { action: "class", wid, name: "Science" });
  const code = db.records.get("classrooms/" + cid).code;
  return { db, run, cid, wid, code };
}
test("independent teaching needs no platform approval, private enrollment and withdrawal", async () => {
  const { db, run, cid, wid, code } = await setup();
  assert.equal((await run(other, { action: "home" })).spaces.length, 0);
  await assert.rejects(classAccess(db, cid, other), denied);
  await assert.rejects(
    run(other, { action: "roster", wid, cid, emails: [other.email] }),
    denied,
  );
  await run(student, { action: "join", code });
  assert.equal((await classAccess(db, cid, student)).eligible, false);
  const rooms = (await run(student, { action: "home" })).spaces[0].rooms;
  assert.equal(rooms.length, 1);
  assert.equal(rooms[0].people, undefined);
  await run(owner, { action: "rotate", wid, cid });
  await assert.rejects(run(other, { action: "join", code }), { status: 404 });
  await run(owner, { action: "remove", wid, cid, email: student.email });
  await assert.rejects(classAccess(db, cid, student), denied);
});
test("institute verification, staff invitation ownership, expiry, replay, transfer and removal", async () => {
  const db = memory(),
    run = workspaceService(db);
  const { wid } = await run(owner, {
    action: "create",
    kind: "institute",
    name: "College",
  });
  await assert.rejects(
    run(owner, { action: "class", wid, name: "Class" }),
    denied,
  );
  await assert.rejects(
    run(owner, { action: "review", wid, state: "active" }),
    denied,
  );
  await run(platform, { action: "review", wid, state: "active" });
  const invite = () =>
    run(owner, { action: "invite", wid, email: teacher.email });
  const expired = await invite();
  db.records.get("joinLinks/" + expired.code).expires = 1;
  await assert.rejects(run(teacher, { action: "join", ...expired }), {
    status: 404,
  });
  const replaced = await invite();
  const { code } = await invite();
  await assert.rejects(run(teacher, { action: "join", ...replaced }), {
    status: 404,
  });
  await assert.rejects(run(other, { action: "join", code }), denied);
  await run(teacher, { action: "join", code });
  await assert.rejects(run(teacher, { action: "join", code }), { status: 404 });
  const { cid } = await run(teacher, { action: "class", wid, name: "Network" });
  await assert.rejects(
    run(owner, { action: "removeStaff", wid, uid: teacher.uid }),
    { status: 409 },
  );
  await run(owner, { action: "transfer", wid, cid, uid: owner.uid });
  const stale = await invite();
  await run(owner, { action: "removeStaff", wid, uid: teacher.uid });
  await assert.rejects(run(teacher, { action: "join", ...stale }), {
    status: 404,
  });
  await assert.rejects(classAccess(db, cid, teacher), denied);
  await assert.rejects(
    run(teacher, { action: "class", wid, name: "Another" }),
    denied,
  );
  await run(platform, { action: "review", wid, state: "suspended" });
  await assert.rejects(classAccess(db, cid, owner), denied);
});
test("identical quiz IDs in two institutions stay isolated through start, save, resume, results and review", async () => {
  const { db, run, cid, wid, code } = await setup();
  await run(student, { action: "join", code });
  const b = await run(other, {
    action: "create",
    kind: "personal",
    name: "Other",
  });
  const second = await run(other, { action: "class", ...b, name: "English" });
  const codeB = db.records.get("classrooms/" + second.cid).code;
  await run(student, { action: "join", code: codeB });
  await assert.rejects(
    run(owner, { action: "rotate", wid, cid: second.cid }),
    denied,
  );
  assert.equal((await run(student, { action: "home" })).spaces.length, 2);
  function seed(c, author) {
    const path = "classrooms/" + c + "/quizzes/shared";
    db.records.set(path, {
      createdBy: author.uid,
      status: "published",
      title: "Exam",
      singleAttempt: true,
      deadline: Date.now() + 60000,
      duration: 5,
    });
    db.records.set(path + "/questions/one", {
      questionText: "Which?",
      options: ["A", "B"],
      correctIndex: 1,
    });
    return createExamService(
      scopedStore(db, db.collection("classrooms").doc(c)),
      examGate(db, c, student),
    );
  }
  const a = seed(cid, owner),
    z = seed(second.cid, other);
  const start = (service) => service.run(student.uid, "shared", "start");
  await assert.rejects(start(a), denied);
  await run(owner, { action: "roster", wid, cid, emails: [student.email] });
  const { id } = await start(a);
  await a.run(student.uid, "shared", "save", {
    id,
    revision: 1,
    answers: { one: 1 },
  });
  assert.equal((await start(a)).progress.answers.one, 1);
  await assert.rejects(start(z), denied);
  await a.run(student.uid, "shared", "submit", {
    id,
    revision: 2,
    answers: { one: 1 },
  });
  assert.equal((await a.results(student.uid, id)).score, 1);
  await assert.rejects(z.results(student.uid, id), { status: 404 });
});
test("roster recognizes quoted CSV, duplicates and invalid addresses", () => {
  assert.deepEqual(
    parseRoster(
      'Name,Email\n"Last, First",S@example.edu\nx,s@example.edu\na,wrong',
    ),
    { emails: ["s@example.edu"], invalid: 1, duplicates: 1 },
  );
});
test("published class codes do not grant membership of sibling classes or permission to teach", async () => {
  const { db, run, wid, code } = await setup();
  const two = await run(owner, { action: "class", wid, name: "Maths" });
  await run(student, { action: "join", code });
  await assert.rejects(classAccess(db, two.cid, student), denied);
  await assert.rejects(
    run(student, { action: "class", wid, name: "Spoof", role: "teacher" }),
    denied,
  );
  assert.equal(
    (await run(student, { action: "home" })).spaces[0].rooms.length,
    1,
  );
});

test("pasting multiple student emails never silently drops the second address", () => {
  assert.deepEqual(parseRoster("one@example.edu, Two@example.edu\none@example.edu, wrong"), {
    emails: ["one@example.edu", "two@example.edu"], invalid: 1, duplicates: 1,
  });
  assert.deepEqual(parseRoster("Email,Parent\none@example.edu,adult@example.edu"), {
    emails: ["one@example.edu"], invalid: 0, duplicates: 0,
  });
});
