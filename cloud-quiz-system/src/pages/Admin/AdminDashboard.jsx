import { useContext, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  FiGrid,
  FiUsers,
  FiFileText,
  FiFlag,
  FiRadio,
  FiUserPlus,
  FiBarChart2,
  FiArrowRight,
  FiRefreshCw,
  FiCheck,
  FiKey,
  FiArrowUpRight,
} from "react-icons/fi";
import { collection, getDocs, onSnapshot, query, orderBy } from "firebase/firestore";
import { db } from "../../firebase/firebase";
import { ToastContext } from "../../context/ToastContext";
import { AuthContext } from "../../context/AuthContext";
import { readAdminShortcut, observeAdminShortcut, updateAdminShortcut } from "../Auth/adminShortcut";
import { Mascot } from "../../components/CloudGuide";
import Workspace from "../Student/Workspace";
import { at, date } from "../Student/workspaceTools";
import { Directory, TeacherForm } from "./Accounts";
import { changeProfiles } from "./changeProfiles";
import { Analytics, Quizzes, Flagged, Activity } from "./Reports";
import { Announcements, Notice } from "./Announcements";
import { Identity, Metrics } from "./Elements";
import { stamp, stats, plural } from "./metrics";
import "../../styles/admin.css";

const menu = {
  home: ["Overview", FiGrid],
  users: ["Users", FiUsers],
  create: ["Invite teacher", FiUserPlus],
  quizzes: ["Quizzes", FiFileText],
  flagged: ["Flagged attempts", FiFlag],
  analytics: ["Analytics", FiBarChart2],
  announcements: ["Announcements", FiRadio],
};
const rows = (snap) => snap.docs.map((d) => ({ ...d.data(), id: d.id }));
const newest = (a, b) => at(b.createdAt) - at(a.createdAt);
function summarize([users, quizzes, attempts]) {
  const pending = users.filter((u) => !u.approved && ["student", "teacher"].includes(u.role));
  const flagged = attempts
    .filter((a) => a.suspiciousActivity)
    .sort((a, b) => at(b.submittedAt) - at(a.submittedAt));
  const people = new Map(users.map((u) => [u.id, u]));
  const library = new Map(quizzes.map((q) => [q.id, { ...q, attempts: [] }]));
  for (const a of attempts) library.get(a.quizId)?.attempts.push(a);
  const teachers = users
    .filter((u) => u.role === "teacher")
    .map((t) => {
      const items = [...library.values()].filter((q) => q.createdBy === t.id);
      return { ...t, items, results: items.flatMap((q) => q.attempts) };
    });
  return {
    users: users.sort(newest),
    quizzes: [...library.values()].sort(newest),
    attempts,
    people,
    library,
    pending,
    teachers,
    flagged,
    updated: Date.now(),
  };
}
function AdminShortcut({ ask, busy }) {
  const session = useContext(AuthContext);
  const saved = useSyncExternalStore(observeAdminShortcut, readAdminShortcut);
  if (!session.currentUser?.emailVerified || !session.approved || session.role !== "admin") return null;
  const enabled = saved === session.currentUser.email;
  function configure() {
    ask({
      title: enabled ? "Remove the admin shortcut?" : "Use admin as your sign-in ID?",
      detail: enabled
        ? "This browser will forget your email. You can still sign in with Google or your full email address."
        : "On this browser, type admin and your EdCue password to sign in. Your email stays saved here after sign-out. Only enable this on a private device." +
          (saved ? " This will replace the current shortcut." : ""),
      label: enabled ? "Remove shortcut" : "Enable shortcut",
      message: enabled ? "Shortcut removed." : "Use admin as your sign-in ID on this browser.",
      reload: false,
      action: () => updateAdminShortcut(enabled ? null : session),
    });
  }
  return (
    <button type="button" disabled={busy} onClick={configure}>
      <FiKey /> {enabled ? "Admin shortcut on" : "Admin shortcut"}
    </button>
  );
}

