const messages = {
  NotAllowedError: "Camera blocked. Allow camera access in your browser and try again.",
  SecurityError: "Camera blocked by your browser settings.",
  NotFoundError: "No camera found. Connect a camera and try again.",
  NotReadableError: "Camera unavailable. Close other apps using it and try again.",
};

function release(stream) {
  stream?.getTracks().forEach((track) => track.stop());
}

// Return a disposer immediately, even while the permission dialog is open.
export function openPreview(video, onReady, onError, devices = navigator.mediaDevices) {
  let closed = false;
  let stream;
  let track;

  function close() {
    if (closed) return;
    closed = true;
    track?.removeEventListener("mute", disconnected);
    track?.removeEventListener("ended", disconnected);
    if (video.srcObject === stream) video.srcObject = null;
    release(stream);
  }

  function fail(message) {
    if (closed) return;
    close();
    onError(message);
  }

  function disconnected() {
    fail("Camera disconnected. Reconnect it and try again.");
  }

  async function start() {
    if (!devices?.getUserMedia) {
      fail("Camera unavailable. Use a supported browser over HTTPS.");
      return;
    }
    try {
      stream = await devices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      if (closed) {
        release(stream);
        return;
      }
      track = stream.getVideoTracks()[0];
      if (!track || track.readyState === "ended") return disconnected();
      track.addEventListener("mute", disconnected);
      track.addEventListener("ended", disconnected);
      video.srcObject = stream;
      await video.play();
      if (track.muted) return disconnected();
      if (!closed) onReady();
    } catch (err) {
      fail(messages[err.name] || "Couldn’t start the preview. Check your camera and try again.");
    }
  }
  start();
  return close;
}
