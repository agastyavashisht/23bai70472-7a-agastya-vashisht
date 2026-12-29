import test from "node:test";
import assert from "node:assert/strict";
import { memory } from "./memory.mjs";
import { workspaceService } from "../backend/workspaceService.js";
import { manageClassExam, assignedExams } from "../backend/classExams.js";
import { scopedStore, examGate } from "../backend/classAccess.js";
import { createExamService } from "../backend/examService.js";

const account = (uid) => ({ uid, email: uid + "@example.edu" });
const denied = { status: 403 };
async function setup() {
  const db = memory();
  const run = workspaceService(db);
  const owner = account("owner");
  const admin = { ...account("admin"), platform: true };
  const { wid } = await run(owner, {
    action: "create", kind: "institute", name: "College",
    website: "https://college.example", address: "School Road",
  });
  const request = (await run(admin, { action: "home" })).platform[0];
  assert.equal(request.website, "https://college.example");
  assert.equal(request.address, "School Road");
  await run(admin, { action: "review", wid, state: "active" });
  const send = (uid, action, fields = {}) => run(account(uid), { action, wid, ...fields });
  const invitation = await send("owner", "invite", { email: account("teacher").email });
  await send("teacher", "join", { code: invitation.code });
  const create = async (joining) => {
    const { cid } = await send("teacher", "createClass", { name: joining, joining });
    return { cid, code: db.records.get("classrooms/" + cid).code };
  };
  return { create, send, db };
}

test("class joining choices apply independently to previews and existing links", async () => {
  const { create, send } = await setup();
  const open = await create("open"), invited = await create("invited");
  await assert.rejects(create("unknown"), { status: 400 });
  await send("student", "join", open);
  for (const action of ["preview", "join"])
    await assert.rejects(send("student", action, invited), denied);
  const change = { cid: invited.cid, joining: "open" };
  await assert.rejects(send("student", "classJoining", change), denied);
  await send("owner", "classJoining", change);
  await send("new", "preview", invited);
  await send("teacher", "classJoining", { ...change, joining: "invited" });
  await assert.rejects(send("new", "join", invited), denied);
  await send("new", "join", open);
  await send("teacher", "roster", { cid: invited.cid, emails: [account("student").email] });
  await send("student", "join", invited);
  const rooms = (await send("student", "home")).spaces[0].rooms;
  assert.equal(rooms.find((r) => r.id === open.cid).eligible, false);
  assert.equal(rooms.find((r) => r.id === invited.cid).eligible, true);
});

test("a private selection limits new starts while preserving active sessions and results", async () => {
  const { create, send, db } = await setup();
  const { cid, code } = await create("open");
  const teacher = { ...account("teacher"), cid };
  const root = "classrooms/" + cid;
  for (const uid of ["one", "two", "practice"]) await send(uid, "join", { code });
  await send("teacher", "roster", { cid, emails: ["one", "two"].map((uid) => account(uid).email) });
  const details = {
    singleAttempt: true, title: "Midterm", topic: "Networks", subjectId: null,
    duration: 10, deadline: Date.now() + 3600000,
  };
  const save = (payload) => manageClassExam(db, teacher, { action: "save", details, mode: "selected", ...payload });
  const read = (user) => manageClassExam(db, { ...account(user), cid }, { action: "read" });
  await assert.rejects(read("one"), denied);
  await assert.rejects(read("owner"), denied);
  assert.equal((await read("teacher")).students.length, 3);
  for (const selected of [[], ["other"], ["practice"], ["teacher"]])
    await assert.rejects(save({ selected }), { status: 400 });
  const { id: quizId } = await save({ selected: ["one"] });
  const path = root + "/quizzes/" + quizId;
  db.records.set(path + "/questions/a", { questionText: "Pick A", options: ["A", "B"], correctIndex: 0 });
  const publish = { quizId, publish: true, selected: ["one"] };
  await assert.rejects(save(publish), { status: 400 });
  assert.equal(db.records.get(path).status, "draft");
  await save({ ...publish, confirmed: true });
  assert.equal(db.records.get(path).students, undefined);
  const overview = async (uid) => (await send(uid, "examOverview")).items;
  assert.equal((await overview("one")).length, 1);
  assert.equal((await overview("two")).length, 0);
  const service = (uid) => createExamService(
    scopedStore(db, db.collection("classrooms").doc(cid)),
    examGate(db, cid, account(uid)),
  );
  const assignments = (uid) => assignedExams(
    scopedStore(db, db.collection("classrooms").doc(cid)), { cid, uid },
  );
  assert.deepEqual(await assignments("one"), { ids: [quizId], active: [] });
  assert.deepEqual(await assignments("two"), { ids: [], active: [] });
  const ready = { cameraReady: true, fullscreen: true };
  const start = (uid) => service(uid).run(uid, quizId, "start", ready);
  assert.equal((await service("one").run("one", quizId, "start")).requiresSetup, true);
  assert.deepEqual((await assignments("one")).active, []);
  await assert.rejects(start("two"), denied);
  const { id } = await start("one");
  await save({ quizId, selected: ["two"], confirmed: true });
  assert.equal((await start("one")).id, id);
  assert.equal((await overview("one"))[0].resumeId, id);
  assert.deepEqual(await assignments("one"), { ids: [], active: [quizId] });
  await service("one").run("one", quizId, "submit", { ...ready, id, revision: 1, answers: { a: 0 } });
  assert.equal((await service("one").results("one", id)).score, 1);
  assert.equal((await overview("one"))[0].resultId, id);
  await send("teacher", "restrict", { cid, email: account("two").email });
  await assert.rejects(start("two"), denied);
  await assert.rejects(save({ quizId, selected: ["two"], confirmed: true }), { status: 400 });
  await save({ quizId, mode: "all", confirmed: true });
  assert.equal(db.records.has(root + "/examAudiences/" + quizId), false);
  await assert.rejects(start("practice"), denied);
  await send("teacher", "roster", { cid, emails: [account("two").email] });
  assert.ok((await start("two")).id);
});

