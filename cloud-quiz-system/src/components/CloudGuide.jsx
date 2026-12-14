import { useEffect, useRef, useState } from "react";
import { FiCloud } from "react-icons/fi";

export default function CloudGuide() {
  const guide = useRef(null);
  const [paused, setPaused] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  useEffect(() => {
    const cloud = guide.current;
    const card = cloud.closest(".sage-card");
    function lookAt(x, y) {
      const box = cloud.getBoundingClientRect();
      cloud.style.setProperty("--look-x", 6 * Math.tanh((x - box.left - box.width / 2) / 140) + "px");
      cloud.style.setProperty("--look-y", 4 * Math.tanh((y - box.top - box.height / 2) / 110) + "px");
    }
    function follow(event) {
      lookAt(event.clientX, event.clientY);
    }
    function read(event) {
      if (!event.target.matches("input[type=email], input[autocomplete=name]")) return;
      const box = event.target.getBoundingClientRect();
      lookAt(box.left + Math.min(box.width, 16 + event.target.value.length * 8), box.top);
    }
    if (paused) return;
    window.addEventListener("pointermove", follow);
    card.addEventListener("input", read);
    return () => {
      window.removeEventListener("pointermove", follow);
      card.removeEventListener("input", read);
    };
  }, [paused]);

  return <>
    <div className="auth-brand"><FiCloud />CloudQuiz</div>
    <button type="button" className="motion-control" onClick={() => setPaused(!paused)}>
      {paused ? "Play motion" : "Pause motion"}
    </button>
    <div ref={guide} className={paused ? "guide paused" : "guide"} aria-hidden="true">
      <div className="puff"><i className="cap"/><div className="face"><i/><b/><i/></div></div>
      <div className="paw left"/><div className="paw right"/>
    </div>
  </>;
}
