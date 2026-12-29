import { useState, useContext, useEffect, useRef } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { FiArrowRight, FiEdit2, FiFileText, FiBarChart2, FiSend, FiClock } from "react-icons/fi";
import {
  collection,
  query,
  where,
  onSnapshot,
  addDoc,
  serverTimestamp,
  doc,
  writeBatch,
} from "firebase/firestore";
import { db } from "../../firebase/firebase";
import {
  getAllQuizzes,
  getAttemptsByTeacher,
  deleteAllQuizzesByTeacher,
} from "../../services/quizService";
import { getAllUsers } from "../../services/userService";
import { AuthContext } from "../../context/AuthContext";
import { ToastContext } from "../../context/ToastContext";
import { Mascot } from "../../components/CloudGuide";
import { at, date, useClock } from "../Student/workspaceTools";
import { matchesQuizFilter, quizStatus } from "../../utils/assessment";
import Desk, { Actions, Metrics, Switches } from "./Desk";
import SubjectManager from "./SubjectManager";
import EditQuiz from "./EditQuiz";

const when = (d) => date(d, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export default function TeacherDashboard() {
  const [params] = useSearchParams();
  const tab = params.get("tab");
  const active = ["subjects", "quizzes", "messages", "create"].includes(tab) ? tab : "home";
  const { currentUser: user } = useContext(AuthContext);
  const { error, success } = useContext(ToastContext);
  const [data, setData] = useState(null);
  const [chat, setChat] = useState([]);
  const [removing, setRemoving] = useState(false);
  const listing = active === "home" || active === "quizzes";
  useEffect(() => {
    if (!listing) return;
    let live = true;
    getAllQuizzes()
      .then(async (all) => [all, await getAttemptsByTeacher(user.uid, all)])
      .then(([all, attempts]) => {
        if (live)
          setData({
            quizzes: all
              .filter((q) => q.createdBy === user.uid)
              .sort((a, b) => at(b.createdAt) - at(a.createdAt)),
            attempts,
          });
      })
      .catch(() => {
        if (live) setData({ failed: true });
      });
    return () => {
      live = false;
    };
  }, [listing, user.uid]);
  useEffect(
    () =>
      onSnapshot(
        query(collection(db, "messages"), where("participants", "array-contains", user.uid)),
        (snap) => {
          setChat(
            snap.docs
              .map((d) => ({ ...d.data(), id: d.id }))
              .sort((a, b) => (at(a.timestamp) || Infinity) - (at(b.timestamp) || Infinity)),
          );
        },
        () => error("Could not load messages."),
      ),
    [user.uid, error],
  );
  const { quizzes = [], attempts = [] } = data || {};
  const flagged = attempts.filter((a) => a.suspiciousActivity).length;
  const latest = new Map();
  chat.forEach((m, i) =>
    latest.set(m.senderId === user.uid ? m.receiverId : m.senderId, { ...m, position: i }),
  );
  const incoming = [...latest.values()].filter((m) => m.receiverId === user.uid && !m.read);
  async function clear() {
    if (
      !window.confirm(
        "Delete all " + quizzes.length + " quizzes and their questions? This cannot be undone.",
      )
    )
      return;
    setRemoving(true);
    try {
      await deleteAllQuizzesByTeacher(user.uid);
      setData({ quizzes: [], attempts: [] });
      success("Quizzes deleted.");
    } catch (e) {
      error(e.message);
    } finally {
      setRemoving(false);
    }
  }
  if (active === "create") return <EditQuiz />;
  return (
    <Desk active={active} badges={{ messages: incoming.length, reports: flagged }}>
      {(dark) =>
        active === "subjects" ? (
          <SubjectManager />
        ) : active === "messages" ? (
          <Inbox latest={latest} chat={chat} uid={user.uid} />
        ) : !data ? (
          <p role="status">Loading quizzes…</p>
        ) : data.failed ? (
          <p role="alert">Could not load quizzes. Refresh to try again.</p>
        ) : active === "quizzes" ? (
          <Library {...data} clear={clear} removing={removing} />
        ) : (
          <Overview
            {...data}
            dark={dark}
            flagged={flagged}
            name={user.displayName || user.email?.split("@")[0] || "Teacher"}
          />
        )
      }
    </Desk>
  );
}

function Overview({ quizzes, attempts, dark, flagged, name }) {
  const now = useClock();
  const [paused, pause] = useState(() => matchMedia("(prefers-reduced-motion: reduce)").matches);
  const due = quizzes
    .filter((q) => q.deadline && quizStatus(q, now) === "open")
    .sort((a, b) => at(a.deadline) - at(b.deadline));
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - 6 + i);
    return d;
  });
  const counts = days.map(
    (d) =>
      attempts.filter((a) => new Date(at(a.submittedAt)).toDateString() === d.toDateString()).length,
  );
  return (
    <>
      <section className="next">
        <div>
          <small>Teacher workspace</small>
          <h2>Welcome back, {name}.</h2>
          <div className="details">
            <span>
              <FiClock />
              {due.length ? due[0].title + " closes " + when(due[0].deadline) : "No upcoming deadlines"}
            </span>
          </div>
          <Actions />
        </div>
        <button
          className="buddy"
          aria-label={paused ? "Resume animation" : "Pause animation"}
          onClick={() => pause(!paused)}
        >
          <Mascot cover={false} joy={false} paused={paused} light={!dark} />
        </button>
      </section>
      <Metrics
        items={[
          ["Quizzes", quizzes.length, "/teacher?tab=quizzes"],
          [
            "AI generated",
            quizzes.filter((q) => q.aiGenerated).length,
            "/teacher?tab=quizzes&filter=ai",
          ],
          ["Attempts", attempts.length, "/teacher/reports"],
          ["Flagged attempts", flagged, "/teacher/reports?flagged=1"],
        ]}
      />
      <div className="columns">
        <section className="paper">
          <div className="spread">
            <h2>Recent quizzes</h2>
            <Link to="/teacher?tab=quizzes">
              View all <FiArrowRight />
            </Link>
          </div>
          <QuizRows quizzes={quizzes.slice(0, 5)} attempts={attempts} />
        </section>
        <div className="stack">
          <section className="paper">
            <div className="spread">
              <h2>Submissions</h2>
              <p>Last 7 days</p>
            </div>
            <div className="bars">
              {days.map((d, i) => (
                <div key={i} title={date(d)}>
                  <span style={{ height: (100 * counts[i]) / Math.max(1, ...counts) + "%" }}>
                    <b>{counts[i]}</b>
                  </span>
                  <small>{date(d, { weekday: "short" })}</small>
                </div>
              ))}
            </div>
          </section>
          <section className="paper">
            <h2>Upcoming deadlines</h2>
            {due.slice(0, 3).map((q) => (
              <div className="line" key={q.id}>
                <div className="initial">
                  <div>
                    {date(q.deadline, { month: "short" })}
                    <strong>{date(q.deadline, { day: "numeric" })}</strong>
                  </div>
                </div>
                <div className="grow">
                  <h3>{q.title}</h3>
                  <p>{date(q.deadline, { weekday: "long", hour: "2-digit", minute: "2-digit" })}</p>
                </div>
                <Link to={"/teacher/edit/" + q.id} aria-label={"Edit deadline for " + q.title}>
                  <FiEdit2 />
                </Link>
              </div>
            ))}
            {!due.length && <p>No deadlines scheduled.</p>}
          </section>
        </div>
      </div>
    </>
  );
}
function QuizRows({ quizzes, attempts, full }) {
  const now = useClock();
  if (!quizzes.length) return <p className="empty">No quizzes to show.</p>;
  const counts = new Map();
  for (const { quizId } of attempts) counts.set(quizId, (counts.get(quizId) || 0) + 1);
  return quizzes.map((q) => {
    const n = counts.get(q.id) || 0;
    return (
      <div className="line quizrow" key={q.id}>
        <div className="initial">
          <FiFileText />
        </div>
        <div className="grow">
          <h3>
            {q.title} <span className={"quiz-state " + quizStatus(q, now)}>{quizStatus(q, now)}</span>
          </h3>
          <p>
            {q.topic} · {q.duration} min · {n} {n === 1 ? "attempt" : "attempts"}
          </p>
          {full && (
            <p>
              {q.aiGenerated ? "AI generated" : "Manual"} ·{" "}
              {q.deadline ? "Deadline " + when(q.deadline) : "No deadline"}
            </p>
          )}
        </div>
        <div className="row">
          <Link to={"/teacher/edit/" + q.id}>
            <FiEdit2 />
            Edit
          </Link>
          <Link to={"/teacher/analytics/" + q.id}>
            <FiBarChart2 />
            Results
          </Link>
        </div>
      </div>
    );
  });
}
function Library({ quizzes, attempts, clear, removing }) {
  const now = useClock();
  const [params, setParams] = useSearchParams();
  const filter = ["open", "draft", "closed", "ai", "manual"].includes(params.get("filter"))
    ? params.get("filter")
    : "all";
  const [term, search] = useState("");
  const items = quizzes.filter(
    (q) =>
      (q.title + " " + q.topic).toLowerCase().includes(term.trim().toLowerCase()) &&
      matchesQuizFilter(q, filter, now),
  );
  return (
    <>
      <div className="spread">
        <input
          type="search"
          aria-label="Search quizzes"
          placeholder="Search by title or topic"
          value={term}
          onChange={(e) => search(e.target.value)}
        />
        <Actions />
      </div>
      <section className="paper">
        <div className="spread">
          <Switches
            items={[
              ["all", "All quizzes"],
              ["open", "Open"],
              ["draft", "Drafts"],
              ["closed", "Closed"],
              ["ai", "AI generated"],
              ["manual", "Manual"],
            ]}
            value={filter}
            onChange={(filter) => setParams({ tab: "quizzes", filter })}
          />
          <p>
            {items.length} of {quizzes.length}
          </p>
        </div>
        <QuizRows full quizzes={items} attempts={attempts} />
      </section>
      {quizzes.length > 0 && (
        <details>
          <summary>Manage library</summary>
          <button className="low" disabled={removing} onClick={clear}>
            Delete all {quizzes.length} quizzes
          </button>
        </details>
      )}
    </>
  );
}
function Inbox({ latest, chat, uid }) {
  const [people, set] = useState([]);
  const [id, select] = useState("");
  const [term, search] = useState("");
  const [text, write] = useState("");
  const [busy, sending] = useState(false);
  const box = useRef();
  const { error } = useContext(ToastContext);
  useEffect(() => {
    getAllUsers("student")
      .then(set)
      .catch(() => error("Could not load students."));
  }, [error]);
  const students = people
    .filter((p) => p.role === "student" || latest.has(p.id))
    .sort((a, b) => (latest.get(b.id)?.position ?? -1) - (latest.get(a.id)?.position ?? -1));
  const first = students[0]?.id;
  useEffect(() => {
    if (!id && first) select(first);
  }, [id, first]);
  const student = students.find((s) => s.id === id);
  const thread = chat.filter((m) => m.participants.includes(student?.id));
  useEffect(() => {
    if (box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [student?.id, chat]);
  useEffect(() => {
    if (!student) return;
    const unread = chat
      .filter((m) => m.receiverId === uid && m.senderId === student.id && !m.read)
      .slice(0, 100);
    if (!unread.length) return;
    const batch = writeBatch(db.firestore || db);
    for (const m of unread) batch.update(doc(db, "messages", m.id), { read: true });
    batch.commit().catch(() => error("Could not mark messages as read."));
  }, [student, uid, chat, error]);
  async function send(e) {
    e.preventDefault();
    if (!text.trim() || busy) return;
    sending(true);
    try {
      await addDoc(collection(db, "messages"), {
        text: text.trim(),
        senderId: uid,
        receiverId: student.id,
        participants: [uid, student.id],
        timestamp: serverTimestamp(),
        read: false,
      });
      write("");
    } catch {
      error("Could not send your reply.");
    } finally {
      sending(false);
    }
  }
  return (
    <div className="inbox">
      <section className="paper">
        <h2>Students</h2>
        <input
          aria-label="Find student"
          type="search"
          placeholder="Find a student"
          value={term}
          onChange={(e) => search(e.target.value)}
        />
        {students
          .filter((p) => (p.email + " " + p.displayName).toLowerCase().includes(term.toLowerCase()))
          .map((p) => (
            <button
              key={p.id}
              className="person"
              disabled={busy}
              aria-pressed={p.id === student?.id}
              onClick={() => {
                if (p.id === id) return;
                select(p.id);
                write("");
              }}
            >
              <span className="initial">{(p.displayName || p.email || "S")[0]}</span>
              <div>
                {p.displayName || p.email}
                {latest.get(p.id)?.receiverId === uid && !latest.get(p.id)?.read && (
                  <small>Needs reply</small>
                )}
              </div>
            </button>
          ))}
      </section>
      <section className="paper">
        {student ? (
          <>
            <h2>{student.displayName || student.email}</h2>
            <div ref={box} className="conversation" aria-live="polite">
              {!thread.length && <p>Start a conversation with this student.</p>}
              {thread.map((m) => (
                <div className={m.senderId === uid ? "mine" : "bubble"} key={m.id}>
                  {m.text}
                  <br />
                  <time>{m.timestamp ? when(m.timestamp) : "Sending…"}</time>
                </div>
              ))}
            </div>
            <form className="compose" onSubmit={send}>
              <input
                aria-label="Message"
                disabled={busy}
                maxLength={4000}
                value={text}
                placeholder="Write a reply…"
                onChange={(e) => write(e.target.value)}
              />
              <button className="solid" disabled={busy || !text.trim()}>
                <FiSend />
                Send
              </button>
            </form>
          </>
        ) : (
          <p>Select a student to view messages.</p>
        )}
      </section>
    </div>
  );
}
