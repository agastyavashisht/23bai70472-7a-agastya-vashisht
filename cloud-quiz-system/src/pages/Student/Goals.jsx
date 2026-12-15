import { at, useClock } from "./workspaceTools";
import { useState, useEffect, useContext } from "react";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { db } from "../../firebase/firebase";
import { AuthContext } from "../../context/AuthContext";
import { ToastContext } from "../../context/ToastContext";
import { scoreOf } from "../../utils/assessment";

export default function Goals({ stats, myAttempts }) {
  const { currentUser } = useContext(AuthContext);
  const { success, error } = useContext(ToastContext);
  const [goals, setGoals] = useState({
    targetScore: 80,
    weeklyQuizzes: 3,
    perfectScores: 5,
    streak: 7,
  });
  const [showSetGoals, setShowSetGoals] = useState(false);
  const [editGoals, setEditGoals] = useState(goals);
  const [saving, setSaving] = useState(false);
  const [load, setLoad] = useState("loading");
  const [revision, retry] = useState(0);

  const now = useClock();
  useEffect(() => {
    let live = true;
    getDoc(doc(db, "studentGoals", currentUser.uid))
      .then((snapshot) => {
        if (live && snapshot.exists()) {
          setGoals(snapshot.data());
          setEditGoals(snapshot.data());
        }
        if (live) setLoad("ready");
      })
      .catch(() => {
        if (live) setLoad("failed");
      });
    return () => {
      live = false;
    };
  }, [currentUser.uid, revision]);
  const saveGoals = async (e) => {
    e.preventDefault();
    if (saving || !showSetGoals || load !== "ready") return;
    setSaving(true);
    try {
      await setDoc(doc(db, "studentGoals", currentUser.uid), editGoals);
      setGoals(editGoals);
      setShowSetGoals(false);
      success("Goals updated successfully!", 3000);
    } catch (err) {
      console.error("Error saving goals:", err);
      error("Error saving goals", 3000);
    } finally {
      setSaving(false);
    }
  };

  if (load === "loading") return <p role="status">Loading targets…</p>;
  if (load === "failed")
    return (
      <p role="alert">
        Couldn’t load targets.{" "}
        <button
          onClick={() => {
            setLoad("loading");
            retry((n) => n + 1);
          }}
        >
          Try again
        </button>
      </p>
    );
  const targets = [
    ["targetScore", "Average score", stats.avgScore, 100],
    [
      "weeklyQuizzes",
      "Exams in the last 7 days",
      myAttempts.filter((a) => at(a.submittedAt) > now - 604800000).length,
    ],
    ["perfectScores", "Perfect scores", myAttempts.filter((a) => scoreOf(a) === 100).length],
    ["streak", "Consecutive days", stats.streak],
  ];
  return (
    <section className="paper">
      <div className="spread">
        <h2>Learning targets</h2>
        <button
          disabled={saving}
          onClick={() => {
            setEditGoals(goals);
            setShowSetGoals(!showSetGoals);
          }}
        >
          {showSetGoals ? "Cancel" : "Edit goals"}
        </button>
      </div>
      <form onSubmit={saveGoals}>
        {targets.map(([key, label, value, max]) => (
          <div className="target" key={key}>
            <div className="spread">
              <strong>{label}</strong>
              {showSetGoals ? (
                <input
                  disabled={saving}
                  aria-label={label}
                  type="number"
                  min="1"
                  max={max}
                  required
                  value={editGoals[key] ?? ""}
                  onChange={(e) =>
                    setEditGoals({
                      ...editGoals,
                      [key]: e.target.value === "" ? "" : Number(e.target.value),
                    })
                  }
                />
              ) : (
                <span>
                  {value} / {goals[key]}
                  {max ? "%" : ""}
                </span>
              )}
            </div>
            <progress aria-label={label} max={goals[key]} value={value} />
          </div>
        ))}
        {showSetGoals && (
          <button className="solid" disabled={saving}>
            {saving ? "Saving…" : "Save goals"}
          </button>
        )}
      </form>
    </section>
  );
}
