import { reportPDF, reportRows } from "../../utils/reportFile";
import { download, workbook } from "../../utils/workbook";
import { useState, useContext, useEffect } from "react";
import { useParams, useSearchParams, Link } from "react-router-dom";
import { FiFlag, FiArrowLeft, FiRefreshCw } from "react-icons/fi";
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
import { percent, scoreOf, summarizeScores } from "../../utils/assessment";

const stamp = (t) => date(t, { dateStyle: "medium", timeStyle: "short" });
export default function AllReports() {
  const { quizId } = useParams();
  return <Reports key={quizId || "all"} quizId={quizId} />;
}
function Reports({ quizId }) {
  const [params, setParams] = useSearchParams();
  const { currentUser } = useContext(AuthContext);
  const [data, set] = useState(null);
  const [quiz, choose] = useState("");
  const [term, search] = useState("");
  const filter = params.get("flagged") === "1" ? "flag" : "all";
  const [revision, reload] = useState(0);
  function refresh() {
    set(null);
    reload((n) => n + 1);
  }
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
        [...new Set(list.map((a) => a.studentId).filter(Boolean))].map(async (id) => {
          const u = await getUserById(id).catch(() => null);
          users.set(id, u);
        }),
      );
      if (live)
        set({
          mine,
          updated: Date.now(),
          list: list
            .map((a) => ({
              ...a,
              name:
                users.get(a.studentId)?.name ||
                users.get(a.studentId)?.displayName ||
                users.get(a.studentId)?.email ||
                "Unknown student",
              email: users.get(a.studentId)?.email || "",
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
  }, [quizId, currentUser.uid, revision]);
  const selected = quizId || (data?.mine?.some((q) => q.id === quiz) ? quiz : "");
  const attempts = (data?.list || []).filter(
    (a) =>
      (!selected || a.quizId === selected) &&
      (a.name + " " + a.email).toLowerCase().includes(term.toLowerCase().trim()),
  );
  const flagged = attempts.filter((a) => a.suspiciousActivity);
  const visible = filter === "flag" ? flagged : attempts;
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState("");
  async function exportFile(format) {
    setExporting(true);
    setExportError("");
    try {
      const rows = reportRows(visible, stamp);
      download(format === "pdf" ? await reportPDF(rows) : workbook(rows),
        "EdCue-attempts-" + new Date().toISOString().slice(0,10) + "." + format);
    } catch (e) {
      setExportError(e.message || "Could not export this selection.");
    } finally {
      setExporting(false);
    }
  }
  const { scores, average, passRate } = summarizeScores(visible);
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
        <p role="status">Loading results…</p>
      ) : data.failed ? (
        <p className="low" role="alert">
          Could not open these results. <button onClick={refresh}>Try again</button>
        </p>
      ) : (
        <>
          <div className="spread report-controls">
            {!quizId && (
              <select
                value={selected}
                onChange={(e) => choose(e.target.value)}
                aria-label="Filter by quiz"
              >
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
              placeholder="Student name or email"
            />
            <div className="row">
              <p>Updated {date(data.updated, { timeStyle: "short" })}</p>
              <button className="outline" onClick={refresh}>
                <FiRefreshCw /> Refresh
              </button>
            </div>
          </div>
          <div className="spread">
            <Switches
              value={filter}
              onChange={(key) => setParams(key === "flag" ? { flagged: "1" } : {})}
              items={[
                ["all", "All attempts (" + attempts.length + ")"],
                ["flag", "Flagged (" + flagged.length + ")"],
              ]}
            />
            {((selected && !quizId) || term || filter === "flag") && (
              <button
                onClick={() => {
                  choose("");
                  search("");
                  setParams({});
                }}
              >
                Clear filters
              </button>
            )}
          </div>
          <div className="spread paper">
            <p role="status">{exporting ? "Preparing file…" : "Export " + visible.length + " matching attempts"}</p>
            <div className="row">
              <button className="outline" disabled={exporting || !visible.length} onClick={() => exportFile("pdf")}>Download PDF</button>
              <button className="solid" disabled={exporting || !visible.length} onClick={() => exportFile("xlsx")}>Download Excel</button>
            </div>
            {exportError && <p role="alert">{exportError}</p>}
          </div>
          <Metrics
            items={[
              ["Attempts", visible.length],
              ["Students", new Set(visible.map((a) => a.studentId).filter(Boolean)).size],
              ["Average score", percent(average)],
              ["Pass rate", percent(passRate)],
            ]}
          />
          <section className="paper">
            <div className="spread">
              <h2>Student attempts</h2>
              <p role="status">
                {visible.length} matching · {scores.length} graded
              </p>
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
                    {a.email && a.email !== a.name && <span className="quiet">{a.email}</span>}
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
                    {scoreOf(a) === null
                      ? "Ungraded"
                      : a.score + "/" + a.total + " · " + percent(scoreOf(a))}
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
