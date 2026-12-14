import { at } from "./Workspace";
import { useState, useEffect, useContext } from "react";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { db } from "../../firebase/firebase";
import { AuthContext } from "../../context/AuthContext";
import { ToastContext } from "../../context/ToastContext";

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

  useEffect(() => {
    loadGoals();
  }, []);

  const loadGoals = async () => {
    try {
      const goalsDoc = await getDoc(doc(db, "studentGoals", currentUser.uid));
      if (goalsDoc.exists()) {
        setGoals(goalsDoc.data());
        setEditGoals(goalsDoc.data());
      }
    } catch (error) {
      console.error("Error loading goals:", error);
    }
  };

  const saveGoals = async (e) => {
    e.preventDefault();
    try {
      await setDoc(doc(db, "studentGoals", currentUser.uid), editGoals);
      setGoals(editGoals);
      setShowSetGoals(false);
      success("Goals updated successfully!", 3000);
    } catch (err) {
      console.error("Error saving goals:", err);
      error("Error saving goals", 3000);
    }
  };

  const targets = [
    ["targetScore", "Average score", stats.avgScore, 100],
    [
      "weeklyQuizzes",
      "Exams in the last 7 days",
      myAttempts.filter((a) => at(a.submittedAt) > Date.now() - 604800000).length,
    ],
    [
      "perfectScores",
      "Perfect scores",
      myAttempts.filter((a) => a.total && a.score === a.total).length,
    ],
    ["streak", "Consecutive days", stats.streak],
  ];
  return (
    <section className="paper">
      <div className="spread">
        <h2>Learning targets</h2>
        <button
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
        {showSetGoals && <button className="solid">Save goals</button>}
      </form>
    </section>
  );
}
