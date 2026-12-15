import { useState, useContext, useEffect } from "react";
import { useParams, useSearchParams, Link } from "react-router-dom";
import { FiFlag, FiArrowLeft } from "react-icons/fi";
import {
  getQuizById,
  getAllQuizzes,
  getQuizAttempts,
  getAttemptsByTeacher,
} from "../../services/quizService";
import { getUserById } from "../../services/userService";
import { AuthContext } from "../../context/AuthContext";
import Desk, { Metrics, Switches } from "./Desk";
import { at, date } from "../Student/workspaceTools";

const stamp = (t) => date(t, { dateStyle: "medium", timeStyle: "short" });
const percent = (n) => (Number.isFinite(n) ? Number(n.toFixed(1)) + "%" : "—");
export default function AllReports() {
  const { quizId } = useParams();
  return <Reports key={quizId || "all"} quizId={quizId} />;
}
function Reports({ quizId }) {
  const [params] = useSearchParams();
  const { currentUser } = useContext(AuthContext);
  const [data, set] = useState(null);
  const [quiz, choose] = useState("");
  const [term, search] = useState("");
  const [filter, change] = useState(params.get("flagged") === "1" ? "flag" : "all");
  useEffect(() => {
    let live = true;

    async function load() {
      const mine = (quizId ? [await getQuizById(quizId)] : await getAllQuizzes()).filter(
        (q) => q?.createdBy === currentUser.uid,
      );
      if (quizId && !mine.length) throw Error("Quiz unavailable.");
      const lookup = new Map(mine.map((q) => [q.id, q.title]));
      const list = quizId
        ? await getQuizAttempts(quizId)
        : await getAttemptsByTeacher(currentUser.uid, mine);
      const users = new Map();
      await Promise.all(
        [...new Set(list.map((a) => a.studentId))].map(async (id) => {
          const u = await getUserById(id).catch(() => null);
          users.set(id, u?.email || u?.displayName || "Unknown student");
        }),
      );
      if (live)
        set({
          mine,
          list: list
            .map((a) => ({
              ...a,
              name: users.get(a.studentId),
              title: a.quizTitle || lookup.get(a.quizId),
            }))
            .sort((a, b) => at(b.submittedAt) - at(a.submittedAt)),
        });
    }
    load().catch(() => {
      if (live) set({ failed: true });
    });
    return () => {
      live = false;
    };
  }, [quizId, currentUser.uid]);
  const selected = quizId || quiz;
  const attempts = (data?.list || []).filter(
    (a) =>
      (!selected || a.quizId === selected) && a.name.toLowerCase().includes(term.toLowerCase().trim()),
  );
  const flagged = attempts.filter((a) => a.suspiciousActivity);
  const visible = filter === "flag" ? flagged : attempts;
  const scores = attempts.filter((a) => a.total > 0).map((a) => (100 * a.score) / a.total);
  const average = scores.reduce((sum, s) => sum + s, 0) / scores.length;
  const pass = scores.filter((s) => s >= 50).length / scores.length;
  return (
    <Desk active="reports" title={quizId ? data?.mine?.[0]?.title || "Quiz results" : "Reports"}>
      {quizId && (
        <div className="spread">
          <Link to="/teacher/reports">
            <FiArrowLeft />
            All reports
          </Link>
          <Link to={"/teacher/edit/" + quizId}>Edit quiz</Link>
        </div>
      )}
      {!data ? (
        <p>Loading results…</p>
      ) : data.failed ? (
        <p className="low" role="alert">
          Could not open these results.
        </p>
      ) : (
        <>
          <div className="spread">
            {!quizId && (
              <select value={quiz} onChange={(e) => choose(e.target.value)} aria-label="Filter by quiz">
                <option value="">All quizzes</option>
                {data.mine.map((q) => (
                  <option key={q.id} value={q.id}>
                    {q.title}
                  </option>
                ))}
              </select>
            )}
            <input
              type="search"
              aria-label="Search students"
              value={term}
              onChange={(e) => search(e.target.value)}
              placeholder="Search by student email"
            />
          </div>
          <Metrics
            items={[
              ["Attempts", attempts.length],
              ["Students", new Set(attempts.map((a) => a.studentId)).size],
              ["Average score", percent(average)],
              ["Pass rate", percent(pass * 100)],
            ]}
          />
          <section className="paper">
            <div className="spread">
              <h2>Student attempts</h2>
              <Switches
                value={filter}
                onChange={change}
                items={[
                  ["all", "All attempts"],
                  ["flag", "Flagged (" + flagged.length + ")"],
                ]}
              />
            </div>
            <p>
              Pass mark 50%{" "}
              {scores.length > 0 &&
                " · Highest " +
                  percent(Math.max(...scores)) +
                  " · Lowest " +
                  percent(Math.min(...scores))}
            </p>
            {visible.map((a) => (
              <details className="attempt" key={a.id}>
                <summary>
                  <span>
                    {a.name}
                    <span className="quiet">
                      {a.title} · {stamp(a.submittedAt)}
                    </span>
                  </span>
                  {a.suspiciousActivity && (
                    <span className="low">
                      <FiFlag /> Flagged
                    </span>
                  )}
                  <strong>
                    {a.score}/{a.total} · {percent((100 * a.score) / a.total)}
                  </strong>
                </summary>
                <div className="stack">
                  {a.analysis && (
                    <div className="pair">
                      <p>
                        Confident answers · {a.analysis.correctSure || 0} correct,{" "}
                        {a.analysis.wrongSure || 0} incorrect
                      </p>
                      <p>
                        Guesses · {a.analysis.correctGuess || 0} correct, {a.analysis.wrongGuess || 0}{" "}
                        incorrect
                      </p>
                    </div>
                  )}
                  {a.reportedQuestions?.map((r, i) => (
                    <div key={i}>
                      <small>Reported question</small>
                      <h3>{r.questionText}</h3>
                      <p>{r.reason}</p>
                    </div>
                  ))}
                  {a.comments?.map((c, i) => (
                    <div key={i}>
                      <small>Comment</small>
                      <h3>{c.questionText}</h3>
                      <p>{c.comment}</p>
                    </div>
                  ))}
                  <p>
                    {a.activityCount || 0} activity alerts · {a.aiDetections?.length || 0} monitoring{" "}
                    {a.aiDetections?.length === 1 ? "event" : "events"}
                  </p>
                  {a.aiDetections?.map((d, i) => (
                    <p key={i}>
                      {stamp(d.timestamp)} · {d.reasons?.join(", ")}
                    </p>
                  ))}
                  {a.suspiciousActivity && (
                    <p>Review this attempt before drawing conclusions about the student.</p>
                  )}
                  {!quizId && (
                    <div>
                      <Link className="outline" to={"/teacher/analytics/" + a.quizId}>
                        Quiz results
                      </Link>
                    </div>
                  )}
                </div>
              </details>
            ))}
            {!visible.length && <p className="empty">No matching attempts.</p>}
          </section>
        </>
      )}
    </Desk>
  );
}
