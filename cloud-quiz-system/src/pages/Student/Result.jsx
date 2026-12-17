import { useEffect, useState } from "react";
import { apiFetch } from "../../services/api";
import { Link, useSearchParams } from "react-router-dom";
import Workspace from "./Workspace";
import AITutor from "../../components/AITutor";
import QuestionPractice from "../../components/QuestionPractice";
import { missedQuestions } from "../../utils/questionTools";
import { answerStatus, scoreOf, percent } from "../../utils/assessment";
import { date } from "./workspaceTools";

export default function Result() {
  const [params] = useSearchParams();
  const id = params.get("attempt");
  const [revision, refresh] = useState(0);
  return (
    <AttemptResult key={JSON.stringify([id, revision])} id={id} retry={() => refresh((n) => n + 1)} />
  );
}

function AttemptResult({ id, retry }) {
  const [state, set] = useState(null);
  const [issue, fail] = useState("");
  const [filter, choose] = useState("All");
  const [practicing, practice] = useState(false);
  useEffect(() => {
    if (!id) return;
    let live = true;
    apiFetch("/api/exams/results/" + encodeURIComponent(id))
      .then((v) => {
        if (live) set({ ...v, id });
      })
      .catch((e) => {
        if (live) fail(e.message);
      });
    return () => {
      live = false;
    };
  }, [id]);
  if (id && state?.id !== id)
    return (
      <Workspace active="analytics" title="Results">
        <p role={issue ? "alert" : "status"}>{issue || "Loading your result…"}</p>
        {issue && (
          <>
            <button onClick={retry}>Retry</button>
            <Link to="/student?tab=analytics">Attempt history</Link>
          </>
        )}
      </Workspace>
    );
  if (!state)
    return (
      <Workspace active="analytics" title="Results">
        <Link to="/student?tab=analytics">See attempt history →</Link>
      </Workspace>
    );
  const { answers = {}, score, total, quizTitle } = state;
  const questions = state.reviewPending ? [] : state.questions || [];
  const missed = missedQuestions(state);
  const rows = questions.map((q, i) => ({ q, i, status: answerStatus(q, answers) }));
  const visible = filter === "All" ? rows : rows.filter((r) => r.status === filter);
  const percentage = scoreOf(state);
  const passed = percentage !== null && percentage >= 50;
  const grade =
    percentage >= 90
      ? "A+"
      : percentage >= 80
        ? "A"
        : percentage >= 70
          ? "B"
          : percentage >= 60
            ? "C"
            : passed
              ? "D"
              : "F";
  return (
    <Workspace title="Exam results" active="analytics">
      <section className="next">
        <div>
          <small>{quizTitle}</small>
          <h2>{percentage === null ? "Ungraded" : percent(percentage) + " · Grade " + grade}</h2>
          {percentage !== null && (
            <p>
              {score} of {total} correct · {passed ? "Passed" : "Below pass mark"}
            </p>
          )}
        </div>
        <Link className="solid" to="/student?tab=analytics">
          View progress →
        </Link>
      </section>
      <section className="paper">
        <div className="spread">
          <h2>Answer review</h2>
          {missed.length > 0 && (
            <button className="outline" onClick={() => practice(true)}>
              Practice missed questions ({missed.length})
            </button>
          )}
        </div>
        {practicing && missed.length > 0 && (
          <QuestionPractice questions={missed} title={quizTitle || "Missed questions"}
            close={() => practice(false)} />
        )}
        {state.reviewPending ? (
          <div className="spread">
            <p>Review opens {date(state.reviewAfter, { dateStyle: "medium", timeStyle: "short" })}.</p>
            <button className="outline" onClick={retry}>
              Check availability
            </button>
          </div>
        ) : (
          !questions.length && <p>No question review was recorded for this attempt.</p>
        )}
        {rows.length > 0 && (
          <div className="switches" role="group" aria-label="Filter answers">
            {["All", "Incorrect", "Skipped", "Correct"].map((label) => {
              const count =
                label === "All" ? rows.length : rows.filter((r) => r.status === label).length;
              return (
                <button
                  key={label}
                  disabled={!count}
                  aria-pressed={label === filter}
                  onClick={() => choose(label)}
                >
                  {label} ({count})
                </button>
              );
            })}
          </div>
        )}
        {visible.map(({ q, i, status }) => {
          const selected = answers[q.id];
          return (
            <details key={q.id} open={status !== "Correct" || filter === "Correct"}>
              <summary>
                {i + 1}. {q.questionText} ·{" "}
                <span
                  className={status === "Incorrect" ? "low" : status === "Correct" ? "mark" : "quiet"}
                >
                  {status}
                </span>
              </summary>
              {q.options.map((option, j) => (
                <div key={j} className="line">
                  <span className="grow">{option}</span>
                  {status !== "Skipped" && Number(selected) === j && <strong>Your answer</strong>}
                  {Number(q.correctIndex) === j && <strong className="mark">Correct</strong>}
                </div>
              ))}
              {q.explanation && <p className="reading">{q.explanation}</p>}
            </details>
          );
        })}
      </section>
      {!!questions.length && <AITutor questions={questions} answers={answers} />}
    </Workspace>
  );
}
