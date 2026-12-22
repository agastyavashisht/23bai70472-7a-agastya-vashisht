import test from "node:test";
import assert from "node:assert/strict";
import { memory } from "./memory.mjs";
import { workspaceService } from "../backend/workspaceService.js";
import {
  examSchedule,
  examState,
  filterExams,
} from "../src/pages/Workspaces/examSchedule.js";
import {
  inspectRoster,
  rosterView,
  rosterExport,
} from "../src/pages/Workspaces/roster.js";

test("Schedule combines only visible classes and sorts by active session then deadline", () => {
  const rooms = [
    { id: "one", role: "student", name: "Mechanics", department: "Physics" },
    { id: "two", name: "Literature", role: "teacher" },
  ];
  const base = {
    role: "student",
    cid: "one",
    quizId: "quiz",
    duration: 15,
    title: "Vectors",
  };
  const items = [
    { ...base, deadline: 1200 },
    { ...base, title: "Open practice" },
    { ...base, deadline: 1500, endsAt: 1400 },
    { ...base, deadline: 1100, title: "Momentum" },
    { ...base, role: "teacher", cid: "two", title: "Stories", draft: true },
    { ...base, cid: "lost" },
    { ...base, role: "teacher" },
  ];
  const ordered = examSchedule(rooms, items, 1000);
  assert.deepEqual(
    ordered.map((r) => r.title),
    ["Vectors", "Momentum", "Vectors", "Open practice", "Stories"],
  );
  assert.equal(filterExams(ordered, "physics", "Open", "one").length, 3);
  assert.equal(filterExams(ordered, "stor", "Draft", "two").length, 1);
  assert.equal(examState(ordered[0], 1400), "Time up");
  assert.equal(
    examState({ ...base, restricted: true }, 1000),
    "Approval needed",
  );
  assert.equal(
    examState({ ...base, completed: true, deadline: 999 }, 1000),
    "Submitted",
  );
  assert.equal(examState({ ...base, deadline: 1000 }, 1000), "Closed");
  assert.equal(examState({ ...base, single: true }, 1000), "Unavailable");
});

test("Schedule excludes private data, unassigned classes, deleted classes and revoked members", async () => {
  const db = memory(),
    run = workspaceService(db);
  const actor = (uid) => ({ uid, email: uid + "@example.edu" });
  const { wid } = await run(actor("owner"), {
    action: "create",
    kind: "personal",
    name: "School",
  });
  const send = (uid, action, args = {}) =>
    run(actor(uid), { action, wid, ...args });
  const { cid } = await send("owner", "class", { name: "Class A" });
  const other = await send("owner", "class", { name: "Class B" });
  const path = "classrooms/" + cid + "/";
  const quiz = {
    title: "Algebra",
    status: "published",
    duration: 10,
    singleAttempt: true,
    deadline: Date.now() + 99999,
    questions: ["private"],
  };
  db.records.set(path + "quizzes/a", quiz);
  db.records.set(path + "quizzes/b", {
    ...quiz,
    status: "draft",
    title: "Unreleased",
  });
  db.records.set("classrooms/" + other.cid + "/quizzes/a", {
    ...quiz,
    title: "Other",
  });
  db.records.set(path + "attempts/outsider", {
    quizId: "a",
    studentId: "outsider",
    submittedAt: 3,
    score: 1,
  });
  db.records.set(path + "activeExams/key", {
    id: "secret",
    studentId: "outsider",
    quizId: "a",
    endsAt: Date.now() + 40000,
    progress: "secret",
  });
  const { code } = db.records.get("classrooms/" + cid);
  await send("student", "join", { code });
  const schedule = async (uid) => (await send(uid, "examOverview")).items;
  const mine = await schedule("student");
  assert.equal(mine.length, 1);
  assert.ok(mine[0].restricted);
  assert.equal(mine[0].resultId, null);
  assert.equal(mine[0].resumeId, undefined);
  assert.equal(mine[0].running, undefined);
  assert.equal(mine[0].questions, undefined);
  const teacher = await schedule("owner");
  assert.equal(teacher.length, 3);
  assert.ok(teacher.some((i) => i.draft));
  assert.ok(teacher.some((i) => i.running === 1 && i.submissions === 1));
  assert.doesNotMatch(JSON.stringify(teacher), /private|secret|outsider/);
  await send("owner", "roster", { cid, emails: [actor("student").email] });
  assert.equal((await schedule("student"))[0].restricted, false);
  await send("owner", "remove", { cid, email: actor("student").email });
  assert.deepEqual(await schedule("student"), []);
  db.records.delete(path + "activeExams/key");
  await send("owner", "deleteClass", { cid, confirmName: "Class A" });
  assert.equal((await schedule("owner")).length, 1);
  await send("owner", "deleteWorkspace", { confirmName: "School" });
  await assert.rejects(schedule("owner"), { status: 404 });
});

test("Roster inspection retains source line numbers and exports only matching rows", () => {
  const audit = inspectRoster(
    'Name,Email\n\n"Patel, A",A@example.edu\nLee,bad\r\nSingh,a@example.edu\nSomeone,',
  );
  assert.deepEqual(audit.invalidRows, [4, 6]);
  assert.equal(audit.duplicates, 1);
  const room = {
    people: [
      { role: "teacher", email: "t@example.edu" },
      { role: "student", name: "A", email: "a@example.edu", eligible: true },
      { role: "student", email: "b@example.edu", name: "B" },
    ],
    roster: ["a@example.edu", "c@example.edu"],
  };
  const view = rosterView(room, "", "practice");
  assert.equal(view.eligible, 1);
  assert.deepEqual(rosterExport(view.visible, view.waiting).slice(1), [
    ["B", "b@example.edu", "Practice only"],
  ]);
  assert.deepEqual(rosterView(room, "C@", "pending").waiting, [
    "c@example.edu",
  ]);
  assert.equal(rosterView(room, "A@", "exam").visible.length, 1);
});

test("multi-column imports need a student email header", () => {
  assert.equal(inspectRoster("a@example.edu,b@example.edu").needsHeader, true);
  assert.equal(inspectRoster("a@example.edu\nb@example.edu").needsHeader, false);
  assert.equal(inspectRoster("Email,Guardian\na@example.edu,b@example.edu").needsHeader, false);
});
