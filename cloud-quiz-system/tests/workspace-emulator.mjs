// Isolated database integration test. This file refuses non-local hosts and uses a demo-* project.
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { workspaceService } from "../backend/workspaceService.js";
import { classAccess, examGate, scopedStore } from "../backend/classAccess.js";
import { createExamService } from "../backend/examService.js";
const host = "127.0.0.1",
  port = 8912,
  projectId = "demo-cloudquiz";
process.env.FIRESTORE_EMULATOR_HOST = host + ":" + port;
const local = createRequire(
  new URL("../backend/package.json", import.meta.url),
);
const kit = process.env.CQ_TEST_TOOLS
  ? createRequire(process.env.CQ_TEST_TOOLS)
  : createRequire(import.meta.url);
const { initializeTestEnvironment, assertFails, assertSucceeds } = kit(
  "@firebase/rules-unit-testing",
);
const {
  setDoc,
  doc,
  getDoc,
  collection,
  getDocs,
  query,
  where,
  serverTimestamp,
  writeBatch,
} = kit("firebase/firestore");
const admin = local("firebase-admin");
const app = admin.initializeApp({ projectId });
const db = app.firestore();
const env = await initializeTestEnvironment({
  projectId,
  firestore: { host, port, rules: readFileSync("firestore.rules", "utf8") },
});
const user = (uid) => ({ uid, email: uid + "@example.edu" });
const client = (p) =>
  env
    .authenticatedContext(p.uid, { email: p.email, email_verified: true })
    .firestore();
const run = workspaceService(db);
const t = user("teacher"),
  s = user("student"),
  b = user("another"),
  root = user("owner");
