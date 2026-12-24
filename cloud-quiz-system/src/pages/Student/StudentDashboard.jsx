import { useContext, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  FiArrowRight,
  FiBookOpen,
  FiChevronRight,
  FiClock,
  FiVideo,
  FiAward,
  FiLock,
  FiRefreshCw,
} from "react-icons/fi";
import { watchStudentDashboard } from "../../services/quizService";
import { getAllSubjects } from "../../services/subjectService";
import { AuthContext } from "../../context/AuthContext";
import { Mascot } from "../../components/CloudGuide";
import Workspace, { Exams, ExamButton } from "./Workspace";
import { at, date, sections } from "./workspaceTools";
import { percent, scoreOf, summarizeScores } from "../../utils/assessment";
import Goals from "./Goals";
import StudyGroups from "./StudyGroups";
import AskTeacher from "./AskTeacher";

const BADGE_DEFS = [
  {
    id: "first_quiz",
    label: "First Step",
    desc: "Completed your first quiz",
    check: (s) => s.totalQuizzes >= 1,
  },
  {
    id: "five_quizzes",
    label: "Bookworm",
    desc: "Completed 5 quizzes",
    check: (s) => s.totalQuizzes >= 5,
  },
  {
    id: "ten_quizzes",
    label: "Dedicated",
    desc: "Completed 10 quizzes",
    check: (s) => s.totalQuizzes >= 10,
  },
  {
    id: "perfect_score",
    label: "Perfectionist",
    desc: "Scored 100% on a quiz",
    check: (s) => s.bestScore >= 100,
  },
  {
    id: "high_scorer",
    label: "High Scorer",
    desc: "Averaged above 80%",
    check: (s) => parseFloat(s.avgScore) >= 80,
  },
  {
    id: "pass_master",
    label: "Pass Master",
    desc: "Passed 5 or more quizzes",
    check: (s) => s.passedQuizzes >= 5,
  },
  { id: "streak_3", label: "On Fire", desc: "3-day quiz streak", check: (s) => s.streak >= 3 },
  { id: "streak_7", label: "Lightning", desc: "7-day quiz streak", check: (s) => s.streak >= 7 },
];

/* ─── Level system ─── */
const LEVELS = [
  { name: "Beginner", min: 0, max: 3 },
  { name: "Explorer", min: 3, max: 8 },
  { name: "Scholar", min: 8, max: 15 },
  { name: "Master", min: 15, max: 25 },
  { name: "Legend", min: 25, max: Infinity },
];

function calculate(attempts) {
  const { scores, average, passRate, passed } = summarizeScores(attempts);
  const days = new Set(attempts.map((a) => date(a.submittedAt)));
  const day = new Date();
  let streak = 0;
  while (days.has(date(day))) {
    streak++;
    day.setDate(day.getDate() - 1);
  }
  return {
    totalQuizzes: attempts.length,
    graded: scores.length,
    avgScore: average === null ? 0 : Number(average.toFixed(1)),
    bestScore: scores.length ? Math.max(...scores) : null,
    passedQuizzes: passed,
    passRate,
    streak,
  };
}

function Heading({ title, tab }) {
  return (
    <div className="spread">
      <h2>{title}</h2>
      {tab && (
        <Link to={"/student?tab=" + tab}>
          View all <FiArrowRight />
        </Link>
      )}
    </div>
  );
}

function Subjects({ items, compact }) {
  if (items === null) return <p role="status">Loading subjects…</p>;
  if (items === false) return <p role="alert">Couldn’t load the syllabus. Please refresh to retry.</p>;
  return (
    <div className="tiles">
      {(compact ? items.slice(0, 3) : items).map((s) => (
        <Link className="paper subject" key={s.id} to={"/subject/" + s.id}>
          <span className="initial">
            <FiBookOpen />
          </span>
          <div>
            <h3>{s.name}</h3>
            <p>{compact ? "View syllabus" : s.description || "Syllabus and exams"}</p>
          </div>
          <FiChevronRight />
        </Link>
      ))}
      {!items.length && <p>No subjects have been added yet.</p>}
    </div>
  );
}

function ExamLibrary({ open, closed, done }) {
  const [filter, setFilter] = useState("Available");
  const [search, setSearch] = useState("");
  const groups = { Available: open, Completed: done, Closed: closed };
  const items = groups[filter].filter((q) =>
    [q.title, q.topic].join(" ").toLowerCase().includes(search.trim().toLowerCase()),
  );
  return (
    <section className="paper">
      <div className="spread">
        <div className="switches">
          {Object.entries(groups).map(([key, list]) => (
            <button key={key} aria-pressed={filter === key} onClick={() => setFilter(key)}>
              {key} ({list.length})
            </button>
          ))}
        </div>
        <input
          type="search"
          aria-label="Search exams"
          placeholder="Search exams"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>
      {items.length ? (
        <Exams items={items} completed={filter === "Completed"} />
      ) : (
        <p className="empty">{search ? "No matching exams." : "No exams in this section."}</p>
      )}
    </section>
  );
}

