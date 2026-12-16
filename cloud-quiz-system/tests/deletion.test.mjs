import test from "node:test";
import assert from "node:assert/strict";
import { memory } from "./memory.mjs";
import { workspaceService } from "../backend/workspaceService.js";
import { classAccess } from "../backend/classAccess.js";

const person = (uid) => ({
  uid,
  email: uid + "@example.edu",
  platform: uid === "platform",
});
async function setup(kind = "institute", activate = true) {
  const db = memory(),
    run = workspaceService(db);
  const { wid } = await run(person("owner"), {
    action: "create",
    kind,
    name: "North Campus",
  });
  const send = (uid, action, params = {}) =>
    run(person(uid), { action, wid, ...params });
  const home = (uid) => send(uid, "home");
  const school = async (uid) =>
    (await home(uid)).spaces.find((s) => s.id === wid);
  if (activate && kind === "institute")
    await send("platform", "review", { state: "active" });
  const addTeacher = async (uid) => {
    const { code } = await send("owner", "invite", {
      email: person(uid).email,
    });
    await send(uid, "join", { code });
  };
  return { db, wid, send, home, school, addTeacher };
}
const confirmation = { confirmName: "North Campus" };
test("class Trash is limited to current managers and preserves grades and enrollment", async () => {
  const { db, send, home, school, addTeacher } = await setup();
  await addTeacher("lead");
  await addTeacher("other");
  const { cid } = await send("lead", "class", { name: "Networks" });
  const target = { cid, confirmName: "Networks" };
  const { code } = (await school("lead")).rooms[0];
  await send("student", "join", { code });
  const base = "classrooms/" + cid + "/";
  db.records.set(base + "attempts/a", { studentId: "student", score: 7 });
  for (const actor of ["other", "student", "platform"])
    await assert.rejects(send(actor, "deleteClass", target), { status: 403 });
  await assert.rejects(
    send("lead", "deleteClass", { cid, confirmName: "networks" }),
    { status: 400 },
  );
  db.records.set(base + "activeExams/current", { studentId: "student" });
  await assert.rejects(send("owner", "deleteClass", target), { status: 409 });
  await assert.rejects(send("owner", "deleteWorkspace", confirmation), {
    status: 409,
  });
  db.records.delete(base + "activeExams/current");
  await send("lead", "deleteClass", target);
  for (const actor of ["student", "other", "lead", "owner"])
    assert.deepEqual((await school(actor)).rooms, []);
  for (const actor of ["student", "other", "platform"]) {
    assert.deepEqual((await home(actor)).trash, []);
    await assert.rejects(send(actor, "restoreClass", { cid }), { status: 403 });
  }
  for (const actor of ["lead", "owner"])
    assert.equal((await home(actor)).trash[0].cid, cid);
  await assert.rejects(send("owner", "removeStaff", { uid: "lead" }), {
    status: 409,
  });
  await assert.rejects(send("lead", "rotate", { cid }), { status: 404 });
  await assert.rejects(classAccess(db, cid, person("student")), {
    status: 403,
  });
  await send("owner", "restoreClass", { cid });
  await assert.rejects(send("lead", "restoreClass", { cid }), { status: 409 });
  await assert.rejects(send("new", "join", { code }), { status: 404 });
  const restored = (await school("lead")).rooms[0];
  assert.equal(restored.code, "");
  assert.equal(restored.attempts, 1);
  assert.equal((await classAccess(db, cid, person("student"))).role, "student");
  await send("owner", "deleteClass", target);
  await send("lead", "restoreClass", { cid });
});
test("workspace deletion revokes all generations of links and preserves separately deleted classes", async () => {
  const { db, wid, send, home, school, addTeacher } = await setup();
  await addTeacher("lead");
  const { cid } = await send("lead", "class", { name: "Science" });
  const { code } = (await school("lead")).rooms[0];
  await send("student", "join", { code });
  const extra = await send("owner", "class", { name: "Other" });
  await send("owner", "deleteClass", { ...extra, confirmName: "Other" });
  const invitation = await send("owner", "invite", {
    email: person("invitee").email,
  });
  for (const actor of ["lead", "student", "platform"])
    await assert.rejects(send(actor, "deleteWorkspace", confirmation), {
      status: 403,
    });
  await assert.rejects(send("owner", "deleteWorkspace"), { status: 400 });
  await send("owner", "deleteWorkspace", confirmation);
  assert.equal((await home("owner")).trash.length, 1);
  assert.equal((await home("owner")).trash[0].wid, wid);
  assert.deepEqual((await home("platform")).platform, []);
  for (const uid of ["student", "lead"]) {
    assert.deepEqual((await home(uid)).spaces, []);
    assert.deepEqual((await home(uid)).trash, []);
    await assert.rejects(send(uid, "restoreWorkspace"), { status: 403 });
  }
  await assert.rejects(send("owner", "restoreClass", extra), { status: 404 });
  await assert.rejects(send("platform", "review", { state: "active" }), {
    status: 404,
  });
  await assert.rejects(classAccess(db, cid, person("lead")), { status: 403 });
  await assert.rejects(send("invitee", "preview", invitation), { status: 403 });
  await send("owner", "restoreWorkspace");
  assert.equal((await home("owner")).trash[0].cid, extra.cid);
  assert.equal((await school("owner")).invites.length, 0);
  assert.equal((await school("student")).rooms[0].id, cid);
  assert.equal((await school("lead")).rooms[0].code, "");
  for (const op of ["preview", "join"]) {
    await assert.rejects(send("invitee", op, invitation), { status: 404 });
    await assert.rejects(send("new", op, { code }), { status: 404 });
  }
  await send("lead", "rotate", { cid });
  const renewed = (await school("lead")).rooms[0].code;
  await send("new", "join", { code: renewed });
  await addTeacher("invitee");
  await send("owner", "deleteWorkspace", confirmation);
  await send("owner", "restoreWorkspace");
  await assert.rejects(send("new", "join", { code: renewed }), { status: 404 });
  assert.ok(
    (await school("owner")).events.some(
      (e) => e.action === "Restored workspace",
    ),
  );
});
test("pending or declined requests retain their status, suspension stays under platform control", async () => {
  const { send, school } = await setup("institute", false);
  for (const state of ["pending", "declined"]) {
    if (state === "declined") await send("platform", "review", { state });
    await send("owner", "deleteWorkspace", confirmation);
    await send("owner", "restoreWorkspace");
    assert.equal((await school("owner")).state, state);
    await assert.rejects(send("owner", "class", { name: "Other" }), {
      status: 403,
    });
  }
  await send("platform", "review", { state: "suspended" });
  await assert.rejects(send("owner", "deleteWorkspace", confirmation), {
    status: 403,
  });
});
test("personal workspace with same names remains isolated and duplicate requests fail safely", async () => {
  const { send, home, school } = await setup("personal");
  const other = await send("owner", "create", {
    name: "North Campus",
    kind: "personal",
  });
  const { cid } = await send("owner", "class", { name: "History" });
  await assert.rejects(
    send("owner", "deleteClass", { ...other, cid, confirmName: "History" }),
    { status: 403 },
  );
  const results = await Promise.allSettled(
    [1, 2].map(() => send("owner", "deleteWorkspace", confirmation)),
  );
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
  assert.equal((await home("owner")).spaces[0].id, other.wid);
  await send("owner", "restoreWorkspace");
  assert.equal((await school("owner")).rooms[0].id, cid);
});
