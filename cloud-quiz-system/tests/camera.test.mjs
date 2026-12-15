import test from "node:test";
import assert from "node:assert/strict";
import { openPreview } from "../src/utils/practiceCamera.js";

const tick = () => new Promise((resolve) => setImmediate(resolve));

function fixture() {
  const track = new EventTarget();
  let stopped = 0;
  track.stop = () => stopped++;
  const stream = { getVideoTracks: () => [track], getTracks: () => [track] };
  const video = { srcObject: null, play: async () => {} };
  const events = [];
  function start(getUserMedia = async () => stream) {
    return openPreview(
      video,
      () => events.push("ready"),
      (error) => events.push(error),
      { getUserMedia },
    );
  }
  return { track, stream, video, events, start, stopped: () => stopped };
}

test("preview requests video only and releases the device exactly once", async () => {
  const f = fixture();
  const close = f.start(async (constraints) => {
    assert.equal(constraints.audio, false);
    assert.equal(constraints.video.facingMode, "user");
    return f.stream;
  });
  await tick();
  assert.deepEqual(f.events, ["ready"]);
  assert.equal(f.video.srcObject, f.stream);
  close();
  close();
  f.track.dispatchEvent(new Event("ended"));
  assert.deepEqual(f.events, ["ready"]);
  assert.equal(f.stopped(), 1);
  assert.equal(f.video.srcObject, null);
});

test("permission granted after cancel cannot replace a new preview", async () => {
  const f = fixture();
  const pending = Promise.withResolvers();
  const close = f.start(() => pending.promise);
  close();
  const replacement = {};
  f.video.srcObject = replacement;
  pending.resolve(f.stream);
  await tick();
  assert.deepEqual(f.events, []);
  assert.equal(f.stopped(), 1);
  assert.equal(f.video.srcObject, replacement);
});

test("exit during playback startup cannot re-enable the preview", async () => {
  const f = fixture();
  const play = Promise.withResolvers();
  f.video.play = () => play.promise;
  const close = f.start();
  await tick();
  close();
  play.resolve();
  await tick();
  assert.deepEqual(f.events, []);
  assert.equal(f.stopped(), 1);
  assert.equal(f.video.srcObject, null);
});

test("access denied, camera absent, device busy and unsupported contexts can be retried", async () => {
  for (const [name, match] of [
    ["NotAllowedError", /blocked/],
    ["NotFoundError", /No camera/],
    ["NotReadableError", /Close other apps/],
  ]) {
    const f = fixture();
    f.start(async () => {
      throw new DOMException("", name);
    });
    await tick();
    assert.match(f.events[0], match);
    const close = f.start();
    await tick();
    assert.equal(f.events[1], "ready");
    close();
  }
  let reason;
  openPreview(
    {},
    assert.fail,
    (message) => {
      reason = message;
    },
    null,
  );
  assert.match(reason, /HTTPS/);
});

test("disconnect or playback failure clears the video and stops the camera", async () => {
  for (const disconnect of [true, false]) {
    const f = fixture();
    if (!disconnect)
      f.video.play = async () => {
        throw Error("playback failed");
      };
    const close = f.start();
    await tick();
    if (disconnect) f.track.dispatchEvent(new Event("ended"));
    close();
    assert.match(f.events.at(-1), disconnect ? /disconnected/ : /preview/);
    assert.equal(f.video.srcObject, null);
    assert.equal(f.stopped(), 1);
  }
});
