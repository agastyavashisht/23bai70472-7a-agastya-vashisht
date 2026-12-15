import { useState, useEffect, useContext } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { FiPlus, FiCheck, FiArrowLeft, FiTrash2 } from "react-icons/fi";
import { AuthContext } from "../../context/AuthContext";
import { ToastContext } from "../../context/ToastContext";
import {
  getQuizById,
  getQuizQuestions,
  createQuiz,
  updateQuiz,
  deleteQuiz,
  addQuestionToQuiz,
  updateQuestion,
  deleteQuestion,
} from "../../services/quizService";
import Desk, { Field } from "./Desk";
import { at } from "../Student/Workspace";

export function QuestionForm({ initial, onSave, cancel, busy }) {
  const [q, set] = useState(
    initial
      ? { ...initial, correctIndex: Number(initial.correctIndex) }
      : { questionText: "", options: ["", "", "", ""], correctIndex: null },
  );
  function submit(e) {
    e.preventDefault();
    if (!busy)
      onSave({ ...q, questionText: q.questionText.trim(), options: q.options.map((a) => a.trim()) });
  }
  return (
    <form className="stack" onSubmit={submit}>
      <Field
        label="Question"
        as="textarea"
        placeholder="Enter the question"
        rows={2}
        required
        value={q.questionText}
        change={(v) => set({ ...q, questionText: v })}
      />
      <p>Select the circle beside the correct answer.</p>
      {q.options.map((opt, i) => (
        <div key={i} className="answer">
          <input
            aria-label={"Mark answer " + (i + 1) + " correct"}
            type="radio"
            name="correct"
            required
            checked={q.correctIndex === i}
            onChange={() => set({ ...q, correctIndex: i })}
          />
          <input
            aria-label={"Answer " + (i + 1)}
            required
            placeholder={"Answer " + (i + 1)}
            value={opt}
            onChange={(e) =>
              set({ ...q, options: q.options.map((a, j) => (j === i ? e.target.value : a)) })
            }
          />
        </div>
      ))}
      {initial?.explanation != null && (
        <Field
          label="Explanation"
          as="textarea"
          value={q.explanation}
          change={(v) => set({ ...q, explanation: v })}
        />
      )}
      <div className="row">
        <button
          disabled={busy || !q.questionText.trim() || q.options.some((a) => !a.trim())}
          className="solid"
        >
          <FiCheck />
          Save question
        </button>
        <button disabled={busy} type="button" onClick={cancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}
export function Question({ q, index, children }) {
  return (
    <div className="stack">
      <div>
        <small>
          Question {index + 1} {q.difficulty && " · " + q.difficulty}
        </small>
        <h2>{q.questionText}</h2>
      </div>
      <div className="pair">
        {q.options.map((a, i) => (
          <div key={i} className={i === Number(q.correctIndex) ? "option right" : "option"}>
            {String.fromCharCode(65 + i)}. {a}{" "}
            {i === Number(q.correctIndex) && <FiCheck aria-label="correct" />}
          </div>
        ))}
      </div>
      {q.explanation && <p>{q.explanation}</p>}
      <div className="row">{children}</div>
    </div>
  );
}
function localTime(value) {
  if (!value) return "";
  const d = new Date(at(value));
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}
export default function EditQuiz() {
  const { quizId } = useParams();
  const navigate = useNavigate();
  const { currentUser } = useContext(AuthContext);
  const { error, success } = useContext(ToastContext);
  const [ready, show] = useState(!quizId);
  const [title, setTitle] = useState("");
  const [topic, setTopic] = useState("");
  const [duration, setDuration] = useState(30);
  const [generated, setGenerated] = useState(false);
  const [deadline, setDeadline] = useState("");
  const [questions, set] = useState([]);
  const [edit, select] = useState(null);
  const [busy, block] = useState(false);
  useEffect(() => {
    if (!quizId) return;
    let live = true;
    show(false);
    async function load() {
      const q = await getQuizById(quizId);
      if (!q || q.createdBy !== currentUser.uid) throw Error("Quiz unavailable.");
      const items = await getQuizQuestions(quizId);
      if (!live) return;
      setGenerated(!!q.aiGenerated);
      setTitle(q.title);
      setTopic(q.topic);
      setDuration(q.duration);
      setDeadline(localTime(q.deadline));
      set(items);
      select(items.length ? null : "new");
      show(true);
    }
    load().catch((e) => {
      if (live) {
        error(e.message);
        navigate("/teacher?tab=quizzes");
      }
    });
    return () => {
      live = false;
    };
  }, [quizId, currentUser.uid]);
  async function run(fn) {
    if (busy) return;
    block(true);
    try {
      await fn();
    } catch (e) {
      error(e.message);
    } finally {
      block(false);
    }
  }
  function save(e) {
    e.preventDefault();
    run(async () => {
      const info = {
        title: title.trim(),
        topic: topic.trim(),
        duration: Number(duration),
        deadline: deadline ? new Date(deadline).getTime() : null,
      };
      if (quizId) {
        await updateQuiz(quizId, info);
        success("Quiz details saved.");
      } else {
        const id = await createQuiz({ ...info, createdBy: currentUser.uid });
        navigate("/teacher/edit/" + id);
      }
    });
  }
  function saveQuestion(q) {
    run(async () => {
      if (edit === "new") {
        await addQuestionToQuiz(quizId, q);
        set(await getQuizQuestions(quizId));
      } else {
        const { questionText, options, correctIndex, explanation } = q;
        await updateQuestion(quizId, edit, {
          questionText,
          options,
          correctIndex,
          ...(explanation != null ? { explanation } : {}),
        });
        set(questions.map((item) => (item.id === edit ? q : item)));
      }
      select(null);
      success("Question saved.");
    });
  }
  return (
    <Desk active={quizId ? "quizzes" : "create"} title={quizId ? "Edit quiz" : "Create quiz"}>
      {!ready ? (
        <p>Loading quiz…</p>
      ) : (
        <>
          <div className="spread">
            <Link to="/teacher?tab=quizzes">
              <FiArrowLeft />
              My quizzes
            </Link>
            {quizId ? (
              <div className="row">
                {generated && (
                  <Link to={"/teacher/ai-generator?review=" + quizId}>Review AI drafts</Link>
                )}
                <Link to={"/teacher/analytics/" + quizId}>View results</Link>
              </div>
            ) : (
              <Link to="/teacher/ai-generator">Generate with AI</Link>
            )}
          </div>
          <div className="composegrid">
            <form className="paper stack" onSubmit={save}>
              <h2>Quiz details</h2>
              <Field
                label="Quiz title"
                change={setTitle}
                value={title}
                placeholder="Midterm assessment"
                required
                pattern=".*\S.*"
              />
              <Field
                label="Topic"
                change={setTopic}
                value={topic}
                placeholder="Computer networks"
                required
                pattern=".*\S.*"
              />
              <Field
                label="Duration in minutes"
                change={setDuration}
                value={duration}
                type="number"
                min="1"
                required
              />
              <Field
                label="Deadline (optional)"
                change={setDeadline}
                value={deadline}
                type="datetime-local"
                min={quizId ? undefined : localTime(Date.now())}
              />
              <button disabled={busy} className="solid">
                {quizId ? "Save details" : "Create and add questions"}
              </button>
              {quizId && (
                <button
                  type="button"
                  className="low"
                  disabled={busy}
                  onClick={() => {
                    if (window.confirm("Delete this quiz and all its questions?"))
                      run(async () => {
                        await deleteQuiz(quizId);
                        navigate("/teacher?tab=quizzes");
                      });
                  }}
                >
                  <FiTrash2 />
                  Delete quiz
                </button>
              )}
            </form>
            <div className="stack">
              <section className="paper">
                <div className="spread">
                  <h2>Questions · {questions.length}</h2>
                  {quizId && (
                    <button
                      className="solid"
                      disabled={edit !== null || busy}
                      onClick={() => select("new")}
                    >
                      <FiPlus />
                      Add question
                    </button>
                  )}
                </div>
                {!quizId ? (
                  <p>
                    Save your quiz details first. You can then add multiple-choice questions and mark
                    the correct answers here.
                  </p>
                ) : edit === "new" ? (
                  <QuestionForm busy={busy} onSave={saveQuestion} cancel={() => select(null)} />
                ) : (
                  !questions.length && <p>This quiz has no questions yet.</p>
                )}
              </section>
              {questions.map((q, i) => (
                <section key={q.id} className="paper">
                  {edit === q.id ? (
                    <QuestionForm
                      initial={q}
                      busy={busy}
                      onSave={saveQuestion}
                      cancel={() => select(null)}
                    />
                  ) : (
                    <Question q={q} index={i}>
                      <button disabled={!!edit || busy} onClick={() => select(q.id)}>
                        Edit question
                      </button>
                      <button
                        className="low"
                        disabled={!!edit || busy}
                        onClick={() => {
                          if (window.confirm("Delete this question?"))
                            run(async () => {
                              await deleteQuestion(quizId, q.id);
                              set(questions.filter((x) => x.id !== q.id));
                            });
                        }}
                      >
                        Delete
                      </button>
                    </Question>
                  )}
                </section>
              ))}
            </div>
          </div>
        </>
      )}
    </Desk>
  );
}
