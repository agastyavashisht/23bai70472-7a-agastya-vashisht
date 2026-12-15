import { useEffect, useRef, useState } from "react";
import { FiVideo, FiVideoOff } from "react-icons/fi";
import { openPreview } from "../../utils/practiceCamera";

export default function PracticeCamera() {
  const video = useRef(null);
  const dispose = useRef(null);
  const [state, setState] = useState("off");
  const [message, setMessage] = useState("");
  const live = state === "live";
  const waiting = state === "pending";

  function stop() {
    dispose.current?.();
    dispose.current = null;
    setState("off");
    setMessage("");
  }

  useEffect(() => {
    function hide() {
      if (document.hidden) stop();
    }
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", stop);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("pagehide", stop);
      dispose.current?.();
    };
  }, []);

  function start() {
    setState("pending");
    setMessage("");
    dispose.current = openPreview(
      video.current,
      () => setState("live"),
      (reason) => {
        setState("off");
        setMessage(reason);
      },
    );
  }

  return (
    <section className="camera-dock practice-camera" aria-label="Practice camera">
      <video ref={video} muted playsInline hidden={!live} aria-label="Your camera preview" />
      <div className="camera-info">
        <button
          type="button"
          aria-label={live ? "Turn off camera" : undefined}
          onClick={live || waiting ? stop : start}
        >
          {live || waiting ? <FiVideoOff /> : <FiVideo />}
          {live ? (
            <>
              Turn off<span> camera</span>
            </>
          ) : waiting ? (
            "Cancel"
          ) : message ? (
            "Try again"
          ) : (
            "Turn on camera"
          )}
        </button>
        <p role="status" className={message ? "camera-issue" : ""}>
          {message
            ? message + " You can continue without it."
            : waiting
              ? "Waiting for camera permission…"
              : live
                ? "Only you can see this."
                : "Optional · No recording"}
        </p>
      </div>
    </section>
  );
}