function Results({ items, compact }) {
  return (
    <section className="paper">
      <Heading
        title={compact ? "Recent results" : "Attempt history"}
        tab={compact ? "analytics" : null}
      />
      {!items.length && (
        <p className="empty">Your first result will appear here after you submit an exam.</p>
      )}
      {items.map((a) => (
        <div className="line" key={a.id}>
          <div className="grow">
            <h3>
              {a.reviewAvailable ? (
                <Link to={"/result?attempt=" + encodeURIComponent(a.id)}>{a.title} · Review</Link>
              ) : (
                a.title
              )}
            </h3>
            <p>{date(a.submittedAt, { dateStyle: "medium", timeStyle: "short" })}</p>
          </div>
          {scoreOf(a) === null ? (
            <span className="quiet">Ungraded</span>
          ) : (
            <>
              <span className="quiet">
                {a.score}/{a.total}
              </span>
              <strong className={a.score * 2 < a.total ? "low" : "mark"}>{percent(scoreOf(a))}</strong>
            </>
          )}
        </div>
      ))}
    </section>
  );
}

function Performance({ stats, items }) {
  const recent = items
    .filter((a) => scoreOf(a) !== null)
    .slice(0, 7)
    .reverse();
  return (
    <section className="paper">
      <Heading title="Performance" />
      <div className="score">
        {stats.graded ? percent(stats.avgScore) : "—"} <span>Average score</span>
      </div>
      {recent.length > 0 ? (
        <div className="bars">
          {recent.map((a) => {
            const pct = scoreOf(a);
            const caption = a.title + " · " + date(a.submittedAt) + " · " + percent(pct);
            return (
              <div key={a.id} tabIndex={0} aria-label={caption} title={caption}>
                <span style={{ height: Math.max(2, pct) + "%" }}>
                  <b>{percent(pct)}</b>
                </span>
                <small>{date(a.submittedAt, { month: "short", day: "numeric" })}</small>
              </div>
            );
          })}
        </div>
      ) : (
        <p className="empty">
          {items.length ? "No graded scores yet." : "Take an exam to start tracking scores."}
        </p>
      )}
      <div className="spread">
        <span>{stats.totalQuizzes} attempts</span>
        <span>{stats.streak}-day streak</span>
      </div>
    </section>
  );
}

