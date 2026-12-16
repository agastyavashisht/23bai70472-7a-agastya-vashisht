import test from "node:test";
import assert from "node:assert/strict";
import { analyzeSuspiciousActivity, detectFaces } from "../src/utils/aiMonitoring.js";

test("a technical failure never counts as a missing face, even after repeated failures", async () => {
  for (let i = 0; i < 10; i++) {
    const failed = analyzeSuspiciousActivity(await detectFaces(null));
    assert.equal(failed.unavailable, true);
    assert.equal(failed.suspicious, false);
    assert.deepEqual(failed.reasons, []);
  }
  const face = { topLeft: [0, 0], bottomRight: [100, 100] };
  assert.equal(analyzeSuspiciousActivity([face]).suspicious, false);
  assert.equal(analyzeSuspiciousActivity([]).suspicious, true);
  assert.equal(analyzeSuspiciousActivity([face, face]).suspicious, true);
});
