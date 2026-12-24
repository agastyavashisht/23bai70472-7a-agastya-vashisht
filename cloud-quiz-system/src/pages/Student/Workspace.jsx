import Notices from "../../components/Notices";
import EdCue from "../../components/EdCue";
import { createElement, useContext, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { signOut } from "firebase/auth";
import {
  FiUsers,
  FiLayers,
  FiFileText,
  FiLogOut,
  FiMoon,
  FiSun,
  FiMenu,
  FiX,
  FiArrowUpRight,
  FiClock,
  FiVideo,
  FiCalendar,
} from "react-icons/fi";
import { AuthContext } from "../../context/AuthContext";
import { ToastContext } from "../../context/ToastContext";
import { auth, db } from "../../firebase/firebase";
import "../../styles/student.css";

import {
  date,
  at,
  sections,
  useStudentTheme,
  useClock,
} from "./workspaceTools";
import { scoreOf } from "../../utils/assessment";
export default function Workspace({
  active,
  title,
  children,
  count,
  menu = sections,
  role = "Student",
  home = "/student",
  badges = {},
  groupLabels = { groups: "Community" },
}) {
  const { currentUser, profile } = useContext(AuthContext);
  const { error } = useContext(ToastContext);
  const navigate = useNavigate();
  const [dark, toggle] = useStudentTheme();
  const now = useClock();
  const [open, setOpen] = useState(false);
  const name =
    profile?.name ||
    currentUser.displayName ||
    currentUser.email?.split("@")[0] ||
    role;
  async function leave() {
    try {
      await signOut(auth);
      // The demo adapter already navigates out of the preview document.
      if (import.meta.env.MODE !== "demo") navigate("/", { replace: true });
    } catch {
      error("Could not sign out. Please try again.");
    }
  }
  return (
    <div
      className={
        "student" +
        (role === "Student" ? "" : " " + role.toLowerCase()) +
        (dark ? " night" : "")
      }
      onKeyDown={(e) => {
        if (e.key === "Escape") setOpen(false);
      }}
    >
      <aside className={open ? "expanded" : ""}>
        <div className="spread">
          <Link className="wordmark" to={home} aria-label={`EdCue · ${role} home`}>
            <EdCue withName />
          </Link>
          <button
            className="mobile"
            aria-label="Toggle menu"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            {open ? <FiX /> : <FiMenu />}
          </button>
        </div>
        {!open && (role === "Student" || role === "Teacher") && (
          <div className="quickTabs" role="navigation" aria-label={role + " shortcuts"}>
            {(role === "Teacher"
              ? [["home", "Home"], ["quizzes", "Quizzes"], ["create", "Create"], ["reports", "Reports"]]
              : [["home", "Home"], ["tests", "Exams"], ["analytics", "Progress"], ["goals", "Goals"]]
            ).map(([key, label]) => {
              if (!menu[key]) return null;
              const [, Icon, path] = menu[key];
              return (
                <Link key={key} to={path || (key === "home" ? home : home + "?tab=" + key)}
                  aria-current={active === key ? "page" : undefined}
                  onClick={() => window.scrollTo(0, 0)}>
                  <Icon aria-hidden="true" />
                  {label}{key === "tests" && count > 0 ? " (" + count + ")" : ""}
                </Link>
              );
            })}
          </div>
        )}
        <nav aria-label={role}>
          {import.meta.env.MODE !== "demo" && (
            <div>
              <a href="/workspaces">
                <FiLayers />
                Workspaces
              </a>
            </div>
          )}
          {import.meta.env.MODE !== "demo" && ["Admin", "Teacher"].includes(role) && (
            <div>
              <a href={"/workspaces?students=" + (profile?.className && db.id ? encodeURIComponent(db.id) : "choose")}>
                <FiUsers />
                Add students
              </a>
            </div>
          )}
          {Object.entries(menu).map(([key, [label, Icon, path]]) => (
            <div key={key}>
              {groupLabels[key] && <small>{groupLabels[key]}</small>}
              <Link
                aria-current={active === key ? "page" : undefined}
                onClick={() => setOpen(false)}
                to={path || (key === "home" ? home : home + "?tab=" + key)}
              >
                {createElement(Icon)}
                {label}
                {badges[key] > 0 && <b>{badges[key]}</b>}
                {key === "tests" && count > 0 && <b>{count}</b>}
              </Link>
            </div>
          ))}
        </nav>
        <div className="account">
          <button onClick={toggle}>
            {dark ? <FiSun /> : <FiMoon />}
            {dark ? "Light" : "Dark"} mode
          </button>
          <button onClick={leave}>
            <FiLogOut />
            Sign out
          </button>
          <div className="row">
            <b className="initial">{name[0].toUpperCase()}</b>
            <div>
              <strong>{name}</strong>
              <p>{role}</p>
            </div>
          </div>
        </div>
      </aside>
      <main>
        <header className="spread">
          <div>
            {profile?.className && <small>{profile.className}</small>}
            <h1>{title || menu[active][0]}</h1>
          </div>
          <span className="row">
            <FiCalendar />
            {date(now, { weekday: "short", month: "short", day: "numeric" })}
          </span>
        </header>
        {active === "home" && role !== "Admin" && <Notices />}
        {typeof children === "function" ? children(dark) : children}
      </main>
    </div>
  );
}

export function ExamButton({ quiz, label = "View exam", primary = false }) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const now = useClock();
  const { profile } = useContext(AuthContext);
  const expired = quiz.deadline && at(quiz.deadline) <= now;
  if (expired) return <span className="quiet">Closed</span>;
  if (quiz.resume || (import.meta.env.MODE === "demo" && quiz.practiceEndsAt)) {
    return (
      <Link className={primary ? "solid" : "link"} to={"/quiz/" + quiz.id}>
        Resume exam <FiArrowUpRight />
      </Link>
    );
  }
  if (quiz.singleAttempt && quiz.audience && profile?.eligible === false)
    return <span className="quiet">Ask your teacher for exam approval.</span>;
  return (
    <>
      <button
        className={primary ? "solid" : "link"}
        onClick={() => setOpen(true)}
      >
        {label}
        <FiArrowUpRight />
      </button>
      {open && (
        <Review
          quiz={quiz}
          close={() => setOpen(false)}
          start={() => navigate("/quiz/" + quiz.id)}
        />
      )}
    </>
  );
}

