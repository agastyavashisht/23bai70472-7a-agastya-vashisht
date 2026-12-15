import assert from "node:assert/strict";
import test from "node:test";
import {
  observeAdminShortcut,
  readAdminShortcut,
  resolveLoginEmail,
  updateAdminShortcut,
} from "../src/pages/Auth/adminShortcut.js";

const account = {
  role: "admin",
  approved: true,
  currentUser: { emailVerified: true, email: "owner@example.org" },
};

test("normal sign-in is unchanged and an unknown shortcut cannot sign in", () => {
  assert.equal(resolveLoginEmail(" me@example.org ", "owner@example.org"), "me@example.org");
  assert.equal(resolveLoginEmail("admin", ""), "");
  assert.equal(resolveLoginEmail("ADMIN", "admin@quiz.com"), "");
  assert.equal(resolveLoginEmail("admin", "invalid"), "");
  assert.equal(readAdminShortcut(), "");
});

test("approval and verification are required and the demo cannot enable shortcuts", () => {
  for (const patch of [
    { role: "teacher" },
    { role: "student" },
    { approved: false },
    { currentUser: { ...account.currentUser, emailVerified: false } },
    { currentUser: { ...account.currentUser, email: "ADMIN@quiz.com" } },
  ]) {
    assert.throws(() => updateAdminShortcut({ ...account, ...patch }), /verified admin/);
  }
});

test("opt-in remembers only the address, refreshes listeners and can be removed", () => {
  const data = new Map();
  globalThis.localStorage = {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
    removeItem: (key) => data.delete(key),
  };
  globalThis.window = new EventTarget();
  let calls = 0;
  const unsub = observeAdminShortcut(() => calls++);
  try {
    updateAdminShortcut(account);
    assert.deepEqual([...data.values()], [account.currentUser.email]);
    assert.equal(resolveLoginEmail(" ADMIN ", readAdminShortcut()), account.currentUser.email);
    assert.equal(calls, 1);
    window.dispatchEvent(new Event("storage"));
    assert.equal(calls, 2);
    updateAdminShortcut(null);
    assert.equal(calls, 3);
    assert.equal(data.size, 0);
    assert.equal(resolveLoginEmail("admin", readAdminShortcut()), "");
  } finally {
    unsub();
    delete globalThis.localStorage;
    delete globalThis.window;
  }
});
