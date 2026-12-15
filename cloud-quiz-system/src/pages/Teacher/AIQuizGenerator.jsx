import { useState, useEffect, useContext } from "react";
import { useLocation } from "react-router-dom";
import {
  generateQuizFromSyllabus,
  getDraftQuestions,
  publishDraftQuestion,
  publishAllDraftQuestions,
  rejectDraftQuestion,
} from "../../services/aiService";
import { createQuiz, updateQuiz, getQuizById } from "../../services/quizService";
import { AuthContext } from "../../context/AuthContext";
import { ToastContext } from "../../context/ToastContext";
import Desk, { Field, Switches } from "./Desk";
import { Question, QuestionForm } from "./EditQuiz";
import SyllabusUploader from "../../components/SyllabusUploader";
import { Link } from "react-router-dom";
import { FiArrowRight, FiCheck } from "react-icons/fi";
export default function AIQuizGenerator() {
  const location = useLocation();
  const reviewId = new URLSearchParams(location.search).get("review");
  return <Generator key={reviewId || "new"} reviewId={reviewId} />;
}
function Generator({ reviewId }) {
  const [importing, setImporting] = useState(false);
  const { currentUser } = useContext(AuthContext);
  const { success, error, info, warning } = useContext(ToastContext);

  const location = useLocation();

  // Pre-fill from SubjectManager navigation state
  const fromSubject = location.state;

  const [quizTitle, setQuizTitle] = useState("");
  const [quizTopic, setQuizTopic] = useState(fromSubject?.subjectName || "");
  const [quizDuration, setQuizDuration] = useState(30);
  const [syllabusText, setSyllabusText] = useState(fromSubject?.fullSyllabus || "");
  const [questionCount, setQuestionCount] = useState(8);
  const [difficulty, setDifficulty] = useState("mixed");

  // Generation mode
  const [generateFrom, setGenerateFrom] = useState(fromSubject?.generateFrom || "syllabus");
  const [selectedUnit, setSelectedUnit] = useState(fromSubject?.selectedUnit || null);
  const [customTopic, setCustomTopic] = useState("");
  const availableUnits = fromSubject?.units || [];

  const [step, setStep] = useState(0); // 0=setup 1=generating 2=review 3=done
  const [questions, setQuestions] = useState([]);

  const [editingIdx, setEditingIdx] = useState(null);

  const [createdQuizId, setCreatedQuizId] = useState(null);
  const [publishingSet, setPublishingSet] = useState(new Set());
  const [publishAllLoading, setPublishAllLoading] = useState(false);

  const [loadIssue, setIssue] = useState("");
  useEffect(() => {
    if (!reviewId) return;
    let active = true;
    async function restore() {
      const quiz = await getQuizById(reviewId);
      if (!quiz || quiz.createdBy !== currentUser.uid || !quiz.aiGenerated)
        throw Error("Quiz unavailable.");
      const { drafts } = await getDraftQuestions(reviewId);
      if (!active) return;
      setQuizTitle(quiz.title);
      setCreatedQuizId(reviewId);
      setQuestions(drafts);
      setStep(2);
    }
    restore().catch((e) => {
      if (active) setIssue(e.message || "Unable to load drafts.");
    });
    return () => {
      active = false;
    };
  }, [reviewId, currentUser.uid]);

  const handleGenerate = async (e) => {
    e.preventDefault();

    // Determine what content will actually be used
    const effectiveContent =
      generateFrom === "unit"
        ? selectedUnit?.content
        : generateFrom === "topic"
          ? customTopic.trim()
          : syllabusText; // 'syllabus' mode

    if (!effectiveContent?.trim()) {
      if (generateFrom === "unit") {
        warning("Please select a unit.", 3000);
        return;
      }
      if (generateFrom === "topic") {
        warning("Please enter a custom topic.", 3000);
        return;
      }
      warning("Please enter some syllabus content.", 3000);
      return;
    }

    setStep(1);
    try {
      const quizId =
        createdQuizId ||
        (await createQuiz({
          title: quizTitle,
          topic: quizTopic,
          duration: Number(quizDuration),
          createdBy: currentUser.uid,
          aiGenerated: true,
          subjectId: fromSubject?.subjectId || null,
        }));
      setCreatedQuizId(quizId);
      if (createdQuizId)
        await updateQuiz(quizId, {
          title: quizTitle,
          topic: quizTopic,
          duration: Number(quizDuration),
        });

      // Determine content to send
      const contentToSend = effectiveContent;
      const focusTopic =
        generateFrom === "unit"
          ? selectedUnit?.name
          : generateFrom === "topic"
            ? customTopic
            : quizTopic;

      const result = await generateQuizFromSyllabus({
        syllabusText: contentToSend,
        count: questionCount,
        difficulty,
        topic: focusTopic,
        quizId,
        generateFrom,
        unitName: selectedUnit?.name,
        customTopic,
      });

      if (!result.questions?.length) throw Error("No questions generated. Try more detailed material.");
      setQuestions(result.questions.map((q) => ({ ...q, approved: false, rejected: false })));
      setStep(2);
      info(`${result.questions.length} questions ready for review.`, 3000);
    } catch (err) {
      error(err.message, 5000);
      setStep(0);
    }
  };

  const handlePublish = async (i) => {
    const q = questions[i];
    if (!q.id) {
      error("Question ID missing.", 3000);
      return;
    }
    setPublishingSet((prev) => new Set(prev).add(i));
    try {
      await publishDraftQuestion(createdQuizId, q.id, {
        questionText: q.questionText,
        options: q.options,
        correctIndex: q.correctIndex,
        explanation: q.explanation,
        difficulty: q.difficulty,
        topic: q.topic,
      });
      const updated = [...questions];
      updated[i] = { ...q, approved: true };
      setQuestions(updated);
      success("Question added.", 1500);
    } catch (err) {
      error(err.message, 4000);
    } finally {
      setPublishingSet((prev) => {
        const s = new Set(prev);
        s.delete(i);
        return s;
      });
    }
  };

  /* ── Reject one ── */
  const handleReject = async (i) => {
    const q = questions[i];
    setPublishingSet(new Set([i]));
    try {
      if (q.id) await rejectDraftQuestion(createdQuizId, q.id);
      const updated = [...questions];
      updated[i] = { ...q, rejected: true };
      setQuestions(updated);
    } catch (err) {
      error(err.message, 3000);
    } finally {
      setPublishingSet(new Set());
    }
  };

  /* ── Publish all — single batch request ── */
  const handlePublishAll = async () => {
    const pending = questions
      .map((q, i) => ({ q, i }))
      .filter(({ q }) => !q.approved && !q.rejected && q.id);
    if (!pending.length) {
      info("Nothing pending.", 2000);
      return;
    }
    setPublishAllLoading(true);
    try {
      const payload = pending.map(({ q }) => ({
        draftId: q.id,
        edits: {
          questionText: q.questionText,
          options: q.options,
          correctIndex: q.correctIndex,
          explanation: q.explanation,
          difficulty: q.difficulty,
          topic: q.topic,
        },
      }));

      const result = await publishAllDraftQuestions(createdQuizId, payload);
      if (result?.ids && result.published !== pending.length) {
        const saved = new Set(result.ids.map((x) => x.draftId));
        setQuestions(questions.map((q) => (saved.has(q.id) ? { ...q, approved: true } : q)));
        warning("Some drafts were unavailable. Reopen the quiz to check the remaining drafts.");
        return;
      }

      // Mark all as approved in local state
      const updated = [...questions];
      pending.forEach(({ i }) => {
        updated[i] = { ...updated[i], approved: true };
      });
      setQuestions(updated);
      success(`All ${pending.length} questions added!`, 3000);
      setStep(3);
    } catch (err) {
      error(err.message, 5000);
    } finally {
      setPublishAllLoading(false);
    }
  };

  const publishedCount = questions.filter((q) => q.approved).length;
  const rejectedCount = questions.filter((q) => q.rejected).length;
  const pendingCount = questions.filter((q) => !q.approved && !q.rejected).length;

  const busy = publishAllLoading || publishingSet.size > 0 || editingIdx !== null;
  if (reviewId && step === 0)
    return (
      <Desk active="ai" title="Review AI drafts">
        <p role="status">{loadIssue || "Loading pending questions…"}</p>
        <Link to="/teacher?tab=quizzes">My quizzes</Link>
      </Desk>
    );
  const modes = [
    ["syllabus", "Syllabus"],
    ...(availableUnits.length ? [["unit", "Unit"]] : []),
    ["topic", "Custom topic"],
  ];
  return (
    <Desk active="ai" title="AI quiz generator">
      <div className="steps">
        {["Set up quiz", "Review questions", "Added to quiz"].map((label, i) => (
          <div key={label} aria-current={i === (step < 2 ? 0 : step - 1) ? "step" : undefined}>
            <b>{i + 1}</b>
            {label}
          </div>
        ))}
      </div>
      {step === 0 ? (
        <form className="columns" onSubmit={handleGenerate}>
          <section className="paper stack">
            <h2>Source material</h2>
            <Switches items={modes} value={generateFrom} onChange={setGenerateFrom} />
            {generateFrom === "topic" ? (
              <Field
                label="What should the questions cover?"
                as="textarea"
                rows={5}
                placeholder="For example, compare TCP and UDP with real-world use cases"
                required
                value={customTopic}
                change={setCustomTopic}
              />
            ) : generateFrom === "unit" ? (
              <>
                <Field
                  as="select"
                  label="Course unit"
                  value={selectedUnit?.id || ""}
                  change={(v) => setSelectedUnit(availableUnits.find((u) => u.id === v))}
                  required
                >
                  <option value="">Select a unit</option>
                  {availableUnits.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
                </Field>
                <p className="reading">{selectedUnit?.content}</p>
              </>
            ) : (
              <SyllabusUploader
                onBusyChange={setImporting}
                subjectName={quizTopic}
                label="Syllabus or notes"
                required
                value={syllabusText}
                onChange={setSyllabusText}
              />
            )}
            <div>
              <Link to="/teacher?tab=subjects">
                Browse saved subjects <FiArrowRight />
              </Link>
            </div>
          </section>
          <section className="paper stack">
            <h2>Quiz settings</h2>
            <Field
              label="Quiz title"
              value={quizTitle}
              change={setQuizTitle}
              placeholder="Unit 1 assessment"
              required
            />
            <Field
              label="Topic"
              value={quizTopic}
              change={setQuizTopic}
              placeholder="Computer networks"
              required
            />
            <div className="pair">
              <Field
                label="Minutes"
                type="number"
                min="5"
                max="180"
                value={quizDuration}
                change={setQuizDuration}
                required
              />
              <Field
                label="Questions"
                type="number"
                min="3"
                max="30"
                value={questionCount}
                change={(v) => setQuestionCount(v ? Number(v) : "")}
                required
              />
            </div>
            <div>
              <h3>Difficulty</h3>
              <Switches
                items={[
                  ["mixed", "Mixed"],
                  ["easy", "Easy"],
                  ["medium", "Medium"],
                  ["hard", "Hard"],
                ]}
                value={difficulty}
                onChange={setDifficulty}
              />
            </div>
            <button className="solid" disabled={importing}>
              Generate questions <FiArrowRight />
            </button>
            <p>
              This creates a draft. Choose questions, then open quiz settings to set a deadline and
              publish.
            </p>
          </section>
        </form>
      ) : step === 1 ? (
        <section className="paper empty" role="status">
          <h2>Preparing questions…</h2>
          <p>Keep this page open until your draft is ready.</p>
        </section>
      ) : step === 3 ? (
        <section className="paper empty">
          <small>Questions added</small>
          <h2>{quizTitle}</h2>
          <p>
            {publishedCount} questions added · {rejectedCount} rejected
          </p>
          <Link className="solid" to={"/teacher/edit/" + createdQuizId}>
            Review quiz settings
          </Link>
          <Link to="/teacher?tab=quizzes">My quizzes</Link>
        </section>
      ) : (
        <>
          <div className="spread">
            <div>
              <h2>{quizTitle}</h2>
              <p>
                {pendingCount} pending · {publishedCount} added · {rejectedCount} rejected
              </p>
            </div>
            {pendingCount ? (
              <button className="solid" disabled={busy} onClick={handlePublishAll}>
                Add all to quiz ({pendingCount})
              </button>
            ) : (
              <Link className="solid" to={"/teacher/edit/" + createdQuizId}>
                Review quiz settings
              </Link>
            )}
          </div>
          {!questions.length && (
            <p className="paper empty">There are no pending questions for this quiz.</p>
          )}
          {pendingCount > 0 && (
            <p>
              Edits stay on this page until you add a question. You can reopen the original drafts from
              the quiz editor.
            </p>
          )}
          {questions.map((q, i) => (
            <section key={q.id || i} className="paper">
              {editingIdx === i ? (
                <QuestionForm
                  initial={q}
                  onSave={(item) => {
                    setQuestions(questions.map((v, j) => (i === j ? item : v)));
                    setEditingIdx(null);
                  }}
                  cancel={() => setEditingIdx(null)}
                />
              ) : q.rejected ? (
                <p>Question {i + 1} · Rejected</p>
              ) : (
                <Question q={q} index={i}>
                  {q.approved ? (
                    <strong>
                      <FiCheck /> Added
                    </strong>
                  ) : (
                    <>
                      <button className="solid" disabled={busy} onClick={() => handlePublish(i)}>
                        Add to quiz
                      </button>
                      <button disabled={busy} onClick={() => setEditingIdx(i)}>
                        Edit
                      </button>
                      <button className="low" disabled={busy} onClick={() => handleReject(i)}>
                        Reject
                      </button>
                    </>
                  )}
                </Question>
              )}
            </section>
          ))}
        </>
      )}
    </Desk>
  );
}