try {
  const { wid } = await run(t, {
    action: "create",
    name: "Demo school",
    kind: "institute",
  });
  await run(
    { ...root, platform: true },
    { action: "review", wid, state: "active" },
  );
  const { cid } = await run(t, { action: "class", name: "7A", wid });
  const code = (await run(t, { action: "home" })).spaces.find(
    (w) => w.id === wid,
  ).rooms[0].code;
  await run(s, { action: "join", code });
  const c = client(t),
    d = client(s),
    other = client(b);
  const room = doc(c, "classrooms", cid),
    pupil = doc(d, "classrooms", cid);
  const q = doc(room, "quizzes", "math");
  const batch = writeBatch(room.firestore);
  batch.set(q, {
    createdBy: t.uid,
    status: "published",
    title: "Sample",
    duration: 10,
    singleAttempt: true,
    deadline: Date.now() + 300000,
  });
  await assertSucceeds(batch.commit());
  await assertSucceeds(
    setDoc(doc(q, "questions", "a"), {
      questionText: "Choose B",
      correctIndex: 1,
      options: ["A", "B"],
    }),
  );
  await assertSucceeds(
    setDoc(doc(room, "quizzes", "draft"), {
      createdBy: t.uid,
      status: "draft",
    }),
  );
  await assertSucceeds(getDoc(doc(pupil, "users", s.uid)));
  await assertSucceeds(
    getDocs(
      query(
        collection(pupil, "users"),
        where("role", "==", "teacher"),
        where("approved", "==", true),
      ),
    ),
  );
  await assertSucceeds(
    getDocs(
      query(collection(pupil, "quizzes"), where("status", "==", "published")),
    ),
  );
  await assertFails(getDocs(collection(pupil, "quizzes")));
  await assertFails(getDocs(collection(pupil, "quizzes", "math", "questions")));
  await assertFails(getDoc(doc(other, "classrooms", cid, "quizzes", "math")));
  await assertFails(
    setDoc(doc(pupil, "users", s.uid), { approved: true, role: "teacher" }),
  );
  await assertFails(setDoc(doc(pupil, "attempts", "invented"), { score: 10 }));
  await assertFails(getDoc(doc(d, "joinLinks", code)));
  await assertSucceeds(
    setDoc(doc(pupil, "messages", "hello"), {
      participants: [s.uid, t.uid],
      senderId: s.uid,
      receiverId: t.uid,
      timestamp: serverTimestamp(),
      text: "Hi",
    }),
  );
  await assertFails(
    setDoc(doc(pupil, "messages", "unrelated"), {
      participants: [s.uid, b.uid],
      senderId: s.uid,
      receiverId: b.uid,
      timestamp: serverTimestamp(),
      text: "Hi",
    }),
  );
  console.log(
    "PASS class boundaries, quiz publishing, messaging, draft privacy and enrollment",
  );
  const a = await classAccess(db, cid, s);
  const service = createExamService(
    scopedStore(db, a.room),
    examGate(db, cid, s),
  );
  await assert.rejects(service.run(s.uid, "math", "start"), { status: 403 });
  await run(t, { action: "roster", wid, cid, emails: [s.email] });
  const { id } = await service.run(s.uid, "math", "start");
  const exams = async (actor) =>
    (await run(actor, { action: "examOverview", wid })).items;
  assert.deepEqual(
    (await exams(s)).map((item) => item.quizId),
    ["math"],
  );
  assert.equal((await exams(s))[0].resumeId, id);
  assert.equal(
    (await exams(t)).find((item) => item.quizId === "math").running,
    1,
  );
  await assert.rejects(exams(b), { status: 403 });
  const deletionCases = [
    { action: "deleteClass", wid, cid, confirmName: "7A" },
    { action: "deleteWorkspace", wid, confirmName: "Demo school" },
  ];
  for (const request of deletionCases) {
    await assert.rejects(run(t, request), { status: 409 });
  }
  await assert.rejects(run(t, { action: "remove", wid, cid, email: s.email }), {
    status: 409,
  });
  await assert.rejects(
    run(
      { ...root, platform: true },
      { action: "review", wid, state: "suspended" },
    ),
    { status: 409 },
  );
  await service.run(s.uid, "math", "save", {
    id,
    revision: 1,
    writer: "a",
    baseRevision: 0,
    answers: { a: 1 },
  });
  await assert.rejects(
    service.run(s.uid, "math", "save", {
      id,
      revision: 2,
      writer: "b",
      baseRevision: 0,
      answers: { a: 0 },
    }),
    { status: 409 },
  );
  await service.run(s.uid, "math", "submit", {
    id,
    revision: 2,
    writer: "a",
    baseRevision: 0,
    answers: { a: 1 },
  });
  assert.equal((await service.results(s.uid, id)).score, 1);
  await assertSucceeds(getDoc(doc(pupil, "attempts", id)));
  const submitted = (await exams(s))[0];
  assert.equal(submitted.resultId, id);
  assert.equal(submitted.completed, true);
  assert.equal(submitted.resumeId, undefined);
  assert.equal(
    (await exams(t)).find((item) => item.quizId === "math").submissions,
    1,
  );
  console.log(
    "PASS role-scoped schedules, resume identities and completed exam links",
  );
  await assertSucceeds(
    getDocs(query(collection(room, "attempts"), where("quizId", "==", "math"))),
  );
  await assertFails(getDoc(doc(pupil, "attempts", id, "private", "review")));
  await testHttp(cid, id);
  // Delegate to a real member. The owner retains roster management, never a
  // second teacher identity or a second route into the new lead's answer keys.
  const invite = await run(t, { action: "invite", wid, email: b.email });
  await run(b, { action: "join", code: invite.code });
  await assert.rejects(
    run(b, { action: "class", wid, name: "Other", teacher: t.uid }),
    { status: 403 },
  );
  await assert.rejects(run(b, { action: "transfer", wid, cid, uid: b.uid }), {
    status: 403,
  });
  await run(t, { action: "transfer", wid, cid, uid: b.uid });
  const nextClass = doc(other, "classrooms", cid);
  assert.equal((await classAccess(db, cid, b)).role, "teacher");
  await assert.rejects(classAccess(db, cid, t), { status: 403 });
  await assertFails(getDoc(doc(q, "questions", "a")));
  await assertSucceeds(
    getDoc(doc(nextClass, "quizzes", "math", "questions", "a")),
  );
  await assertSucceeds(getDoc(doc(nextClass, "attempts", id)));
  const managed = (await run(t, { action: "home" })).spaces
    .find((w) => w.id === wid)
    .rooms.find((c) => c.id === cid);
  assert.equal(managed.role, null);
  assert.equal(managed.teacher, b.uid);
  assert.equal(managed.attempts, 1);
  await run(t, {
    action: "notice",
    wid,
    cid,
    title: "Class update",
    message: "The roster is ready.",
  });
  await assertSucceeds(getDocs(collection(pupil, "announcements")));
  await run(t, { action: "transfer", wid, cid, uid: t.uid });
  await run(t, { action: "removeStaff", wid, uid: b.uid });
  await assertFails(getDoc(doc(nextClass, "quizzes", "math")));
  await assertSucceeds(getDoc(doc(q, "questions", "a")));
  await assert.rejects(classAccess(db, cid, b), { status: 403 });
  console.log(
    "PASS owner oversight, delegation, class returns, grades and revoked teacher access",
  );
  for (const request of deletionCases) {
    await assert.rejects(run(s, request), { status: 403 });
    await run(t, request);
    await assertFails(getDoc(q));
    await assertFails(getDoc(doc(pupil, "attempts", id)));
    await assertFails(
      setDoc(doc(room, "quizzes", "stale"), {
        createdBy: t.uid,
        status: "draft",
      }),
    );
    await assert.rejects(classAccess(db, cid, s), { status: 403 });
    await run(t, {
      action: request.cid ? "restoreClass" : "restoreWorkspace",
      wid,
      cid,
    });
    await assertSucceeds(getDoc(q));
    assert.ok(
      (await assertSucceeds(getDoc(doc(pupil, "attempts", id)))).exists(),
    );
    assert.equal((await classAccess(db, cid, s)).role, "student");
  }
  console.log(
    "PASS class and workspace deletion, live exam locks, rule enforcement and restored grades",
  );
  await run(t, { action: "remove", wid, cid, email: s.email });
  await assertFails(getDoc(doc(pupil, "attempts", id)));
  await assert.rejects(classAccess(db, cid, s), { status: 403 });
  console.log(
    "PASS real emulator transactions, exam roster, conflicts, grading, protected reviews and revoked access",
  );
} finally {
  await env.cleanup();
  await app.delete();
}

