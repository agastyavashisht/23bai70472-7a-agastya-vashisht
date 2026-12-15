import { useCallback, useEffectEvent, useEffect, useState, useContext, useRef } from "react";
import { Link, useParams, useNavigate } from "react-router-dom";
import { examRequest } from "../../services/api";
import { AuthContext } from "../../context/AuthContext";
import { ToastContext } from "../../context/ToastContext";

import {
  loadFaceDetectionModel,
  detectFaces,
  analyzeSuspiciousActivity,
} from "../../utils/aiMonitoring";
import { FiClock, FiBookmark } from "react-icons/fi";
import { date, useStudentTheme } from "./workspaceTools";

export default function QuizAttempt() {
  const { quizId } = useParams();
  return <Attempt key={quizId} quizId={quizId} />;
}
function Attempt({ quizId }) {
  const navigate = useNavigate();
  const { currentUser } = useContext(AuthContext);
  const { error, warning } = useContext(ToastContext);

  const videoRef = useRef(null);

  const [quizInfo, setQuizInfo] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [loading, setLoading] = useState(true);

  const [answers, setAnswers] = useState({});
  const [confidence, setConfidence] = useState({});
  const [timeLeft, setTimeLeft] = useState(0);

  const [activityCount, setActivityCount] = useState(0);
  const previousAnalysis = useRef({});
  const [cameraError, setCameraError] = useState(false);

  // Report and comment states
  const [reportedQuestions, setReportedQuestions] = useState({});
  const [questionComments, setQuestionComments] = useState({});

  // AI Monitoring states
  const [aiMonitoringActive, setAiMonitoringActive] = useState(false);
  const [aiDetections, setAiDetections] = useState([]);
  const [monitoringState, setMonitoringState] = useState({});
  const monitoringIntervalRef = useRef(null);
  const [videoReady, setVideoReady] = useState(false);
  const lastAlertTimeRef = useRef(0);
  const alertCooldown = 10000; // 10 seconds cooldown between alerts
  const [recentDetection, setRecentDetection] = useState(null); // Show recent detection without blocking
  const hasAutoSubmittedRef = useRef(false); // Prevent multiple auto-submits

  const [index, setIndex] = useState(0);
  const [marked, setMarked] = useState({});
  const [review, setReview] = useState(false);
  const [dark] = useStudentTheme();
  const submittingRef = useRef(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitFailed, setSubmitFailed] = useState(false);

  const [issue, setIssue] = useState("");
  const [sync, setSync] = useState("Saved");
  const sessionKey = "cq:exam:" + currentUser.uid + ":" + quizId;
  const revision = useRef(0);
  const active = useRef(true);
  const end = useRef(0);
  const saveTimer = useRef();
  const lastSent = useRef("");
  const result = useCallback(
    (id) => {
      if (!active.current) return;
      active.current = false;
      clearTimeout(saveTimer.current);
      sessionStorage.removeItem(sessionKey);
      navigate("/result?attempt=" + encodeURIComponent(id), { replace: true });
    },
    [navigate, sessionKey],
  );
  useEffect(() => {
    let live = true;
    active.current = true;
    async function load() {
      try {
        const data = await examRequest(quizId, "start", { id: sessionStorage.getItem(sessionKey) });
        if (!live) return;
        if (data.resultId) {
          result(data.resultId);
          return;
        }
        sessionStorage.setItem(sessionKey, data.id);
        revision.current = data.revision;
        const p = data.progress;
        setAnswers(p.answers || {});
        setIndex(p.index || 0);
        setConfidence(p.confidence || {});
        setReportedQuestions(p.reportedQuestions || {});
        setQuestionComments(p.questionComments || {});
        setMarked(p.marked || {});
        setActivityCount(p.activityCount || 0);
        setAiDetections(p.aiDetections || []);
        end.current = Date.now() + data.endsAt - data.serverTime;
        setTimeLeft(Math.max(0, Math.ceil((end.current - Date.now()) / 1000)));
        setQuestions(data.questions);
        setQuizInfo(data);
      } catch (e) {
        if (live) {
          setIssue(e.message);
          if (e.status === 409) sessionStorage.removeItem(sessionKey);
        }
      } finally {
        if (live) setLoading(false);
      }
    }
    load();
    return () => {
      live = false;
      active.current = false;
      clearTimeout(saveTimer.current);
    };
  }, [quizId, currentUser.uid, sessionKey, result]);

  const payload = useCallback(() => {
    return {
      id: quizInfo.id,
      revision: ++revision.current,
      answers,
      marked,
      index,
      confidence,
      questionComments,
      reportedQuestions,
      activityCount,
      aiDetections,
      aiMonitoringEnabled: aiMonitoringActive,
    };
  }, [
    quizInfo,
    answers,
    marked,
    index,
    confidence,
    questionComments,
    reportedQuestions,
    activityCount,
    aiDetections,
    aiMonitoringActive,
  ]);
  useEffect(() => {
    if (!quizInfo || submittingRef.current || submitFailed) return;
    const draft = payload();
    const encoded = JSON.stringify({ ...draft, revision: 0 });
    if (encoded === lastSent.current) {
      setSync("Saved");
      return;
    }
    if (!lastSent.current) {
      lastSent.current = encoded;
      return;
    }
    setSync("Saving…");
    async function save() {
      if (!active.current || submittingRef.current) return;
      try {
        lastSent.current = "pending";
        const response = await examRequest(quizId, "save", draft);
        if (response.resultId) {
          result(response.resultId);
          return;
        }
        if (draft.revision !== revision.current) return;
        if (response.revision !== draft.revision) {
          setSync("Newer answers in another tab. Reload to resume.");
          return;
        }
        lastSent.current = encoded;
        setSync("Saved");
      } catch (e) {
        if (active.current && !submittingRef.current && draft.revision === revision.current) {
          if (e.status >= 400 && e.status < 500 && e.status !== 429) {
            setSync(e.message);
            return;
          }
          setSync("Not saved yet. Reconnecting…");
          saveTimer.current = setTimeout(save, 2500);
        }
      }
    }
    saveTimer.current = setTimeout(save, 220);
    return () => clearTimeout(saveTimer.current);
  }, [
    quizInfo,
    index,
    answers,
    marked,
    confidence,
    questionComments,
    reportedQuestions,
    activityCount,
    aiDetections,
    aiMonitoringActive,
    submitFailed,
    payload,
    quizId,
    result,
  ]);

  useEffect(() => {
    if (!quizInfo) return;
    const tick = () => setTimeLeft(Math.max(0, Math.ceil((end.current - Date.now()) / 1000)));
    const timer = setInterval(tick, 500);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [quizInfo]);
  useEffect(() => {
    if (quizInfo && (timeLeft <= 0 || activityCount >= 10) && !hasAutoSubmittedRef.current) {
      hasAutoSubmittedRef.current = true;
      autoSubmit();
    }
  }, [timeLeft, quizInfo, activityCount]);
  const autoSubmit = useEffectEvent(() => handleSubmit());
  async function handleSubmit() {
    if (!active.current || submittingRef.current || !quizInfo) return;
    submittingRef.current = true;
    clearTimeout(saveTimer.current);
    setSubmitting(true);
    setSubmitFailed(false);
    setReview(false);
    try {
      const response = await examRequest(quizId, "submit", payload());
      result(response.resultId);
    } catch (e) {
      if (!active.current) return;
      submittingRef.current = false;
      setSubmitting(false);
      setSubmitFailed(e.status !== 413);
      error(e.message);
    }
  }
  /* ================= CAMERA ================= */
  useEffect(() => {
    // Don't start camera until quiz is loaded
    if (!quizInfo || loading || import.meta.env.MODE === "demo") {
      return;
    }

    let stream;
    let mounted = true;

    const startCamera = async () => {
      // Wait a bit for the component to fully render
      await new Promise((resolve) => setTimeout(resolve, 100));

      if (!mounted) return;

      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            width: { ideal: 640 },
            height: { ideal: 480 },
            facingMode: "user",
          },
          audio: false,
        });

        if (!mounted) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        // Check if video ref is available
        if (!videoRef.current) {
          console.error("Video ref is null - waiting for render");
          // Wait a bit more and try again
          await new Promise((resolve) => setTimeout(resolve, 200));
        }

        if (videoRef.current && mounted) {
          videoRef.current.srcObject = stream;

          // Set attributes
          videoRef.current.muted = true;
          videoRef.current.playsInline = true;

          // Wait for video to be ready
          videoRef.current.onloadedmetadata = async () => {
            if (!mounted) return;

            try {
              await videoRef.current.play();

              setVideoReady(true);

              // Load AI model and start monitoring
              await initializeAIMonitoring();
            } catch (playError) {
              console.error("Error playing video:", playError);
            }
          };

          // Also try to play immediately
          try {
            await videoRef.current.play();

            setVideoReady(true);
          } catch {
            /* The metadata callback retries playback. */
          }
        } else {
          console.error("Video ref is still null after waiting");
          setCameraError(true);
        }
      } catch (err) {
        console.error("Camera error:", err);
        console.error("Error name:", err.name);
        console.error("Error message:", err.message);
        setCameraError(true);

        // Show user-friendly error message
        if (err.name === "NotAllowedError") {
          error("Camera access denied. Please allow camera access to take the quiz.", 5000);
        } else if (err.name === "NotFoundError") {
          error("No camera found. Please connect a camera to take the quiz.", 5000);
        } else {
          error("Camera error: " + err.message, 5000);
        }
      }
    };

    startCamera();

    return () => {
      mounted = false;

      if (stream) {
        stream.getTracks().forEach((track) => {
          track.stop();
        });
      }
      // Stop AI monitoring
      if (monitoringIntervalRef.current) {
        clearInterval(monitoringIntervalRef.current);
      }
    };
  }, [quizInfo, loading, error]); // Add dependencies

  /* ================= AI MONITORING ================= */
  const initializeAIMonitoring = useEffectEvent(async () => {
    try {
      await loadFaceDetectionModel();
      if (!active.current) return;
      setAiMonitoringActive(true);

      // Start periodic face detection every 5 seconds
      monitoringIntervalRef.current = setInterval(async () => {
        if (videoRef.current && videoRef.current.readyState === 4) {
          await performFaceDetection();
        }
      }, 5000);
    } catch (error) {
      console.error("Error initializing AI monitoring:", error);
      setAiMonitoringActive(false);
    }
  });

  const performFaceDetection = async () => {
    try {
      const faces = await detectFaces(videoRef.current);
      if (!active.current || submittingRef.current) return;
      const analysis = analyzeSuspiciousActivity(faces, previousAnalysis.current);
      previousAnalysis.current = analysis;

      if (analysis.suspicious) {
        const detection = {
          timestamp: Date.now(),
          faceCount: analysis.faceCount,
          reasons: analysis.reasons,
        };

        setAiDetections((prev) => [...prev, detection]);
        setActivityCount((prev) => prev + 1);
        setRecentDetection(detection);

        setTimeout(() => setRecentDetection(null), 5000);

        const now = Date.now();
        const timeSinceLastAlert = now - lastAlertTimeRef.current;

        if (timeSinceLastAlert > alertCooldown) {
          if (analysis.faceCount > 1) {
            warning("⚠️ Multiple people detected! This has been recorded.", 5000);
            lastAlertTimeRef.current = now;
          }
        }
      }

      setMonitoringState(analysis);
    } catch (error) {
      console.error("Error during face detection:", error);
    }
  };

  /* ================= TAB + COPY DETECTION ================= */
  useEffect(() => {
    if (!quizInfo || import.meta.env.MODE === "demo") return;
    let lastLeave = 0;
    function handleBlur() {
      const now = Date.now();
      if (now - lastLeave > 1200 && !submittingRef.current) {
        setActivityCount((n) => n + 1);
        lastLeave = now;
      }
    }
    function handleVisibility() {
      if (document.hidden) handleBlur();
    }
    const handleCopy = () => setActivityCount((prev) => prev + 1);
    const handleRightClick = (e) => {
      e.preventDefault();
      setActivityCount((prev) => prev + 1);
    };

    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("blur", handleBlur);
    document.addEventListener("copy", handleCopy);
    document.addEventListener("contextmenu", handleRightClick);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("blur", handleBlur);
      document.removeEventListener("copy", handleCopy);
      document.removeEventListener("contextmenu", handleRightClick);
    };
  }, [quizInfo]);

  if (loading)
    return (
      <div className="student empty" role="status">
        Preparing exam…
      </div>
    );
  if (!quizInfo || !questions.length)
    return (
      <div className="student empty">
        <h2>Unable to open this exam</h2>
        <p>{issue}</p>
        <button className="solid" onClick={() => window.location.reload()}>
          Retry
        </button>
        <Link to="/student?tab=tests">Back to exams</Link>
      </div>
    );
  const q = questions[index];
  const remaining = questions.filter((item) => answers[item.id] === undefined).length;
  const locked = submitFailed || submitting || timeLeft <= 0 || activityCount >= 10;
  function go(next) {
    setIndex(next);
    setReview(false);
    window.scrollTo(0, 0);
  }
  return (
    <div className={dark ? "student night exam" : "student exam"}>
      <header className="examtop">
        <div>
          <strong>{quizInfo.title}</strong>
          {quizInfo.title !== quizInfo.topic && <p>{quizInfo.topic}</p>}
        </div>
        <span className="row">
          <FiClock /> {Math.floor(timeLeft / 60)}:{String(timeLeft % 60).padStart(2, "0")} left
        </span>
        <button className="solid" disabled={locked} onClick={() => setReview(true)}>
          Review & submit
        </button>
      </header>
      <main className="examarea">
        <div>
          {activityCount > 0 && (
            <p className="warn" role="alert">
              Activity alerts: {activityCount}. {activityCount >= 5 && "Attempt flagged. "}The exam
              submits automatically at 10 alerts.
            </p>
          )}
          {recentDetection && <p className="warn">{recentDetection.reasons.join(", ")}</p>}
          {submitFailed && (
            <div className="warn" role="alert">
              Submission failed. Keep this page open.{" "}
              <button onClick={handleSubmit}>Retry submission</button>
            </div>
          )}
          {submitting && <p role="status">Submitting your answers…</p>}
          <fieldset key={q.id} disabled={locked} className="paper">
            <div className="spread">
              <small>
                Question {index + 1} of {questions.length} · {q.difficulty || "Multiple choice"}
              </small>
              <button
                aria-pressed={!!marked[q.id]}
                onClick={() => setMarked({ ...marked, [q.id]: !marked[q.id] })}
              >
                <FiBookmark />
                {marked[q.id] ? "Marked" : "Mark for review"}
              </button>
            </div>
            <h2 className="question">{q.questionText}</h2>
            {q.options.map((opt, i) => (
              <label className="choice" key={i}>
                <input
                  type="radio"
                  name={q.id}
                  checked={answers[q.id] === i}
                  onChange={() => setAnswers({ ...answers, [q.id]: i })}
                />
                {opt}
              </label>
            ))}
            <div className="spread">
              <label>
                Confidence{" "}
                <select
                  value={confidence[q.id] || ""}
                  onChange={(e) => setConfidence({ ...confidence, [q.id]: e.target.value })}
                >
                  <option value="">Optional</option>
                  <option>Sure</option>
                  <option>Guess</option>
                </select>
              </label>
              <button
                disabled={answers[q.id] === undefined}
                onClick={() => setAnswers({ ...answers, [q.id]: undefined })}
              >
                Clear answer
              </button>
            </div>
            <details>
              <summary>Report a problem or leave a comment</summary>
              <select
                aria-label="Issue"
                value={reportedQuestions[q.id] || ""}
                onChange={(e) => setReportedQuestions({ ...reportedQuestions, [q.id]: e.target.value })}
              >
                <option value="">No issue</option>
                <option>Incorrect question</option>
                <option value="Wrong answer marked">Wrong answer marked as correct</option>
                <option>Unclear wording</option>
                <option value="Multiple correct answers">Multiple correct answers possible</option>
                <option>Typo or grammar error</option>
                <option value="Other">Other issue</option>
              </select>
              <textarea
                aria-label="Comment"
                placeholder="Optional comment"
                maxLength={1000}
                value={questionComments[q.id] || ""}
                onChange={(e) => setQuestionComments({ ...questionComments, [q.id]: e.target.value })}
              />
            </details>
            <div className="spread">
              <button disabled={!index} onClick={() => go(index - 1)}>
                ← Previous
              </button>
              <button
                className="solid"
                onClick={() => (index + 1 === questions.length ? setReview(true) : go(index + 1))}
              >
                {index + 1 === questions.length ? "Review answers" : "Next question →"}
              </button>
            </div>
          </fieldset>
        </div>
        <section className="paper navigator">
          <h2>Questions</h2>
          <p role="status">{sync}</p>
          <p>
            {questions.length - remaining} answered · {remaining} unanswered
          </p>
          <div className="numbers">
            {questions.map((item, i) => (
              <button
                key={item.id}
                onClick={() => go(i)}
                aria-current={index === i ? "step" : undefined}
                className={answers[item.id] !== undefined ? "answered" : ""}
                aria-label={
                  "Question " +
                  (i + 1) +
                  (answers[item.id] !== undefined ? ", answered" : ", unanswered") +
                  (marked[item.id] ? ", marked" : "")
                }
              >
                {i + 1}
                {marked[item.id] && <FiBookmark />}
              </button>
            ))}
          </div>
          {quizInfo.deadline && (
            <p>Due {date(quizInfo.deadline, { dateStyle: "medium", timeStyle: "short" })}</p>
          )}
          {import.meta.env.MODE === "demo" ? (
            <p>Practice demo · Camera off</p>
          ) : (
            <>
              <h3>Camera monitoring</h3>
              <video ref={videoRef} autoPlay muted playsInline />
              <p>
                {cameraError
                  ? "Camera unavailable. Check permissions."
                  : videoReady
                    ? "Camera on"
                    : "Starting camera…"}
              </p>
              <p>
                {aiMonitoringActive ? "AI monitoring active" : "AI monitoring pending"}
                {monitoringState.faceCount !== undefined && " · Faces: " + monitoringState.faceCount}
              </p>
            </>
          )}
        </section>
      </main>
      {review && !locked && (
        <dialog
          className="review"
          ref={(node) => {
            if (node && !node.open) node.showModal();
          }}
          onCancel={() => setReview(false)}
        >
          <h2>Submit your exam?</h2>
          <p>
            {questions.length - remaining} of {questions.length} answered. You can’t change answers
            after submission.
          </p>
          {questions.map((item, i) =>
            answers[item.id] === undefined || marked[item.id] ? (
              <button className="person" key={item.id} onClick={() => go(i)}>
                Question {i + 1} · {answers[item.id] === undefined ? "Unanswered" : "Marked for review"}
              </button>
            ) : null,
          )}
          <div className="spread">
            <button onClick={() => setReview(false)}>Keep working</button>
            <button className="solid" onClick={handleSubmit}>
              Submit exam
            </button>
          </div>
        </dialog>
      )}
    </div>
  );
}