test("institute owner and assigned teacher can admit students without exposing the class to other staff", async () => {
  const { create, send, db } = await setup();
  const { cid, code } = await create("invited");
  const invite = await send("owner", "invite", { email: account("other").email });
  await send("other", "join", { code: invite.code });
  const request = { cid, emails: [account("student").email] };
  await assert.rejects(send("other", "roster", request), denied);
  assert.equal((await send("other", "home")).spaces[0].rooms.length, 0);
  await assert.rejects(send("student", "join", { code }), denied);
  await send("owner", "roster", request);
  await send("student", "join", { code });
  await assert.rejects(send("student", "roster", { cid, emails: [account("next").email] }), denied);
  const studentRoom = (await send("student", "home")).spaces[0].rooms[0];
  assert.equal(studentRoom.eligible, true);
  assert.equal(studentRoom.roster, undefined);
  assert.equal(studentRoom.people, undefined);
  await send("teacher", "roster", { cid, emails: [account("next").email] });
  for (const uid of ["teacher", "owner"]) {
    const room = (await send(uid, "home")).spaces[0].rooms[0];
    assert.equal(room.roster.length, 2);
    assert.equal(room.people.some((p) => p.email === account("student").email), true);
  }
  await send("next", "join", { code });
  assert.equal(db.records.get("classrooms/" + cid + "/users/next").eligible, true);
  await assert.rejects(send("unlisted", "preview", { code }), denied);
});

test("student email requests require an active code and the right class, and exclude joined users", async () => {
  const { send, create } = await setup();
  const { cid, code } = await create("invited");
  const emails = [account("first").email, account("next").email];
  const invite = { cid, emails, notify: true };
  const reminder = { cid, emails: [emails[1]] };
  await assert.rejects(send("owner", "studentReminder", reminder), { status: 409 });
  await assert.rejects(send("teacher", "roster", { ...invite, emails: ["a,b@example.edu"] }), { status: 400 });
  const saved = await send("owner", "roster", { ...invite, emails: [...emails, emails[0]] });
  assert.deepEqual(saved.studentInvite.recipients, emails);
  assert.equal(saved.studentInvite.code, code);
  await send("first", "join", { code });
  await assert.rejects(send("first", "studentReminder", reminder), denied);
  await assert.rejects(send("teacher", "studentReminder", { cid, emails }), { status: 400 });
  await assert.rejects(send("owner", "studentReminder", { cid, emails: [emails[0]] }), { status: 409 });
  assert.deepEqual((await send("teacher", "roster", invite)).studentInvite.recipients, [emails[1]]);
  await send("owner", "rotate", { cid });
  const rotated = await send("teacher", "studentReminder", reminder);
  assert.notEqual(rotated.studentInvite.code, code);
  await assert.rejects(send("next", "preview", { code }), { status: 404 });
  await send("teacher", "close", { cid });
  await assert.rejects(send("teacher", "studentReminder", reminder), { status: 409 });
  assert.equal((await send("owner", "roster", { cid, emails })).studentInvite, undefined);
});