function Review({ quiz, close, start }) {
  return (
    <dialog
      className="review"
      ref={(node) => {
        if (node && !node.open) node.showModal();
      }}
      onCancel={close}
    >
      <div className="spread">
        <small>Before you start</small>
        <button aria-label="Close" onClick={close}>
          <FiX />
        </button>
      </div>
      <h2>{quiz.title}</h2>
      <p className="row">
        <FiClock />
        {quiz.duration} minutes · The timer starts when you enter.
      </p>
      {quiz.singleAttempt && (
        <p>
          One attempt. Your score appears on submission. Answer review opens
          after the deadline.
        </p>
      )}
      {quiz.deadline && (
        <p>
          Deadline:{" "}
          {date(quiz.deadline, { dateStyle: "medium", timeStyle: "short" })}
        </p>
      )}
      <p className="row">
        <FiVideo />
        {import.meta.env.MODE === "demo" || !quiz.singleAttempt
          ? "You can turn on a private camera preview during practice. Camera and fullscreen are optional."
          : "Camera and fullscreen are required throughout this exam. Leaving fullscreen counts as an activity alert. The timer continues during interruptions."}
      </p>
      <p>
        {import.meta.env.MODE === "demo"
          ? "Answers save in this tab. The timer keeps running when you switch roles. Reloading resets the demo."
          : "Stay on the exam tab. Answers save automatically. Reopening resumes the same timer. When time runs out, only saved answers count."}
      </p>
      <div className="spread">
        <button onClick={close}>Go back</button>
        <button className="solid" onClick={start}>
          Start exam
        </button>
      </div>
    </dialog>
  );
}
export function Exams({ items, completed = false }) {
  return items.map((q) => (
    <div className="line" key={q.id}>
      <div className="initial">
        {q.deadline ? (
          <div>
            {date(q.deadline, { month: "short" })}
            <strong>{date(q.deadline, { day: "numeric" })}</strong>
          </div>
        ) : (
          <FiFileText />
        )}
      </div>
      <div className="grow">
        <h3>{q.title}</h3>
        <p>
          {[
            q.topic !== q.title ? q.topic : null,
            q.duration + " min",
            q.aiGenerated ? "AI generated" : "",
            q.deadline
              ? "Due " +
                date(q.deadline, { dateStyle: "medium", timeStyle: "short" })
              : "No deadline",
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
        {q.attempt && (
          <p>
            {scoreOf(q.attempt) === null
              ? "Ungraded"
              : "Latest score: " + q.attempt.score + "/" + q.attempt.total}
          </p>
        )}
      </div>
      <div className="exam-actions">
        {completed && q.attempt?.reviewAvailable && (
          <Link
            className="outline"
            to={"/result?attempt=" + encodeURIComponent(q.attempt.id)}
          >
            View result
          </Link>
        )}
        {completed && q.singleAttempt && q.attempt?.reviewAfter ? (
          !q.attempt.reviewAvailable && <span className="quiet">Completed</span>
        ) : (
          <ExamButton quiz={q} label={completed ? "Retake" : "View exam"} />
        )}
      </div>
    </div>
  ));
}