function Progress({ stats, items }) {
  const level = LEVELS.find((l) => stats.totalQuizzes < l.max) || LEVELS.at(-1);
  return (
    <>
      <div className="columns">
        <Performance stats={stats} items={items} />
        <section className="paper">
          <Heading title="At a glance" />
          {Object.entries({
            "Best score": percent(stats.bestScore),
            "Pass rate": percent(stats.passRate),
            "Exams passed": stats.passedQuizzes,
            Level: level.name,
          }).map(([label, value]) => (
            <div className="line" key={label}>
              <span className="grow">{label}</span>
              <strong>{value}</strong>
            </div>
          ))}
          {level !== LEVELS.at(-1) && (
            <p>
              {level.max - stats.totalQuizzes} more attempts to reach{" "}
              {LEVELS[LEVELS.indexOf(level) + 1].name}
            </p>
          )}
        </section>
      </div>
      <Results items={items} />
      <section className="paper">
        <Heading title="Achievements" tab={null} />
        <div className="tiles">
          {BADGE_DEFS.map((b) => (
            <div className="row" key={b.id}>
              {b.check(stats) ? <FiAward /> : <FiLock />}
              <div>
                <h3>{b.label}</h3>
                <p>{b.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}

function Overview({ open, subjects, items, stats }) {
  const next = open[0];
  const [paused, setPaused] = useState(() => matchMedia("(prefers-reduced-motion: reduce)").matches);
  return (
    <>
      <section className="next">
        <div>
          <small>{next?.resume ? "In progress" : next?.singleAttempt ? "Next exam" : next ? "Practice quiz" : "Study time"}</small>
          <h2>{next?.title || "You’re all caught up."}</h2>
          {next ? (
            <>
              <div className="details">
                <span>
                  <FiClock />
                  {import.meta.env.MODE === "demo" && next.practiceEndsAt
                    ? "Ends " + date(next.practiceEndsAt, { timeStyle: "short" })
                    : next.duration + " min"}
                </span>
                <span>
                  <FiVideo />
                  {import.meta.env.MODE === "demo" || !next.singleAttempt ? "Camera optional" : "Camera and fullscreen required"}
                </span>
              </div>
              <div className="row">
                <ExamButton quiz={next} primary label="Review & start" />
                <p>
                  {next.deadline
                    ? "Due " + date(next.deadline, { dateStyle: "medium", timeStyle: "short" })
                    : "No deadline"}
                </p>
              </div>
            </>
          ) : (
            <Link className="solid" to="/student?tab=subjects">
              Explore subjects <FiArrowRight />
            </Link>
          )}
        </div>
        <button
          className="buddy"
          onClick={() => setPaused(!paused)}
          aria-label={paused ? "Resume cloud animation" : "Pause cloud animation"}
          title={paused ? "Resume animation" : "Pause animation"}
        >
          <Mascot
            cover={false}
            joy={!next}
            paused={paused}
            light={localStorage.getItem("cloudQuizAuthTheme") !== "dark"}
          />
        </button>
      </section>
      <div className="columns">
        <section className="paper">
          <Heading title="More exams" tab="tests" />
          {open.length > 1 ? (
            <Exams items={open.slice(1, 4)} />
          ) : (
            <p className="empty">No other exams are waiting. Check your subjects for study material.</p>
          )}
        </section>
        <Performance stats={stats} items={items} />
      </div>
      <Heading title="My subjects" tab="subjects" />
      <Subjects compact items={subjects} />
      <Results compact items={items.slice(0, 3)} />
    </>
  );
}

export default function StudentDashboard() {
  const { currentUser } = useContext(AuthContext);
  const [params] = useSearchParams();
  const key = params.get("tab");
  const active = Object.hasOwn(sections, key) ? key : "home";
  const [data, setData] = useState(null);
  const [subjects, setSubjects] = useState(null);
  const [failed, setFailed] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(tick);
  }, []);
  useEffect(() => {
    let canceled = false;
    getAllSubjects()
      .then((list) => {
        if (!canceled) setSubjects(list);
      })
      .catch(() => {
        if (!canceled) setSubjects(false);
      });
    const stop = watchStudentDashboard(
      currentUser.uid,
      ([quizzes, attempts]) => {
        if (canceled) return;
        const titles = new Map(quizzes.map((q) => [q.id, q.title]));
        const items = attempts
          .filter((a) => a.studentId === currentUser.uid)
          .map((a) => ({ ...a, title: a.quizTitle || titles.get(a.quizId) || "Past exam" }))
          .sort((a, b) => at(b.submittedAt) - at(a.submittedAt));
        setFailed(false);
        setData({
          quizzes: quizzes.filter((q) => q.status !== "draft"),
          items,
          stats: calculate(items),
        });
      },
      () => {
        if (!canceled) setFailed(true);
      },
    );
    return () => {
      canceled = true;
      stop();
    };
  }, [currentUser.uid, refresh]);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [active]);
  const { quizzes = [], items = [], stats } = data || {};
  const latest = new Map([...items].reverse().map((a) => [a.quizId, a]));
  const pending = quizzes.filter((q) => q.resume || !latest.has(q.id));
  const done = quizzes
    .filter((q) => latest.has(q.id))
    .map((q) => ({ ...q, attempt: latest.get(q.id) }));
  const open = pending
    .filter((q) => !q.deadline || at(q.deadline) > now)
    .sort((a, b) => Number(Boolean(b.resume)) - Number(Boolean(a.resume)) ||
      (at(a.deadline) || Infinity) - (at(b.deadline) || Infinity));
  const closed = pending.filter((q) => q.deadline && at(q.deadline) <= now);
  const pages = {
    home: <Overview {...{ open, subjects, items, stats }} />,
    tests: <ExamLibrary {...{ open, done, closed }} />,
    subjects: <Subjects items={subjects} />,
    analytics: <Progress {...{ stats, items }} />,
    goals: <Goals stats={stats} myAttempts={items} />,
    groups: <StudyGroups />,
    messages: <AskTeacher />,
  };
  return (
    <Workspace active={active} count={open.length}>
      {["messages", "groups", "subjects"].includes(active) ? (
        pages[active]
      ) : failed ? (
        <button
          onClick={() => {
            setFailed(false);
            setRefresh(refresh + 1);
          }}
        >
          <FiRefreshCw />
          Couldn’t load your dashboard. Retry
        </button>
      ) : data ? (
        pages[active]
      ) : (
        <p role="status">Loading your workspace…</p>
      )}
    </Workspace>
  );
}
