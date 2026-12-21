import test from "node:test";
import assert from "node:assert/strict";
import {
  landingTab,
  teachingRooms,
  reviewQueue,
  examGroups,
} from "../src/pages/Workspaces/tasks.js";

test("only enrolled students land on exams", () => {
  const space = {
    state: "active",
    role: "student",
    rooms: [{ role: "student" }],
  };
  assert.equal(landingTab(space), "exams");
  assert.equal(landingTab({ ...space, rooms: [] }), "classes");
  assert.equal(landingTab({ ...space, state: "pending" }), "classes");
  for (const role of ["owner", "teacher"]) {
    assert.equal(landingTab({ ...space, role }), "classes");
  }
});

test("quiz creation follows current teaching assignments, including for an owner", () => {
  const mine = { role: "teacher", id: "a" };
  const space = {
    role: "owner",
    state: "active",
    rooms: [mine, { role: null }, { role: "student" }],
  };
  assert.deepEqual(teachingRooms(space), [mine]);
  assert.deepEqual(teachingRooms({ ...space, role: "teacher" }), [mine]);
  assert.deepEqual(teachingRooms({ ...space, role: "student" }), []);
  assert.deepEqual(teachingRooms({ ...space, state: "suspended" }), []);
});

test("institute review sorts waiting requests oldest first and preserves review restrictions", () => {
  const school = {
    kind: "institute",
    state: "pending",
    name: "East",
    createdAt: 2,
    email: "east@example.edu",
  };
  const entries = [
    { ...school, state: "active", name: "West" },
    { ...school, kind: "personal" },
    school,
    {
      ...school,
      name: "North",
      createdAt: 1,
      canReview: false,
      email: "rep@example.edu",
    },
  ];
  assert.deepEqual(
    reviewQueue(entries).map((s) => s.name),
    ["North", "East", "West"],
  );
  assert.equal(reviewQueue(entries, " REP@ ", "pending")[0].canReview, false);
  assert.deepEqual(reviewQueue(entries, "north", "active"), []);
  assert.equal(entries[0].name, "West");
});

test("exam groups separate unfinished work from completed practice and other roles", () => {
  const row = { role: "student", state: "Open" };
  const current = { ...row, state: "In progress", resultId: "last" };
  const practice = { ...row, resultId: "done" };
  const rows = [
    current,
    row,
    practice,
    { ...row, state: "Approval needed" },
    { ...row, state: "Closed" },
    { ...row, role: "teacher" },
  ];
  const groups = examGroups(rows);
  assert.deepEqual(groups.todo, [current, row]);
  assert.deepEqual(groups.results, [current, practice]);
  assert.equal(groups.all.length, 6);
});
