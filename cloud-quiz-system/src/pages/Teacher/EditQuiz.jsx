import QuizTools from "./QuizTools";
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
import { getTeacherSubjects } from "../../services/subjectService";
import ExamAudience from "./ExamAudience";
import { apiFetch } from "../../services/api";
import Desk, { Field } from "./Desk";
import { at } from "../Student/workspaceTools";
import QuestionPractice from "../../components/QuestionPractice";
import { questionWarnings, usableQuestion } from "../../utils/questionTools";

export function QuestionForm({ initial, onSave, cancel, busy }) {
  const [q, set] = useState(
    initial
      ? {
          ...initial,
          correctIndex:
            initial.correctIndex == null ? null : Number(initial.correctIndex),
        }
      : { questionText: "", options: ["", "", "", ""], correctIndex: null },
  );
  function submit(e) {
    e.preventDefault();
    if (!busy)
      onSave({
        ...q,
        questionText: q.questionText.trim(),
        options: q.options.map((a) => a.trim()),
      });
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
              set({
                ...q,
                options: q.options.map((a, j) =>
                  j === i ? e.target.value : a,
                ),
              })
            }
          />
        </div>
      ))}
      <Field
        label="Answer explanation (optional)"
        as="textarea"
        placeholder="Explain the reasoning for students to read during answer review."
        value={q.explanation || ""}
        change={(v) => set({ ...q, explanation: v })}
      />
      <div className="row">
        <button
          disabled={
            busy || !q.questionText.trim() || q.options.some((a) => !a.trim())
          }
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
          <div
            key={i}
            className={i === Number(q.correctIndex) ? "option right" : "option"}
          >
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
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}
const audienceRequest = (payload) =>
  apiFetch("/api/exams/audience", { method: "POST", body: JSON.stringify(payload) });

