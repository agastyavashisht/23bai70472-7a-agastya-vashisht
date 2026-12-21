import test from "node:test";
import assert from "node:assert/strict";
import { demoEntry, exitPreview, hostedStart } from "../demo/entry.js";
import {
  recentClass,
  rememberClass,
} from "../src/pages/Workspaces/recentClass.js";

test("only the downloaded file shows sample credentials", () => {
  assert.equal(demoEntry("/", null, true), "login");
  assert.equal(demoEntry("/signup", null, true), "signup");
  assert.equal(demoEntry("/workspaces", null, true), "redirect");
  for (const path of ["/", "/signup", "/workspaces", "/student", "/admin"]) {
    assert.equal(demoEntry(path, null), "exit");
  }
  assert.equal(demoEntry("/", "teacher"), "exit");
  assert.equal(demoEntry("/tour", null), "tour");
  assert.equal(demoEntry("/workspaces", "teacher"), "workspaces");
  assert.equal(demoEntry("/teacher", "teacher"), "dashboard");
});

test("Try now and legacy role links work without restoring demos from history", () => {
  for (const path of ["/tour", "/student", "/teacher", "/admin"]) {
    assert.equal(hostedStart("#" + path, "navigate"), path);
    assert.equal(hostedStart("#" + path, "back_forward"), null);
  }
  for (const hash of ["", "#/", "#/signup", "#/workspaces", "#/quiz/1"]) {
    assert.equal(hostedStart(hash, "navigate"), null);
  }
});

test("hosted exits replace the demo URL, offline exits reset the sample file", () => {
  const calls = [];
  const location = {
    protocol: "https:",
    replace: (path) => calls.push(path),
    reload: () => calls.push("reload"),
  };
  exitPreview(location);
  assert.deepEqual(calls, ["/"]);
  calls.length = 0;
  exitPreview({ ...location, protocol: "file:" });
  assert.deepEqual(calls, ["#/", "reload"]);
});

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