// Exercise the production Express adapters with fixture identities, no live sign-in.
async function testHttp(cid, id) {
  const express = local("express"),
    web = express();
  const auth = app.auth(),
    original = auth.verifyIdToken;
  const users = new Map([s, t, b].map((u) => [u.uid, u]));
  auth.verifyIdToken = async (key) => {
    if (!users.has(key)) throw Error("Unknown sample account");
    return { ...users.get(key), email_verified: true };
  };
  web.use(express.json());
  for (const name of ["workspaces", "exams", "subjects", "ai", "syllabus"]) {
    const router = await import("../backend/routes/" + name + ".js");
    web.use("/api/" + name, router.default);
  }
  const server = await new Promise((resolve) => {
    const h = web.listen(0, host, () => resolve(h));
  });
  const call = async (actor, path, target, payload) =>
    fetch("http://" + host + ":" + server.address().port + "/api/" + path, {
      headers: {
        "Content-Type": "application/json",
        ...(actor ? { Authorization: "Bearer " + actor.uid } : {}),
        ...(target ? { "X-Classroom": target } : {}),
      },
      method: payload ? "POST" : "GET",
      body: JSON.stringify(payload),
    });
  try {
    const route = "exams/results/" + id;
    assert.equal(
      (await call(null, "workspaces", null, { action: "home" })).status,
      401,
    );
    const directory = await call(s, "workspaces", null, { action: "home" });
    assert.equal(directory.status, 200);
    assert.ok(
      (await directory.json()).spaces.some((w) =>
        w.rooms.some((c) => c.id === cid),
      ),
    );
    assert.equal((await call(s, route, cid)).status, 200);
    assert.equal((await call(s, route, null)).status, 403);
    assert.equal((await call(b, route, cid)).status, 403);
    assert.equal((await call(t, route, cid)).status, 403);
    assert.equal((await call(b, "subjects/all", cid)).status, 403);
    assert.equal((await call(s, "subjects/all", cid)).status, 200);
    assert.equal(
      (await call(s, "ai/generate-quiz", cid, { quizId: "math" })).status,
      403,
    );
    console.log("PASS HTTP workspace, subject, exam and AI route permissions");
  } finally {
    auth.verifyIdToken = original;
    await new Promise((resolve) => server.close(resolve));
  }
}