export default function EditQuiz() {
  const { quizId } = useParams();
  const navigate = useNavigate();
  const { currentUser, profile } = useContext(AuthContext);
  const { error, success } = useContext(ToastContext);
  const [ready, show] = useState(!quizId);
  const [title, setTitle] = useState("");
  const [topic, setTopic] = useState("");
  const [duration, setDuration] = useState(30);
  const [singleAttempt, setSingleAttempt] = useState(false);
  const [audience, setAudience] = useState(null);
  const [savedExam, setSavedExam] = useState(false);
  const [reload, refresh] = useState(0);
  const inClass = !!profile?.className;
  useEffect(() => {
    if (!inClass || !singleAttempt) return;
    let active = true;
    setAudience(null);
    audienceRequest({ action: "read", quizId }).then(({ students, mode, selected }) => {
      if (!active) return;
      const valid = new Set(students.filter((p) => p.eligible).map((p) => p.id));
      setAudience({ students, mode, selected: selected.filter((id) => valid.has(id)) });
    }).catch((e) => {
      if (active) setAudience({ error: e.message });
    });
    return () => { active = false; };
  }, [inClass, singleAttempt, quizId, reload]);
  const [shuffleQuestions, mix] = useState(false);
  const [shuffleOptions, mixOptions] = useState(false);
  const [drawCount, draw] = useState("");
  const [draft, setDraft] = useState(true);
  const [subjects, list] = useState([]);
  const [subjectId, choose] = useState("");
  useEffect(() => {
    getTeacherSubjects(currentUser.uid)
      .then(list)
      .catch(() => list(null));
  }, [currentUser.uid]);
  const [generated, setGenerated] = useState(false);
  const [deadline, setDeadline] = useState("");
  const [questions, set] = useState([]);
  const [preview, setPreview] = useState(false);
  const warnings = questionWarnings(questions);
  const readyToPreview =
    questions.length > 0 && questions.every(usableQuestion);
  const [edit, select] = useState(null);
  const [busy, block] = useState(false);
  useEffect(() => {
    if (!quizId) return;
    let live = true;
    show(false);
    async function load() {
      const q = await getQuizById(quizId);
      if (!q || q.createdBy !== currentUser.uid)
        throw Error("Quiz unavailable.");
      const items = await getQuizQuestions(quizId);
      if (!live) return;
      mix(!!q.shuffleQuestions);
      mixOptions(!!q.shuffleOptions);
      draw(q.drawCount || "");
      setGenerated(!!q.aiGenerated);
      setSingleAttempt(!!q.singleAttempt);
      setSavedExam(!!q.singleAttempt);
      setDraft(q.status === "draft");
      choose(q.subjectId || "");
      setTitle(q.title);
      setTopic(q.topic);
      setDuration(q.duration);
      setDeadline(localTime(q.deadline));
      set(items);
      select(null);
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
  }, [quizId, currentUser.uid, error, navigate]);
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
    const publish = e.nativeEvent.submitter?.value === "publish";
    e.preventDefault();
    run(async () => {
      if (singleAttempt && !deadline)
        throw Error("Choose a deadline for the exam.");
      const info = {
        shuffleQuestions, shuffleOptions, drawCount: Number(drawCount),
        singleAttempt,
        title: title.trim(),
        subjectId: subjectId || null,
        topic: topic.trim(),
        duration: Number(duration),
        deadline: deadline ? new Date(deadline).getTime() : null,
      };
      if (publish) {
        if (!readyToPreview || edit)
          throw Error("Complete and save your questions before publishing.");
        if (info.deadline && info.deadline <= Date.now())
          throw Error("Choose a future deadline.");
      }
      let id = quizId;
      if (inClass && (singleAttempt || savedExam)) {
        if (singleAttempt && !audience?.students)
          throw Error("Wait for the student list or retry.");
        if (singleAttempt && (publish || !draft) && !audience.confirmed)
          throw Error("Check who can take this exam and tick the confirmation box.");
        const saved = await audienceRequest({
          action: "save", quizId, details: info, publish,
          mode: audience?.mode, selected: audience?.selected, confirmed: audience?.confirmed,
        });
        id = saved.id;
        setSavedExam(singleAttempt);
      } else if (quizId) {
        await updateQuiz(quizId, {
          ...info,
          ...(publish ? { status: "published", publishedAt: Date.now() } : {}),
        });
      } else {
        id = await createQuiz({ ...info, createdBy: currentUser.uid });
      }
      if (!quizId) navigate("/teacher/edit/" + id);
      else if (publish) {
        setDraft(false);
        success(singleAttempt ? "Exam published." : "Practice quiz published.");
      } else success("Quiz details saved.");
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
    <Desk
      active={quizId ? "quizzes" : "create"}
      title={quizId ? "Edit quiz" : "Create quiz"}
    >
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
                  <Link to={"/teacher/ai-generator?review=" + quizId}>
                    Review AI drafts
                  </Link>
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
              {profile?.className && (
                <p>
                  Class · <strong>{profile.className}</strong>
                </p>
              )}
              {quizId && (
                <p>
                  {draft
                    ? "Draft · Hidden from students until you publish."
                    : "Published · Changes apply to new attempts."}
                </p>
              )}
              <Field
                as="select"
                label="Subject (optional)"
                value={subjectId}
                change={choose}
                disabled={!subjects}
              >
                <option value="">No subject</option>
                {subjectId && !subjects?.some((s) => s.id === subjectId) && (
                  <option value={subjectId}>Current subject</option>
                )}
                {subjects?.map((s) => (
                  <option value={s.id} key={s.id}>
                    {s.name}
                  </option>
                ))}
              </Field>
              {!subjects && (
                <p>Subjects unavailable. You can still save the quiz.</p>
              )}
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
                label={singleAttempt ? "Exam deadline" : "Deadline (optional)"}
                required={singleAttempt}
                change={setDeadline}
                value={deadline}
                type="datetime-local"
                min={quizId ? undefined : localTime(Date.now())}
              />
              <label>
                Assessment type
                <select
                  value={singleAttempt ? "exam" : "practice"}
                  onChange={(e) => setSingleAttempt(e.target.value === "exam")}
                >
                  <option value="practice">Practice · Retakes allowed</option>
                  <option value="exam">Exam · One attempt</option>
                </select>
              </label>
              <p>
                {singleAttempt
                  ? "Camera and fullscreen are required. Scores appear on submission. Answer review opens at the deadline set when the student starts."
                  : "Camera and fullscreen are optional. Students can review answers after submitting and try again."}
              </p>
              <fieldset className="qt-controls" disabled={busy}>
                <legend>Question delivery</legend>
                <label><input type="checkbox" checked={shuffleQuestions}
                  onChange={e => mix(e.target.checked)} /> Shuffle question order</label>
                <label><input type="checkbox" checked={shuffleOptions}
                  onChange={e => mixOptions(e.target.checked)} /> Shuffle answer options</label>
                {questions.length > 0 && <label>Random questions per attempt
                  <input type="number" min="1" max={questions.length} step="1" placeholder={"All " + questions.length}
                    value={drawCount} onChange={e => draw(e.target.value)} />
                </label>}
                <p>{drawCount ? "A random subset is drawn in random order." : "Leave the count blank to use all questions."} Changes apply to new attempts only.</p>
              </fieldset>
              {inClass && singleAttempt && (
                <ExamAudience value={audience} change={setAudience}
                  busy={busy} retry={() => refresh((n) => n + 1)} showConfirmation={!!quizId} />
              )}
              <button disabled={busy} className="solid">
                {quizId ? "Save details" : "Create and add questions"}
              </button>
              {quizId &&
                (draft ? (
                  <button
                    className="solid"
                    value="publish"
                    disabled={busy || !!edit || !readyToPreview}
                  >
                    {singleAttempt ? "Publish exam" : "Publish quiz"}
                  </button>
                ) : (
                  <button
                    className="outline"
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      run(async () => {
                        await updateQuiz(quizId, { status: "draft" });
                        setDraft(true);
                        success("Hidden from new attempts.");
                      })
                    }
                  >
                    Return to draft
                  </button>
                ))}
              {quizId && (
                <button
                  type="button"
                  className="low"
                  disabled={busy}
                  onClick={() => {
                    if (
                      window.confirm("Delete this quiz and all its questions?")
                    )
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
              {quizId && <QuizTools key={quizId} quizId={quizId} uid={currentUser.uid}
                draft={draft} busy={busy} run={run} questions={questions}
                added={items => { set(prev => [...prev, ...items]); success(items.length + " questions added."); }} />}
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
                {quizId && questions.length > 0 && (
                  <>
                    <button
                      type="button"
                      className="outline"
                      disabled={busy || !!edit || !readyToPreview}
                      onClick={() => setPreview(true)}
                    >
                      Preview quiz
                    </button>
                    {edit && (
                      <p>Save or cancel your question to preview the quiz.</p>
                    )}
                    {warnings.length > 0 && (
                      <div className="questionWarnings" role="status">
                        <strong>Check before publishing</strong>
                        {warnings.map((text) => (
                          <p key={text}>{text}</p>
                        ))}
                      </div>
                    )}
                    {preview && (
                      <QuestionPractice
                        preview
                        questions={questions}
                        title={title || "Quiz preview"}
                        close={() => setPreview(false)}
                      />
                    )}
                  </>
                )}
                {!quizId ? (
                  <p>
                    Save your quiz details first. You can then add
                    multiple-choice questions and mark the correct answers here.
                  </p>
                ) : edit === "new" ? (
                  <QuestionForm
                    busy={busy}
                    onSave={saveQuestion}
                    cancel={() => select(null)}
                  />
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
                      <button
                        disabled={!!edit || busy}
                        onClick={() => select(q.id)}
                      >
                        Edit question
                      </button>
                      <button
                        className="low"
                        disabled={!!edit || busy}
                        onClick={() => {
                          if (window.confirm("Delete this question?"))
                            run(async () => {
                              if (questions.length === 1 && !draft) {
                                await updateQuiz(quizId, { status: "draft" });
                                setDraft(true);
                              }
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
