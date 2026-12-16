import test from "node:test";
import { demoEntry } from "../demo/entry.js";
test("preview opens at login and returns there after signing out, including old workspace links", () => {
  assert.equal(demoEntry("/", null), "login");
  assert.equal(demoEntry("/signup", null), "signup");
  for (const path of ["/workspaces", "/teacher", "/student", "/admin"]) {
    assert.equal(demoEntry(path, null), "redirect");
  }
  assert.equal(demoEntry("/workspaces", "teacher"), "workspaces");
  assert.equal(demoEntry("/teacher", "teacher"), "dashboard");
  assert.equal(demoEntry("/", null), "login");
});
import assert from "node:assert/strict";
import {
  recentClass,
  rememberClass,
} from "../src/pages/Workspaces/recentClass.js";
const room = { id: "c", role: "teacher", name: "Physics" };
const school = { name: "School", state: "active", rooms: [room] };
function memory() {
  const data = new Map();
  return { getItem: (k) => data.get(k), setItem: (k, v) => data.set(k, v) };
}
test("last class is scoped to the signed-in account and uses current permissions", () => {
  const storage = memory();
  rememberClass("teacher", room.id, storage);
  assert.deepEqual(recentClass([school], "teacher", storage), {
    room,
    space: school,
  });
  assert.equal(recentClass([school], "student", storage), null);
  assert.equal(
    recentClass([{ ...school, state: "suspended" }], "teacher", storage),
    null,
  );
  assert.equal(
    recentClass(
      [{ ...school, rooms: [{ ...room, role: null }] }],
      "teacher",
      storage,
    ),
    null,
  );
  assert.equal(
    recentClass([{ ...school, rooms: [] }], "teacher", storage),
    null,
  );
});
test("storage restrictions never block login or opening a class", () => {
  const unavailable = {
    getItem() {
      throw Error("denied");
    },
    setItem() {
      throw Error("denied");
    },
  };
  rememberClass("student", "c", unavailable);
  assert.equal(recentClass([school], "student", unavailable), null);
});
