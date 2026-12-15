import { useEffect, useState } from "react";
import { apiFetch } from "../../services/api";
import { Link, useSearchParams } from "react-router-dom";
import Workspace from "./Workspace";
import AITutor from "../../components/AITutor";

export default function Result() {
  const [params] = useSearchParams();
  const id = params.get("attempt");
  const [state, set] = useState(null);
  const [issue, fail] = useState("");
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
        <p>{issue || "Loading your result…"}</p>
        {issue && (
          <>
            <button onClick={() => window.location.reload()}>Retry</button>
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
  const { questions = [], answers = {}, score, total, quizTitle } = state;
  const percent = total ? Number(((score * 100) / total).toFixed(1)) : 0;
  const passed = total > 0 && score * 2 >= total;
  const grade =
    percent >= 90
      ? "A+"
      : percent >= 80
        ? "A"
        : percent >= 70
          ? "B"
          : percent >= 60
            ? "C"
            : passed
              ? "D"
              : "F";
  return (
    <Workspace title="Exam results" active="analytics">
      <section className="next">
        <div>
          <small>{quizTitle}</small>
          <h2>
            {percent}% · Grade {grade}
          </h2>
          <p>
            {score} of {total} correct · {passed ? "Passed" : "Below pass mark"}
          </p>
        </div>
        <Link className="solid" to="/student?tab=analytics">
          View progress →
        </Link>
      </section>
      <section className="paper">
        <h2>Answer review</h2>
        {state.reviewPending ? (
          <p>
            Answers and explanations will be available on {new Date(state.reviewAfter).toLocaleString()}
            . Reopen this result from your progress page then.
          </p>
        ) : (
          !questions.length && <p>No question review was recorded for this attempt.</p>
        )}
        {questions.map((q, i) => {
          const selected = answers[q.id];
          const correct = Number(selected) === Number(q.correctIndex);
          return (
            <details key={q.id} open={!correct}>
              <summary>
                {i + 1}. {q.questionText} ·{" "}
                {selected === undefined ? "Skipped" : correct ? "Correct" : "Incorrect"}
              </summary>
              {q.options.map((option, j) => (
                <div key={j} className="line">
                  <span className="grow">{option}</span>
                  {Number(selected) === j && <strong>Your answer</strong>}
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
