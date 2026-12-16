import artwork from "../assets/edcue.png";
import "../styles/edcue.css";

// Both views use the same artwork. The lettering begins at x=811.
export default function EdCue({ withName = false }) {
  if (withName)
    return (
      <span className="edcue-lockup">
        <img src={artwork} width="2172" height="724" alt="EdCue" />
        <img
          src={artwork}
          width="2172"
          height="724"
          aria-hidden="true"
          alt=""
          className="edcue-reverse"
        />
      </span>
    );
  return (
    <span className="edcue-mark">
      <img src={artwork} width="2172" height="724" alt="EdCue" />
    </span>
  );
}