export default function AdminDashboard() {
  const [params] = useSearchParams();
  const tab = params.get("tab");
  const active = Object.hasOwn(menu, tab) ? tab : "home";
  const { error, success } = useContext(ToastContext);
  const [data, setData] = useState(null);
  const [revision, retry] = useState(0);
  const [notices, setNotices] = useState(null);
  const [loading, setLoading] = useState(true);
  const [failure, fail] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirm, ask] = useState(null);
  const lock = useRef(false);
  const request = useRef(0);
  async function refresh() {
    const seq = ++request.current;
    setLoading(true);
    try {
      const result = await Promise.all(
        ["users", "quizzes", "attempts"].map(async (name) => rows(await getDocs(collection(db, name)))),
      );
      if (seq === request.current) {
        setData(summarize(result));
        fail(false);
      }
    } catch {
      if (seq === request.current) fail(true);
    } finally {
      if (seq === request.current) setLoading(false);
    }
  }
  useEffect(() => {
    refresh();
    const currentRequest = request;
    return () => {
      currentRequest.current += 1;
    };
  }, []);
  useEffect(() => {
    const unsub = onSnapshot(
      query(collection(db, "announcements"), orderBy("createdAt", "desc")),
      (s) => setNotices(rows(s)),
      () => setNotices(false),
    );
    return unsub;
  }, [revision]);
  async function run(action, message, reload = true) {
    if (lock.current) return false;
    lock.current = true;
    setBusy(true);
    try {
      await action();
      ask(null);
      if (reload) await refresh();
      success(message, 2300);
      return true;
    } catch (e) {
      ask(null);
      error(e.message || "Could not save this change. Please try again.", 5000);
      return false;
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  const settings = { ...data, busy: busy || loading || failure, ask, notices };
  const sections = {
    home: Overview,
    users: Directory,
    create: TeacherForm,
    quizzes: Quizzes,
    flagged: Flagged,
    analytics: Analytics,
    announcements: Announcements,
  };
  const Page = sections[active];
  return (
    <Workspace
      role="Admin"
      home="/admin"
      active={active}
      menu={menu}
      groupLabels={{ users: "People", quizzes: "Assessment", announcements: "Updates" }}
      badges={{ users: data?.pending.length, flagged: data?.flagged.length }}
    >
      {(dark) => (
        <>
          <div className="spread sync">
            <p>
              {loading
                ? "Updating records…"
                : failure
                  ? "Update failed. Check your connection and permissions."
                  : "Updated " +
                    date(data.updated, { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
            </p>
            <div className="row">
              {active === "home" && import.meta.env.MODE !== "demo" && (
                <AdminShortcut ask={ask} busy={busy} />
              )}
              <button
                disabled={loading || busy}
                onClick={() => {
                  if (notices === false) {
                    setNotices(null);
                    retry((n) => n + 1);
                  }
                  refresh();
                }}
              >
                <FiRefreshCw />
                Refresh
              </button>
            </div>
          </div>
          {data ? (
            <Page key={params.toString()} {...settings} dark={dark} params={params} />
          ) : (
            <p role="status" className="paper empty">
              {failure ? "Records unavailable. Refresh to try again." : "Loading the admin panel…"}
            </p>
          )}
          {confirm && (
            <dialog
              className="review"
              aria-labelledby="confirm-title"
              ref={(el) => {
                if (el && !el.open) el.showModal();
              }}
              onCancel={(e) => {
                e.preventDefault();
                if (!busy) ask(null);
              }}
            >
              <h2 id="confirm-title">{confirm.title}</h2>
              <p>{confirm.detail}</p>
              <div className="spread">
                <button disabled={busy} onClick={() => ask(null)}>
                  Cancel
                </button>
                <button
                  disabled={busy}
                  className={confirm.danger ? "solid danger" : "solid"}
                  onClick={() => run(confirm.action, confirm.message, confirm.reload)}
                >
                  {busy ? "Saving…" : confirm.label}
                </button>
              </div>
            </dialog>
          )}
        </>
      )}
    </Workspace>
  );
}
function Overview({
  users,
  quizzes,
  attempts,
  teachers,
  pending,
  flagged,
  library,
  people,
  notices,
  ask,
  busy,
  dark,
}) {
  const [paused, pause] = useState(false);
  const students = pending.filter((u) => u.role === "student");
  return (
    <>
      <section className="next">
        <div>
          <small>Administration</small>
          <h2>
            {pending.length
              ? plural(pending.length, "account") + " awaiting approval"
              : "All approvals up to date"}
          </h2>
          <div className="requests">
            {pending.length ? (
              <>
                {students.length > 0 && (
                  <Link to="/admin?tab=users&status=pending&role=student">
                    {plural(students.length, "student")} <FiArrowUpRight />
                  </Link>
                )}
                {pending.length > students.length && (
                  <Link to="/admin?tab=users&status=pending&role=teacher">
                    {plural(pending.length - students.length, "teacher")} <FiArrowUpRight />
                  </Link>
                )}
              </>
            ) : (
              <p>New requests will appear here.</p>
            )}
          </div>
          <div className="row">
            <Link
              className="solid"
              to={pending.length ? "/admin?tab=users&status=pending" : "/admin?tab=users"}
            >
              {pending.length ? "Review requests" : "Manage users"} <FiArrowRight />
            </Link>
            <Link className="outline" to="/admin?tab=create">
              <FiUserPlus />
              Invite teacher
            </Link>
          </div>
        </div>
        <button
          className="buddy"
          aria-label={paused ? "Resume animation" : "Pause animation"}
          onClick={() => pause(!paused)}
        >
          <Mascot cover={false} joy={!pending.length} paused={paused} light={!dark} />
        </button>
      </section>
      <Metrics
        items={[
          ["Users", users.length, "users"],
          ["Quizzes", quizzes.length, "quizzes"],
          ["Attempts", attempts.length, "analytics"],
          ["Pass rate", stats(attempts).pass, "analytics"],
        ]}
      />
      <div className="columns">
        <section className="paper">
          <div className="spread">
            <h2>Recent registrations</h2>
            <Link to="/admin?tab=users">
              All users <FiArrowRight />
            </Link>
          </div>
          {users.slice(0, 6).map((u) => (
            <div className="line" key={u.id}>
              <Identity user={u} detail={(u.role || "User") + " · " + stamp(u.createdAt)} />
              {u.approved || u.role === "admin" ? (
                <span className="status">
                  <FiCheck />
                  Approved
                </span>
              ) : (
                <button
                  disabled={busy}
                  className="outline"
                  onClick={() => ask(changeProfiles([u], "approve"))}
                >
                  Approve
                </button>
              )}
            </div>
          ))}
          {!users.length && <p>No registrations yet.</p>}
        </section>
        <div className="stack">
          <section className="paper">
            <div className="spread">
              <h2>
                Flagged attempts <span className="count">{flagged.length}</span>
              </h2>
              <Link to="/admin?tab=flagged">
                Review <FiArrowRight />
              </Link>
            </div>
            {flagged.slice(0, 3).map((a) => (
              <Link
                className="alertRow"
                key={a.id}
                to={"/admin?tab=flagged&attempt=" + encodeURIComponent(a.id)}
              >
                <FiFlag />
                <div className="grow">
                  <h3>{library.get(a.quizId)?.title || "Unavailable quiz"}</h3>
                  <p>
                    {people.get(a.studentId)?.name ||
                      people.get(a.studentId)?.email ||
                      "Unknown student"}
                  </p>
                </div>
                <span>{plural(a.activityCount ?? 0, "alert")}</span>
                <FiArrowUpRight />
              </Link>
            ))}
            {!flagged.length && <p>No flagged attempts.</p>}
          </section>
          <Activity attempts={attempts} />
        </div>
      </div>
      <div className="columns">
        <section className="paper">
          <div className="spread">
            <h2>Teaching activity</h2>
            <Link to="/admin?tab=analytics">
              Analytics <FiArrowRight />
            </Link>
          </div>
          {[...teachers]
            .sort((a, b) => b.items.length - a.items.length)
            .slice(0, 4)
            .map((t) => (
              <div className="line" key={t.id}>
                <Identity user={t} detail={plural(t.items.length, "quiz", "quizzes")} />
                <p>{plural(t.results.length, "attempt")}</p>
              </div>
            ))}
          {!teachers.length && <p>No teachers yet.</p>}
        </section>
        <section className="paper">
          <div className="spread">
            <h2>Announcements</h2>
            <Link to="/admin?tab=announcements">
              Manage <FiArrowRight />
            </Link>
          </div>
          <Notice items={notices && notices.slice(0, 2)} />
        </section>
      </div>
    </>
  );
}
