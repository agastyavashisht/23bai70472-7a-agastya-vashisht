import { useCallback, useEffectEvent, useEffect, useState, useContext, useRef } from "react";
import { Link, useParams, useNavigate, useSearchParams } from "react-router-dom";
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
import PracticeCamera from "./PracticeCamera";
import { openPreview } from "../../utils/practiceCamera";
import { questionMap } from "../../utils/questionTools";
import "../../styles/practice.css";

const practice = import.meta.env.MODE === "demo";
function liveCamera(stream) {
  const track = stream?.getVideoTracks()[0];
  return track?.readyState === "live" && track.enabled && !track.muted;
}

function SetupPreview({ stream }) {
  const video = useRef(null);
  useEffect(() => {
    const element = video.current;
    element.srcObject = stream;
    return () => { element.srcObject = null; };
  }, [stream]);
  return <video ref={video} autoPlay muted playsInline aria-label="Check your camera framing" />;
}

export default function QuizAttempt() {
  const { quizId } = useParams();
  return <Attempt key={quizId} quizId={quizId} />;
}
function Attempt({ quizId }) {
  const [params] = useSearchParams();
  const resumeId = params.get("resume");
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
  const [resuming, setResuming] = useState(false);
  const [required, setRequired] = useState(false);
  const [admitted, setAdmitted] = useState(false);
  const [stream, setStream] = useState(null);
  const [full, setFull] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [setupError, setSetupError] = useState("");
  const release = useRef(null);
  const lastLeave = useRef(0);
  const [modelFailed, setModelFailed] = useState(false);

  // Report and comment states
  const [reportedQuestions, setReportedQuestions] = useState({});
  const [questionComments, setQuestionComments] = useState({});

  // AI Monitoring states
  const [aiMonitoringActive, setAiMonitoringActive] = useState(false);
  const [aiDetections, setAiDetections] = useState([]);
  const [monitoringState, setMonitoringState] = useState({});
  const headingRef = useRef(null);

  const lastAlertTimeRef = useRef(0);
  const alertCooldown = 10000; // 10 seconds cooldown between alerts
  const [recentDetection, setRecentDetection] = useState(null); // Show recent detection without blocking
  const hasAutoSubmittedRef = useRef(false); // Prevent multiple auto-submits

  const [index, setIndex] = useState(0);
  const [marked, setMarked] = useState({});
  const [questionFilter, filterQuestions] = useState("all");
  const [review, setReview] = useState(false);
  const [dark] = useStudentTheme();
  const submittingRef = useRef(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitFailed, setSubmitFailed] = useState(false);

  const [issue, setIssue] = useState("");
  const [sync, setSync] = useState("Saved");
  const [conflict, setConflict] = useState(false);
  // Even duplicated tabs with copied sessionStorage must get separate identities.
  const [writer] = useState(() => crypto.randomUUID());
  const lastAnswers = useRef(null);
  const classPrefix = window.location.pathname.match(/^\/c\/([^/]+)\//)?.[1];
  const sessionKey = "cq:exam:" + currentUser.uid + ":" + (classPrefix ? classPrefix + ":" : "") + quizId;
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
      if (!practice) sessionStorage.removeItem(sessionKey);
      navigate("/result?attempt=" + encodeURIComponent(id), { replace: true });
    },
    [navigate, sessionKey],
  );
  const fullscreenExit = useEffectEvent(() => {
    if (!quizInfo || !full || submittingRef.current || conflict || timeLeft <= 0) return;
    const now = Date.now();
    if (now - lastLeave.current > 1200) {
      lastLeave.current = now;
      setActivityCount((count) => count + 1);
    }
  });
  useEffect(() => {
    if (!required) return;
    function changed() {
      if (document.fullscreenElement !== document.documentElement) fullscreenExit();
      setFull(document.fullscreenElement === document.documentElement);
    }
    changed();
    document.addEventListener("fullscreenchange", changed);
    return () => {
      document.removeEventListener("fullscreenchange", changed);
      release.current?.();
      if (document.fullscreenElement === document.documentElement)
        document.exitFullscreen().catch(() => {});
    };
  }, [required]);

  const finishedSetup = (resuming || Boolean(quizInfo)) && timeLeft <= 0;
  useEffect(() => {
    if (required && (finishedSetup || issue || conflict)) release.current?.();
  }, [required, finishedSetup, issue, conflict]);

  function cancelCamera() {
    release.current?.();
    setWaiting(false);
    setStream(null);
  }

  function connect() {
    setSetupError("");
    setWaiting(true);
    release.current?.();
    const preview = document.createElement("video");
    preview.muted = true;
    preview.playsInline = true;
    release.current = openPreview(preview, () => {
      setStream(preview.srcObject);
      setWaiting(false);
    }, (message) => {
      setStream(null);
      setWaiting(false);
      setSetupError(message);
    });
  }

  async function enter() {
    setSetupError("");
    try {
      const root = document.documentElement;
      if (document.fullscreenElement !== root) await root.requestFullscreen();
      if (document.fullscreenElement !== root || !liveCamera(stream))
        throw new Error();
      setFull(true);
      if (!admitted) {
        setLoading(true);
        setAdmitted(true);
      }
    } catch {
      setSetupError("Camera and fullscreen are required. Allow both in a supported browser and retry.");
    }
  }

  useEffect(() => {
    let live = true;
    active.current = true;
    async function load() {
      try {
        const data = await examRequest(
          quizId,
          "start",
          {
            ...(resumeId ? { id: resumeId } : practice ? {} : { id: sessionStorage.getItem(sessionKey) }),
            ...(admitted ? { cameraReady: true, fullscreen: true } : {}),
          },
        );
        if (!live) return;
        if (data.requiresSetup) {
          if (data.endsAt && data.serverTime) {
            end.current = Date.now() + data.endsAt - data.serverTime;
            setTimeLeft(Math.max(0, Math.ceil((end.current - Date.now()) / 1000)));
            setResuming(true);
          }
          setRequired(true);
          return;
        }
        if (data.resultId) {
          result(data.resultId);
          return;
        }
        if (!practice) sessionStorage.setItem(sessionKey, data.id);
        revision.current = data.revision;
        const p = data.progress;
        lastAnswers.current = p.answers || {};
        setAnswers(lastAnswers.current);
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
          if (!practice && e.status === 409) sessionStorage.removeItem(sessionKey);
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
  }, [quizId, currentUser.uid, sessionKey, result, resumeId, admitted]);

  const payload = useCallback(() => {
    return {
      id: quizInfo.id,
      writer,
      baseRevision: quizInfo.revision,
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
    writer,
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
    if (!quizInfo || submittingRef.current || submitFailed || conflict) return;
    const answerChanged = answers !== lastAnswers.current;
    lastAnswers.current = answers;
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
        if (!active.current || draft.revision !== revision.current) return;
        if (response.revision !== draft.revision) {
          setConflict(true);
          setSync("Not saved");
          return;
        }
        lastSent.current = encoded;
        setSync("Saved");
      } catch (e) {
        if (active.current && !submittingRef.current && draft.revision === revision.current) {
          if (e.status === 409) {
            setConflict(true);
            setSync("Not saved");
            return;
          }
          if (e.status >= 400 && e.status < 500 && e.status !== 429) {
            setSync(e.message);
            return;
          }
          setSync("Not saved yet. Reconnecting…");
          saveTimer.current = setTimeout(save, 2500);
        }
      }
    }
    // Send choices and clears immediately. Coalesce notes and navigation updates.
    if (practice || answerChanged) save();
    else saveTimer.current = setTimeout(save, 220);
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
    conflict,
    payload,
    quizId,
    result,
  ]);

  useEffect(() => {
    if (practice || (sync === "Saved" && !submitting && !submitFailed)) return;
    function warnOnExit(event) {
      if (!active.current) return;
      event.preventDefault();
      event.returnValue = true;
    }
    window.addEventListener("beforeunload", warnOnExit);
    return () => window.removeEventListener("beforeunload", warnOnExit);
  }, [sync, submitting, submitFailed]);

  useEffect(() => {
    if (!quizInfo && !resuming) return;
    const tick = () => setTimeLeft(Math.max(0, Math.ceil((end.current - Date.now()) / 1000)));
    const timer = setInterval(tick, 500);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [quizInfo, resuming]);
  useEffect(() => {
    if (quizInfo && (timeLeft <= 0 || activityCount >= 10) && !hasAutoSubmittedRef.current) {
      hasAutoSubmittedRef.current = true;
      autoSubmit();
    }
  }, [timeLeft, quizInfo, activityCount]);
  const autoSubmit = useEffectEvent(() => handleSubmit());
  async function handleSubmit() {
    if (!active.current || submittingRef.current || !quizInfo || conflict) return;
    submittingRef.current = true;
    clearTimeout(saveTimer.current);
    setSubmitting(true);
    setSubmitFailed(false);
    setReview(false);
    try {
      const response = await examRequest(quizId, activityCount >= 10 && required ? "save" : "submit", {
        ...payload(),
        cameraReady: liveCamera(stream),
        fullscreen: document.fullscreenElement === document.documentElement,
      });
      if (!response.resultId) throw Error("Submission could not be confirmed. Please retry.");
      result(response.resultId);
    } catch (e) {
      if (!active.current) return;
      submittingRef.current = false;
      if (e.status === 409) {
        setConflict(true);
        setSync("Not saved");
        setSubmitting(false);
        setSubmitFailed(false);
        return;
      }
      if (e.status === 428) setFull(false);
      setSubmitting(false);
      setSubmitFailed(e.status !== 413);
      error(e.message);
    }
  }
  // A single video element stays mounted across questions and the review screen.
  const locked = conflict || submitFailed || submitting || timeLeft <= 0 || activityCount >= 10;
  const showReview = review && !locked;
  useEffect(() => {
    if (!quizInfo) return;
    headingRef.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [quizInfo, index, showReview]);

  useEffect(() => {
    if (!required || !quizInfo || loading || locked || !videoRef.current || !stream || !full) return;
    const video = videoRef.current;
    video.srcObject = stream;
    let cancelled = false;
    let interval;
    let detecting = false;

    function stopMonitoring() {
      cancelled = true;
      clearInterval(interval);
    }
    async function ready() {
      let model;
      try {
        model = await loadFaceDetectionModel();
      } catch {
        // The preview can keep running even if the model could not load.
      }
      if (cancelled || !active.current) return;
      if (!model) {
        setModelFailed(true);
        return;
      }
      setAiMonitoringActive(true);
      interval = setInterval(async () => {
        if (detecting || video.readyState < 2 || video.paused) return;
        detecting = true;
        try {
          await performFaceDetection(video, () => cancelled);
        } finally {
          detecting = false;
        }
      }, 5000);
    }
    ready();
    return () => {
      stopMonitoring();
      video.srcObject = null;
    };
  }, [quizInfo, loading, locked, required, stream, full]);

  const performFaceDetection = useEffectEvent(async (video, cancelled) => {
    try {
      const faces = await detectFaces(video);
      if (cancelled() || !active.current || submittingRef.current) return;
      if (!Array.isArray(faces)) {
        previousAnalysis.current = {};
        setAiMonitoringActive(false);
        setModelFailed(true);
        setMonitoringState({});
        setRecentDetection(null);
        return; // Keep the preview running and retry on the next frame check.
      }
      setModelFailed(false);
      setAiMonitoringActive(true);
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
  });

  /* ================= TAB + COPY DETECTION ================= */
  useEffect(() => {
    if (!quizInfo || !required || locked || !stream || !full) return;
    function handleBlur() {
      const now = Date.now();
      if (now - lastLeave.current > 1200 && !submittingRef.current) {
        setActivityCount((n) => n + 1);
        lastLeave.current = now;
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
  }, [quizInfo, locked, required, stream, full]);

  if (loading)
    return (
      <div className="student empty" role="status">
        Preparing exam…
      </div>
    );
  if (required && !issue && (!admitted || !stream || !full)) {
    const running = Boolean(quizInfo || resuming);
    const expired = running && timeLeft <= 0;
    const unsupported = !document.documentElement.requestFullscreen || document.fullscreenEnabled === false;
    const retry = Boolean(quizInfo && submitFailed && (expired || activityCount >= 10));
    return (
      <main className={dark ? "student night examSetup" : "student examSetup"}>
        <section aria-labelledby="setup-title">
          <strong className="setup-label">EdCue · Graded exam</strong>
          <h1 id="setup-title">{expired ? "Time is up" : running ? "Resume your exam" : "Check your setup"}</h1>
          {running ? (
            <div className="setup-time">
              <strong role="timer">{Math.floor(timeLeft / 60)}:{String(timeLeft % 60).padStart(2, "0")} left</strong>
              <span role="status">{quizInfo ? sync : "Attempt in progress"}</span>
            </div>
          ) : <p>Your timer starts after both checks pass. The exam deadline still applies.</p>}
          {conflict ? (
            <p role="alert">Another tab changed your answers. Reload to use the saved version. Unsaved changes here will be lost.</p>
          ) : submitting ? (
            <p role="status">Submitting your answers…</p>
          ) : retry ? (
            <p role="alert">Submission failed. Reconnect to the internet and retry.</p>
          ) : expired ? (
            <p>Only answers saved before the deadline count. Check your attempt history for the result.</p>
          ) : unsupported ? (
            <p role="alert">This browser cannot enter fullscreen. Open EdCue in a desktop browser with fullscreen enabled.</p>
          ) : (
            <>
              <p>Keep your camera on and stay in fullscreen. Leaving fullscreen adds an activity alert. The timer continues during interruptions.</p>
              {stream && <SetupPreview stream={stream} />}
              <ol>
                <li>Camera <strong>{stream ? "Ready" : waiting ? "Checking…" : "Required"}</strong></li>
                <li>Fullscreen <strong>{full ? "Ready" : "Required"}</strong></li>
              </ol>
              {setupError && <p className="warn" role="alert">{setupError}</p>}
              {waiting ? (
                <button className="outline" onClick={cancelCamera}>Cancel camera request</button>
              ) : !stream ? (
                <button className="solid" onClick={connect}>Enable camera</button>
              ) : (
                <button className="solid" onClick={enter}>
                  {full ? "Continue to exam" : running ? "Enter fullscreen and resume" : "Enter fullscreen and start"}
                </button>
              )}
            </>
          )}
          {conflict && <button className="outline" onClick={() => window.location.reload()}>Reload saved answers</button>}
          {!conflict && !submitting && retry && <button className="solid" onClick={handleSubmit}>Retry submission</button>}
          {!submitting && <Link to="/student?tab=tests">Back to exams</Link>}
        </section>
      </main>
    );
  }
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
  const groups = questionMap(questions, answers, marked);
  const remaining = groups.unanswered.length;
  const nextBlank = groups.unanswered.find((entry) => entry.index > index) || groups.unanswered[0];
  function go(next) {
    if (next === index && !review) window.scrollTo(0, 0);
    setIndex(next);
    setReview(false);
  }
  return (
    <div className={dark ? "student night exam" : "student exam"}>
      <header className="examtop">
        <div className="exam-strip">
          <div className="exam-title">
            <strong title={quizInfo.title}>{quizInfo.title}</strong>
            {quizInfo.title !== quizInfo.topic && <p>{quizInfo.topic}</p>}
          </div>
          {!locked &&
            (!required ? (
              <PracticeCamera />
            ) : (
              <section className="camera-dock" aria-label="Exam camera">
                <video
                  ref={videoRef}
                  autoPlay
                  muted
                  playsInline
                  aria-label="Your camera preview"
                />
                <div className="camera-info">
                    <strong role="status">Camera on</strong>
                    <p>
                      {aiMonitoringActive
                        ? "AI monitoring active"
                        : modelFailed
                          ? "AI monitoring unavailable"
                          : "AI monitoring pending"}
                      {aiMonitoringActive &&
                        monitoringState.faceCount !== undefined &&
                        " · Faces: " + monitoringState.faceCount}
                    </p>
                  </div>
              </section>
            ))}
          <span className={"row exam-time" + (timeLeft <= 60 ? " urgent" : "")} role="timer">
            <FiClock /> {Math.floor(timeLeft / 60)}:{String(timeLeft % 60).padStart(2, "0")} left
          </span>
          <button
            className="solid exam-review-toggle"
            aria-label={showReview ? "Keep working" : "Review & submit"}
            disabled={locked}
            onClick={() => setReview(!showReview)}
          >
            {showReview ? (
              "Keep working"
            ) : (
              <>
                Review<span> &amp; submit</span>
              </>
            )}
          </button>
        </div>
      </header>
      <main className="examarea">
        <div>
          {conflict && (
            <div className="warn" role="alert">
              Another tab changed this exam. Your latest edits here were not saved.
              Check your choices before reloading. Reloading replaces them with the saved answers.{" "}
              <button onClick={() => window.location.reload()}>Reload saved answers</button>
            </div>
          )}
          {modelFailed && !locked && (
            <p role="status" className="warn">
              Monitoring unavailable. This technical issue does not count as an activity alert.
            </p>
          )}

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
          {showReview ? (
            <section
              className="paper submit-review"
              aria-labelledby="review-heading"
              onKeyDown={(e) => {
                if (e.key === "Escape") setReview(false);
              }}
            >
              <h2 id="review-heading" ref={headingRef} tabIndex={-1}>
                Submit your exam?
              </h2>
              <p>
                {questions.length - remaining} of {questions.length} answered. You can’t change answers
                after submission.
              </p>
              {questions.map((item, i) =>
                answers[item.id] === undefined || marked[item.id] ? (
                  <button className="person" key={item.id} onClick={() => go(i)}>
                    Question {i + 1} ·{" "}
                    {answers[item.id] === undefined ? "Unanswered" : "Marked for review"}
                  </button>
                ) : null,
              )}
              <div className="spread">
                <button onClick={() => setReview(false)}>Back to questions</button>
                <button className="solid" onClick={handleSubmit}>
                  Submit exam
                </button>
              </div>
            </section>
          ) : (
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
              <h2 ref={headingRef} tabIndex={-1} className="question">
                {q.questionText}
              </h2>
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
                    disabled={answers[q.id] === undefined}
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
                  onClick={() => {
                    setAnswers({ ...answers, [q.id]: undefined });
                    setConfidence({ ...confidence, [q.id]: undefined });
                  }}
                >
                  Clear answer
                </button>
              </div>
              <details>
                <summary>Report a problem or leave a comment</summary>
                <select
                  aria-label="Issue"
                  value={reportedQuestions[q.id] || ""}
                  onChange={(e) =>
                    setReportedQuestions({ ...reportedQuestions, [q.id]: e.target.value })
                  }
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
          )}
        </div>
        <section className="paper navigator">
          <h2>Questions</h2>
          <p role="status">{sync}</p>
          <progress value={questions.length - remaining} max={questions.length} aria-label="Answered questions" />
          <p>
            {questions.length - remaining} answered · {remaining} unanswered
          </p>
          <div className="questionFilter" role="group" aria-label="Filter questions">
            {[["all", "All"], ["unanswered", "Unanswered"], ["marked", "Marked"]].map(([key, text]) => (
              <button key={key} aria-pressed={questionFilter === key} onClick={() => filterQuestions(key)}>
                {text} ({groups[key].length})
              </button>
            ))}
          </div>
          {!groups[questionFilter].length && (
            <p>{questionFilter === "marked" ? "No marked questions." : "All questions answered."}</p>
          )}
          <div className="numbers" key={questionFilter}>
            {groups[questionFilter].map(({item, index: i}) => (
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
          {nextBlank && (nextBlank.index !== index || showReview) && !locked && (
            <button onClick={() => go(nextBlank.index)}>Next unanswered →</button>
          )}
          {quizInfo.deadline && (
            <p>Due {date(quizInfo.deadline, { dateStyle: "medium", timeStyle: "short" })}</p>
          )}
        </section>
      </main>
    </div>
  );
}
