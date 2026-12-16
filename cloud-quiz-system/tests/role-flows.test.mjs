import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";
import { initialWorkspace } from "../src/pages/Workspaces/directory.js";
import { routeMatches } from "../demo/entry.js";

test("owner and platform landing pages keep role boundaries and honor invitations", () => {
  const space = { kind: "institute", role: "owner", id: "uni" };
  const directory = { spaces: [space] };
  assert.equal(initialWorkspace(directory, { space }, ""), "uni");
  assert.equal(initialWorkspace(directory, { space }, "CODE"), "");
  assert.equal(
    initialWorkspace({ spaces: [], platform: [] }, null, ""),
    "platform",
  );
  assert.equal(initialWorkspace({ spaces: [] }, null, ""), "");
  const classView = { actorId: "owner", role: "teacher" };
  assert.ok(routeMatches("/teacher/reports", "owner", classView));
  assert.ok(!routeMatches("/teacher", "student", classView));
  assert.ok(!routeMatches("/admin", "owner", classView));
  assert.ok(!routeMatches("/student", "owner", classView));
  assert.ok(!routeMatches("/teacher", "owner", null));
  assert.ok(!routeMatches("/admin", "teacher", null));
});
test("real preview adapters preserve the owner, distinct students, transfers, staff removal and platform review", async () => {
  const server = await createServer({
    configFile: false,
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true },
    esbuild: { jsx: "automatic" },
  });
  try {
    const hub = await server.ssrLoadModule("/demo/previewData.js");
    const store = await server.ssrLoadModule("/demo/store.jsx");
    const { user, run, openSample, getOpenRoom, returnToHub } = hub;
    const wid = await hub.prepareCollege();
    const send = (uid, action, values = {}) =>
      run(user(uid), { action, wid, ...values });
    const home = (uid) => send(uid, "home");
    const school = async (uid) =>
      (await home(uid)).spaces.find((s) => s.id === wid);
    const owner = await school("owner");
    const own = owner.rooms.find((c) => c.teacher === "owner");
    const cid = own.id;
    assert.equal(
      (await school("teacher")).rooms.find((c) => c.id === cid),
      undefined,
    );
    assert.equal((await home("admin")).spaces.length, 0);
    assert.ok(
      (await home("admin")).platform.some((w) => w.id === wid && w.canReview),
    );
    assert.equal(openSample(own, "teacher"), false);
    assert.ok(openSample(own, "owner"));
    assert.equal(getOpenRoom().profile.name, "Dr. Kavya Rao");
    assert.equal(getOpenRoom().profile.uid, "owner");
    assert.equal(getOpenRoom().profile.role, "teacher");
    assert.ok(
      store.practiceRecords().quizzes.every((q) => q.createdBy === "owner"),
    );
    await assert.rejects(store.examRequest("q0", "start"));
    returnToHub();
    await assert.rejects(
      send("owner", "roster", { cid, emails: [user("owner").email] }),
      { status: 403 },
    );
    await assert.rejects(send("teacher", "close", { cid }), { status: 403 });
    const code = owner.invites[0].id;
    await send("instructor", "join", { code });
    await assert.rejects(send("instructor", "join", { code }), { status: 404 });
    const roster = async (uid) =>
      (await school(uid)).rooms.find((c) => c.id === cid);
    hub.identities.visitor = "Visiting student";
    await send("owner", "roster", { cid, emails: [user("visitor").email] });
    await send("visitor", "join", { code: own.code });
    const start = async (uid) => {
      assert.ok(openSample(await roster(uid), uid));
      const session = await store.examRequest("q0", "start");
      returnToHub();
      return session.id;
    };
    const first = await start("student"),
      second = await start("visitor");
    assert.notEqual(first, second);
    const exam = async (uid) =>
      (await send(uid, "examOverview")).items.find(
        (r) => r.cid === cid && r.quizId === "q0",
      );
    assert.equal((await exam("student")).resumeId, first);
    assert.equal((await exam("visitor")).resumeId, second);
    assert.equal((await exam("owner")).running, 2);
    assert.equal(await exam("teacher"), undefined);
    await assert.rejects(
      send("owner", "transfer", { cid, uid: "instructor" }),
      { status: 409 },
    );
    await assert.rejects(
      send("owner", "remove", { cid, email: user("student").email }),
      { status: 409 },
    );
    await assert.rejects(send("admin", "review", { state: "suspended" }), {
      status: 409,
    });
    const finish = async (uid, id) => {
      assert.ok(openSample(await roster(uid), uid));
      assert.equal((await store.examRequest("q0", "start")).id, id);
      const result = await store.examRequest("q0", "submit", {
        id,
        answers: {},
      });
      assert.equal(
        (await store.apiFetch("/api/exams/results/" + result.resultId))
          .studentId,
        uid,
      );
      returnToHub();
    };
    await finish("student", first);
    assert.equal((await exam("student")).resultId, first);
    assert.equal((await exam("owner")).running, 1);
    assert.ok(openSample(await roster("student"), "student"));
    assert.equal(
      (await store.examRequest("q0", "start", { id: first })).resultId,
      first,
    );
    returnToHub();
    assert.ok(openSample(await roster("visitor"), "visitor"));
    await assert.rejects(store.apiFetch("/api/exams/results/" + first));
    returnToHub();
    await finish("visitor", second);
    await send("owner", "transfer", { cid, uid: "instructor" });
    assert.equal((await roster("owner")).role, null);
    assert.equal(openSample(own, "owner"), false);
    assert.ok(openSample(await roster("instructor"), "instructor"));
    assert.equal(getOpenRoom().profile.uid, "instructor");
    assert.ok(
      store
        .practiceRecords()
        .quizzes.every((q) => q.createdBy === "instructor"),
    );
    assert.ok(
      store.practiceRecords().attempts.some((a) => a.studentId === "visitor"),
    );
    returnToHub();
    await send("owner", "transfer", { cid, uid: "owner" });
    await send("owner", "removeStaff", { uid: "instructor" });
    assert.equal(await school("instructor"), undefined);
    await send("admin", "review", { state: "suspended" });
    assert.equal((await school("owner")).rooms.length, 0);
    await send("admin", "review", { state: "active" });
    assert.equal((await school("owner")).rooms.length, 3);
    await send("owner", "deleteClass", { cid, confirmName: own.name });
    assert.equal(openSample(own, "owner"), false);
    assert.equal((await school("owner")).rooms.length, 2);
    await send("owner", "restoreClass", { cid });
    await send("owner", "deleteWorkspace", { confirmName: owner.name });
    assert.equal(openSample(own, "owner"), false);
    assert.equal(await school("teacher"), undefined);
    await send("owner", "restoreWorkspace");
    assert.ok(openSample(await roster("owner"), "owner"));
    assert.ok(
      store.practiceRecords().attempts.some((a) => a.studentId === "visitor"),
    );
    returnToHub();
  } finally {
    await server.close();
  }
});
