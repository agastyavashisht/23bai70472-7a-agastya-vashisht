import test from "node:test";
import assert from "node:assert/strict";
test("removing teaching rights keeps independent student access and cannot grant a self-approval", async () => {
  const { load, wid, run } = await setup();
  const school = await load("owner");
  const cid = school.rooms[0].id;
  const owner = user("owner");
  const actor = user("dual");
  const invite = await run(owner, {
    action: "invite",
    wid,
    email: actor.email,
  });
  await run(actor, { action: "join", code: invite.code });
  await run(owner, { action: "roster", wid, cid, emails: [actor.email] });
  await run(actor, { action: "join", code: school.rooms[0].code });
  await run(owner, { action: "removeStaff", wid, uid: actor.uid });
  const kept = await load(actor.uid);
  assert.equal(kept.role, "student");
  assert.equal(kept.rooms.length, 1);
  assert.ok(kept.rooms[0].eligible);
  await assert.rejects(run(actor, { action: "class", wid, name: "New" }), {
    status: 403,
  });
  const alsoPlatform = { ...owner, platform: true };
  assert.equal(
    (await run(alsoPlatform, { action: "home" })).platform.find(
      (w) => w.id === wid,
    ).canReview,
    false,
  );
  await assert.rejects(
    run(alsoPlatform, { action: "review", wid, state: "suspended" }),
    { status: 403 },
  );
});
import { memory } from "./memory.mjs";
import { workspaceService } from "../backend/workspaceService.js";
import { buildCollege } from "../demo/college.js";
import { filterClasses } from "../src/pages/Workspaces/directory.js";
const user = (uid) => ({
  uid,
  email: uid + "@example.edu",
  name: uid === "teacher" ? "Dr. Mehra" : uid,
  platform: uid === "admin",
});
async function setup() {
  const db = memory(),
    run = workspaceService(db);
  const users = Array.from({ length: 12 }, (_, i) => ({
    ...user("s" + i),
    id: "s" + i,
  }));
  const wid = await buildCollege({
    db,
    run,
    user,
    users,
    seedPracticeRoom: () => ({ quizzes: [], attempts: [] }),
  });
  const load = async (uid) =>
    (await run(user(uid), { action: "home" })).spaces[0];
  return { wid, load, run };
}
test("Try now provisions a working institution with scoped staff, enrollment, and invitations", async () => {
  const { load } = await setup();
  const owner = await load("owner");
  assert.equal(owner.name, "Westbridge College");
  assert.equal(owner.rooms.length, 3);
  assert.equal(owner.staff.length, 2);
  assert.equal(owner.invites.length, 1);
  assert.equal(owner.rosterOnly, true);
  assert.equal((await load("teacher")).rooms.length, 2);
  const student = await load("student");
  assert.equal(student.rooms.length, 3);
  assert.ok(student.rooms.every((r) => r.eligible && !r.people));
  assert.equal(student.invites, undefined);
  assert.equal(student.events, undefined);
  assert.equal(
    filterClasses(owner.rooms, "mehra", "Computer Science").length,
    2,
  );
  assert.equal(
    filterClasses(owner.rooms, "mehra", "Information Technology").length,
    0,
  );
  assert.equal(filterClasses(owner.rooms, "5b").length, 1);
});
test("only owners change enrollment and old invites cannot bypass new requirements", async () => {
  const { load, wid, run } = await setup();
  const room = (await load("owner")).rooms[0],
    code = room.code;
  const change = (uid, rosterOnly) =>
    run(user(uid), { action: "enrollmentPolicy", wid, rosterOnly });
  const join = (uid, action = "join") => run(user(uid), { action, code });
  const denied = { status: 403 };
  for (const role of ["teacher", "student", "admin"])
    await assert.rejects(change(role, false), denied);
  await assert.rejects(change("owner", "false"), { status: 400 });
  await assert.rejects(join("new", "preview"), denied);
  await change("owner", false);
  await join("new", "preview");
  await join("guest");
  await change("owner", true);
  await assert.rejects(join("new"), denied);
  assert.equal((await load("guest")).rooms[0].eligible, false);
  await run(user("owner"), {
    action: "roster",
    wid,
    cid: room.id,
    emails: [user("new").email],
  });
  await join("new");
  assert.ok((await load("new")).rooms[0].eligible);
  assert.ok(
    (await load("owner")).events.some(
      (e) => e.action === "Changed enrollment policy",
    ),
  );
});
