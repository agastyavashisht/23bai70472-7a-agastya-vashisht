import { useEffect, useState, useContext, useRef } from "react";
import { Link, useParams, useNavigate } from "react-router-dom";
import { addDoc, collection } from "firebase/firestore";
import { db } from "../../firebase/firebase";
import { AuthContext } from "../../context/AuthContext";
import { ToastContext } from "../../context/ToastContext";
import { getQuizById, getQuizQuestions } from "../../services/quizService";
import {
  loadFaceDetectionModel,
  detectFaces,
  analyzeSuspiciousActivity,
  captureSnapshot,
} from "../../utils/aiMonitoring";
import { FiClock, FiBookmark } from "react-icons/fi";
import { date, useStudentTheme } from "./Workspace";

export default function QuizAttempt() {
  const { quizId } = useParams();
  const navigate = useNavigate();
  const { currentUser } = useContext(AuthContext);
  const { success, error, warning, info } = useContext(ToastContext);

  const videoRef = useRef(null);

  const [quizInfo, setQuizInfo] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [loading, setLoading] = useState(true);

  const [answers, setAnswers] = useState({});
  const [confidence, setConfidence] = useState({});
  const [timeLeft, setTimeLeft] = useState(0);

  const [activityCount, setActivityCount] = useState(0);
  const [flagged, setFlagged] = useState(false);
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

  /* ================= LOAD QUIZ ================= */
  useEffect(() => {
    const loadQuiz = async () => {
      try {
        const quiz = await getQuizById(quizId);
        const questionData = await getQuizQuestions(quizId);

        // Block if deadline passed
        if (quiz?.deadline && Date.now() > quiz.deadline) {
          error("This quiz has expired and is no longer available.", 5000);
          navigate("/student");
          return;
        }

        if (!quiz || !questionData.length) {
          setLoading(false);
          return;
        }
        setQuizInfo(quiz);
        setQuestions(questionData);
        setTimeLeft(quiz.duration * 60);
        setLoading(false);
      } catch (error) {
        console.error("Quiz load error:", error);
        setLoading(false);
      }
    };

    loadQuiz();
  }, [quizId]);

  /* ================= TIMER ================= */
  useEffect(() => {
    if (!quizInfo) return;

    if (timeLeft <= 0) {
      handleSubmit();
      return;
    }

    const timer = setInterval(() => {
      setTimeLeft((prev) => prev - 1);
    }, 1000);

    return () => clearInterval(timer);
  }, [timeLeft, quizInfo]);

  /* ================= CAMERA ================= */
  useEffect(() => {
    // Don't start camera until quiz is loaded
    if (!quizInfo || loading) {
      console.log("Waiting for quiz to load before starting camera");
      return;
    }

    let stream;
    let mounted = true;

    const startCamera = async () => {
      // Wait a bit for the component to fully render
      await new Promise((resolve) => setTimeout(resolve, 100));

      if (!mounted) return;

      try {
        console.log("Requesting camera access...");
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            width: { ideal: 640 },
            height: { ideal: 480 },
            facingMode: "user",
          },
          audio: false,
        });

        console.log("Camera access granted, stream:", stream);
        console.log("Stream active:", stream.active);
        console.log("Video tracks:", stream.getVideoTracks());

        // Check if video ref is available
        if (!videoRef.current) {
          console.error("Video ref is null - waiting for render");
          // Wait a bit more and try again
          await new Promise((resolve) => setTimeout(resolve, 200));
        }

        if (videoRef.current && mounted) {
          console.log("Setting srcObject on video element");
          videoRef.current.srcObject = stream;

          // Set attributes
          videoRef.current.muted = true;
          videoRef.current.playsInline = true;

          // Wait for video to be ready
          videoRef.current.onloadedmetadata = async () => {
            if (!mounted) return;
            console.log("Video metadata loaded");
            console.log(
              "Video dimensions:",
              videoRef.current.videoWidth,
              "x",
              videoRef.current.videoHeight,
            );

            try {
              await videoRef.current.play();
              console.log("Video playing successfully");
              console.log("Video readyState:", videoRef.current.readyState);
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
            console.log("Video started playing immediately");
            setVideoReady(true);
          } catch (e) {
            console.log("Waiting for metadata before playing");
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
        setActivityCount((prev) => prev + 3);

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
      console.log("Cleaning up camera...");
      if (stream) {
        stream.getTracks().forEach((track) => {
          track.stop();
          console.log("Camera track stopped");
        });
      }
      // Stop AI monitoring
      if (monitoringIntervalRef.current) {
        clearInterval(monitoringIntervalRef.current);
        console.log("AI monitoring stopped");
      }
    };
  }, [quizInfo, loading]); // Add dependencies

  /* ================= AI MONITORING ================= */
  const initializeAIMonitoring = async () => {
    try {
      console.log("Initializing AI monitoring...");
      await loadFaceDetectionModel();
      setAiMonitoringActive(true);

      // Start periodic face detection every 5 seconds
      monitoringIntervalRef.current = setInterval(async () => {
        if (videoRef.current && videoRef.current.readyState === 4) {
          await performFaceDetection();
        }
      }, 5000);

      console.log("AI monitoring initialized successfully");
    } catch (error) {
      console.error("Error initializing AI monitoring:", error);
      setAiMonitoringActive(false);
    }
  };

  const performFaceDetection = async () => {
    try {
      const faces = await detectFaces(videoRef.current);
      const analysis = analyzeSuspiciousActivity(faces, monitoringState);

      if (analysis.suspicious) {
        console.log("Suspicious activity detected:", analysis.reasons);

        const snapshot = captureSnapshot(videoRef.current);

        const detection = {
          timestamp: Date.now(),
          faceCount: analysis.faceCount,
          reasons: analysis.reasons,
          snapshot: snapshot ? snapshot.substring(0, 100) + "..." : null,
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
    const handleVisibility = () => {
      if (document.hidden) setActivityCount((prev) => prev + 1);
    };

    const handleBlur = () => setActivityCount((prev) => prev + 1);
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
  }, []);

  /* ================= FLAG LOGIC ================= */
  useEffect(() => {
    if (activityCount >= 5) setFlagged(true);

    if (activityCount >= 10 && !hasAutoSubmittedRef.current) {
      hasAutoSubmittedRef.current = true; // Prevent multiple submissions
      error("Too many suspicious activities. Auto submitting quiz.", 5000);
      setTimeout(() => handleSubmit(), 1000); // Delay to show toast
    }
  }, [activityCount]);

  /* ================= SUBMIT ================= */
  const handleSubmit = async () => {
    if (submittingRef.current || !questions.length) return;
    submittingRef.current = true;
    setSubmitting(true);
    setReview(false);
    setSubmitFailed(false);
    let score = 0;

    let correctSure = 0;
    let wrongSure = 0;
    let correctGuess = 0;
    let wrongGuess = 0;

    questions.forEach((q) => {
      const selected = Number(answers[q.id]);
      const isCorrect = selected === Number(q.correctIndex);
      const conf = confidence[q.id];

      if (isCorrect) score++;

      if (isCorrect && conf === "Sure") correctSure++;
      if (!isCorrect && conf === "Sure") wrongSure++;
      if (isCorrect && conf === "Guess") correctGuess++;
      if (!isCorrect && conf === "Guess") wrongGuess++;
    });

    // Prepare reported questions data
    const reportedQuestionsData = Object.keys(reportedQuestions)
      .filter((qId) => reportedQuestions[qId])
      .map((qId) => {
        const question = questions.find((q) => q.id === qId);
        return {
          questionId: qId,
          questionText: question?.questionText || "",
          reason: reportedQuestions[qId],
        };
      });

    // Prepare comments data
    const commentsData = Object.keys(questionComments)
      .filter((qId) => questionComments[qId]?.trim())
      .map((qId) => {
        const question = questions.find((q) => q.id === qId);
        return {
          questionId: qId,
          questionText: question?.questionText || "",
          comment: questionComments[qId],
        };
      });

    try {
      await addDoc(collection(db, "attempts"), {
        quizId,
        studentId: currentUser.uid,
        score,
        total: questions.length,
        submittedAt: Date.now(),
        suspiciousActivity: flagged,
        activityCount,
        analysis: {
          correctSure,
          wrongSure,
          correctGuess,
          wrongGuess,
        },
        reportedQuestions: reportedQuestionsData,
        comments: commentsData,
        aiDetections: aiDetections,
        aiMonitoringEnabled: aiMonitoringActive,
      });
    } catch {
      submittingRef.current = false;
      setSubmitting(false);
      setSubmitFailed(true);
      error("Could not submit. Please retry.");
      return;
    }
    success(`Quiz submitted! Score: ${score}/${questions.length}`, 3000);
    // Navigate to result page with full data for AI Tutor
    setTimeout(
      () =>
        navigate("/result", {
          replace: true,
          state: {
            score,
            total: questions.length,
            questions,
            answers,
            quizTitle: quizInfo.title,
          },
        }),
      800,
    );
  };

  if (loading)
    return (
      <div className="student empty" role="status">
        Preparing exam…
      </div>
    );
  if (!quizInfo || !questions.length)
    return (
      <div className="student empty">
        <h2>This exam is unavailable.</h2>
        <Link to="/student?tab=tests">Back to exams</Link>
      </div>
    );
  const q = questions[index];
  const remaining = questions.filter((item) => answers[item.id] === undefined).length;
  const locked = submitting || timeLeft <= 0 || activityCount >= 10;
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
