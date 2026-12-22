import test from "node:test";
import assert from "node:assert/strict";
import { memory } from "./memory.mjs";
import { workspaceService } from "../backend/workspaceService.js";
import { deliverInvitation } from "../backend/invitationMail.js";
import { completeDelivery, invitationMessage, teacherCode } from "../src/utils/teacherInvitation.js";

const admin = { uid: "admin", email: "admin@example.edu", platform: true };
const teacher = { uid: "lead", email: "teacher@example.edu" };
function setup() {
  const db = memory();
  db.records.set("users/admin", { role: "admin", approved: true });
  const run = workspaceService(db);
  const invite = () => run(admin, { action: "inviteTeacher", email: " Teacher@example.edu " });
  return { db, run, invite };
}
test("platform invitations are limited to their sender and the named teacher", async () => {
  const { db, run, invite } = setup();
  for (const action of ["inviteTeacher", "teacherInvites", "cancelTeacherInvite"])
    await assert.rejects(run(teacher, { action, email: admin.email }), { status: 403 });
  for (const email of ["teacher@quiz.com", "first,second@example.edu", "user@invalid"])
    await assert.rejects(run(admin, { action: "inviteTeacher", email }), { status: 400 });
  const { code, email } = await invite();
  assert.equal(email, teacher.email);
  assert.equal(teacherCode(code), code);
  assert.equal(teacherCode("SHORT234"), "");
  const other = { ...admin, uid: "admin2" };
  assert.equal((await run(other, { action: "teacherInvites" })).invitations.length, 0);
  await assert.rejects(run(other, { action: "cancelTeacherInvite", code }), { status: 404 });
  for (const action of ["preview", "join"])
    await assert.rejects(run(admin, { action, code }), { status: 403 });
  assert.equal((await run(teacher, { action: "preview", code })).platformTeacher, true);
  assert.equal(db.records.has("users/lead"), false);
  await run(teacher, { action: "join", code });
  const user = db.records.get("users/lead");
  assert.equal(user.role, "teacher");
  assert.equal(user.approved, true);
  assert.equal((await run(admin, { action: "teacherInvites" })).invitations.length, 0);
  await assert.rejects(run(teacher, { action: "join", code }), { status: 404 });
});
test("withdrawal, replacement, and revoked admin access invalidate links", async () => {
  const { db, run, invite } = setup();
  const first = await invite(), second = await invite();
  await assert.rejects(run(teacher, { action: "join", code: first.code }), { status: 404 });
  await run(admin, { action: "cancelTeacherInvite", code: second.code });
  await assert.rejects(run(teacher, { action: "join", code: second.code }), { status: 404 });
  const { code } = await invite();
  db.records.set("users/lead", { role: "student", email: teacher.email });
  await assert.rejects(run(teacher, { action: "join", code }), { status: 409 });
  db.records.set("users/lead", { role: "teacher", suspended: true, email: teacher.email });
  await assert.rejects(run(teacher, { action: "join", code }), { status: 409 });
  db.records.set("users/admin", { role: "admin", approved: true, suspended: true });
  await assert.rejects(run(teacher, { action: "join", code }), { status: 403 });
});
test("provider uses the stored address, approved origin, escaped name and one link", async () => {
  const { invite } = setup();
  const item = { ...await invite(), workspace: "A & B <College>" };
  const env = { FRONTEND_URL: "https://school.example", INVITE_FROM: "admin@school.example", RESEND_API_KEY: "sample" };
  let calls = 0, body;
  const send = async (_, options) => {
    calls++;
    body = JSON.parse(options.body);
    return { ok: true, json: async () => ({ id: "msg" }) };
  };
  assert.equal(await deliverInvitation(item, env, send), "sent");
  assert.deepEqual(body.to, [teacher.email]);
  assert.match(body.html, /A &amp; B &lt;College&gt;/);
  assert.ok(body.html.includes(env.FRONTEND_URL + "/invite#" + item.code));
  assert.equal(await deliverInvitation(item, { ...env, INVITE_ORIGIN: "https://other.example" }, send), "failed");
  assert.equal(await deliverInvitation(item, env, async () => ({ ok: false })), "failed");
  assert.equal(await deliverInvitation(item, {}, send), "firebase");
  assert.equal(calls, 1);
});
test("Firebase continuation is bound to the invitation and failed mail stays shareable", async () => {
  const { invite } = setup();
  const item = { ...await invite(), delivery: "firebase" };
  const origin = "https://school.example";
  let target;
  const sent = await completeDelivery(item, origin, async (email, options) => { target = { email, ...options }; });
  assert.deepEqual(target, { email: teacher.email, url: origin + "/invite?invite=" + item.code, handleCodeInApp: true });
  assert.equal(sent.delivery, "emailLink");
  const failed = await completeDelivery(item, origin, async () => { throw Error("disabled"); });
  assert.equal(failed.delivery, "failed");
  assert.equal(failed.code, item.code);
  assert.match(invitationMessage(failed), /Copy the link/);
  assert.equal((await completeDelivery({ ...item, delivery: "sent" }, origin)).delivery, "sent");
});
