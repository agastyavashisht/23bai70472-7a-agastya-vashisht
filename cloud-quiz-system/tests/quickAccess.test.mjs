import { test } from "node:test";
import assert from "node:assert/strict";
import { classCode, classActions, quizGroups } from "../src/utils/quickAccess.js";
import { invitationCode } from "../src/utils/teacherInvitation.js";

test("pasted class codes normalize and use the existing invitation format", () => {
  for (const raw of ["  abcd 2345 ", "ABCD-2345", "ABCD2345"]) {
    assert.equal(classCode(raw), "ABCD2345");
    assert.equal(invitationCode(classCode(raw)), "ABCD2345");
  }
  for (const raw of ["", "ABCD", "ABCD23456", "ABCD1234", "ABCD234/", "A".repeat(26)])
    assert.equal(classCode(raw), "");
});

test("class shortcuts match role and do not point directly into an exam", () => {
  assert.deepEqual(classActions("student").map(([, url]) => url), ["student?tab=tests", "student?tab=analytics"]);
  assert.deepEqual(classActions("teacher").map(([, url]) => url), ["teacher?tab=create", "teacher/reports"]);
  assert.deepEqual(classActions(null), []);
});

test("queries cover every owned quiz once and exclude other teachers", () => {
  const rows = Array.from({length:25}, (_, i) => ({id: String(i), createdBy: "t"}));
  const groups = quizGroups([...rows, rows[1], {id:"other", createdBy:"u"}], "t");
  assert.deepEqual(groups.map(group=>group.length), [10, 10, 5]);
  assert.deepEqual(groups.flat(), rows.map(row=>row.id));
  assert.deepEqual(quizGroups([], "t"), []);
});
