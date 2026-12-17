import { useEffect, useState } from "react";
import {
  FiArrowRight,
  FiCalendar,
  FiClock,
  FiRefreshCw,
  FiSearch,
} from "react-icons/fi";
import { examSchedule, filterExams } from "./examSchedule";
import { examGroups } from "./tasks";

const when = (ms) =>
  new Date(ms).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
const minutes = (end, now) => Math.max(1, Math.ceil((end - now) / 60000));

export default function ExamOverview({
  space,
  request,
  open,
  manage,
  preview,
}) {
  const [cycle, reload] = useState(0);
  const [response, set] = useState(null);
  const [problem, fail] = useState(null);
  const [clock, tick] = useState(() => Date.now());
  const [search, query] = useState("");
  const [state, filter] = useState("");
  const [group, switchGroup] = useState("all");
  const [roomId, choose] = useState("");
  const [review, pick] = useState(null);
  useEffect(() => {
    let active = true;
    request({ action: "examOverview", wid: space.id })
      .then((result) => {
        if (!active) return;
        const received = Date.now();
        tick(received);
        set({ ...result, cycle, received });
      })
      .catch((e) => {
        if (active) fail({ cycle, message: e.message });
      });
    return () => {
      active = false;
    };
  }, [request, space, cycle]);
  useEffect(() => {
    const handle = setInterval(() => tick(Date.now()), 10000);
    return () => clearInterval(handle);
  }, []);
  const refresh = () => {
    pick(null);
    reload((n) => n + 1);
  };
  if (problem?.cycle === cycle)
    return (
      <section>
        <p role="alert">{problem.message}</p>
        <button onClick={refresh}>Try again</button>
      </section>
    );
  if (response?.cycle !== cycle) return <p role="status">Loading exams…</p>;
  const now = response.at + Math.max(0, clock - response.received);
  const rows = examSchedule(space.rooms, response.items, now);
  const groups = examGroups(rows);
  const student = space.role === "student";
  const visible = filterExams(
    student ? groups[group] : rows,
    search,
    state,
    roomId,
  );
  const statuses = [
    ...new Set(
      (student ? groups[group] : rows).map((r) => r.state).concat(state || []),
    ),
  ];
  const selected =
    review &&
    rows.find((r) => r.cid === review.cid && r.quizId === review.quizId);
  return (
    <>
      <div className="hubRow">
        <span>
          <h2>{student ? "My exams" : "Exam schedule"}</h2>
          <p>Updated {when(response.at)} · Times shown in your time zone</p>
        </span>
        <button onClick={refresh}>
          <FiRefreshCw />
          Refresh exams
        </button>
      </div>
      {!rows.length ? (
        <section className="zero">
          <FiCalendar />
          <h2>No exams yet</h2>
          <p>
            {space.role === "student"
              ? "Your teachers’ published exams will appear here."
              : "Open a class you teach to create a quiz."}
          </p>
        </section>
      ) : (
        <>
          {student && (
            <div className="taskSwitch" role="group" aria-label="My exam views">
              {[
                ["all", "All exams"],
                ["todo", "To take"],
                ["results", "My results"],
              ].map(([key, label]) => (
                <button
                  key={key}
                  aria-pressed={group === key}
                  onClick={() => {
                    switchGroup(key);
                    filter("");
                  }}
                >
                  {label} <span>{groups[key].length}</span>
                </button>
              ))}
            </div>
          )}
          <div className="deptFilters scheduleFilters">
            <div>
              <FiSearch aria-hidden="true" />
              <input
                type="search"
                aria-label="Search exam schedule"
                placeholder="Exam, class or department"
                value={search}
                onChange={(e) => query(e.target.value)}
              />
            </div>
            {space.rooms.length > 1 && (
              <select
                aria-label="Filter exams by class"
                value={roomId}
                onChange={(e) => choose(e.target.value)}
              >
                <option value="">All classes</option>
                {space.rooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            )}
            <select
              aria-label="Filter exams by status"
              value={state}
              onChange={(e) => filter(e.target.value)}
            >
              <option value="">All statuses</option>
              {statuses.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </div>
          {!visible.length ? (
            <section className="zero">
              <p>
                {student && group === "todo" && !groups.todo.length
                  ? "No exams to start or resume right now."
                  : student && group === "results" && !groups.results.length
                    ? "Your results will appear here after submission."
                    : "No matching exams."}
              </p>
              <button
                onClick={() => {
                  query("");
                  filter("");
                  choose("");
                  switchGroup("all");
                }}
              >
                Clear filters
              </button>
            </section>
          ) : (
            <div className="hubList scheduleList">
              {visible.map((item) => (
                <ExamRow
                  key={JSON.stringify([item.cid, item.quizId])}
                  {...{ item, now, open, manage, pick }}
                  resultsOnly={student && group === "results"}
                />
              ))}
            </div>
          )}
        </>
      )}
      {selected && (
        <dialog
          aria-labelledby="schedule-review"
          ref={(node) => {
            if (node && !node.open) node.showModal();
          }}
          onCancel={() => pick(null)}
        >
          <small>{selected.room.name}</small>
          <h2 id="schedule-review">{selected.title}</h2>
          {selected.state === "Open" ? (
            <>
              <p>
                {selected.single
                  ? "One attempt. Answer review opens after the deadline."
                  : "Practice quiz. You can try again while the quiz is open."}
              </p>
              <p>
                {selected.duration} minutes
                {selected.deadline
                  ? " · Closes " + when(selected.deadline)
                  : ""}
                . The timer starts when you enter and continues if you leave.
              </p>
              {selected.deadline > now &&
                selected.deadline - now < selected.duration * 60000 && (
                  <p className="shortTime">
                    Less than the full duration remains. The exam will end at
                    the deadline.
                  </p>
                )}
              <p>
                {preview
                  ? "Camera preview is optional. Reloading the preview clears sample data."
                  : "Allow camera access for monitoring. Stay on the exam tab. Only saved answers count when time runs out."}
              </p>
              <div className="actions">
                <button onClick={() => pick(null)}>Cancel</button>
                <button
                  className="mainAction"
                  onClick={() => {
                    if (
                      selected.deadline &&
                      selected.deadline <=
                        response.at + Date.now() - response.received
                    ) {
                      refresh();
                      return;
                    }
                    pick(null);
                    open(
                      selected.room,
                      "quiz/" + encodeURIComponent(selected.quizId),
                    );
                  }}
                >
                  Start exam <FiArrowRight />
                </button>
              </div>
            </>
          ) : (
            <>
              <p>This exam is no longer open.</p>
              <button onClick={refresh}>Refresh exams</button>
            </>
          )}
        </dialog>
      )}
    </>
  );
}

export function ExamRow({ item, now, open, manage, pick, resultsOnly }) {
  const {
    room,
    state,
    role,
    quizId,
    deadline,
    endsAt,
    draft,
    submissions,
    running,
    resultId,
  } = item;
  const student = role === "student";
  const active = state === "In progress";
  const suffix = encodeURIComponent(quizId);
  return (
    <div className="hubRow">
      <div className="examInfo">
        <div className="examLine">
          <span
            className={
              "stateLabel" + (active || state === "Open" ? " available" : "")
            }
          >
            {state}
          </span>
          {room.name}
        </div>
        <b>{item.title}</b>
        <p>
          {item.single ? "Single attempt" : "Practice"} · {item.duration} min ·{" "}
          {deadline ? "Due " + when(deadline) : "No deadline"}
        </p>
        {active && (
          <p className="timeLeft">
            <FiClock /> {minutes(endsAt, now)} min left
          </p>
        )}
        {state === "Time up" && <p>Refresh to check for your result.</p>}
        {state === "Roster required" && (
          <p>Ask your teacher to add your email to the exam roster.</p>
        )}
        {!student && !draft && (
          <p>
            {running} in progress · {submissions}{" "}
            {submissions === 1 ? "submission" : "submissions"}
          </p>
        )}
      </div>
      <div className="actions">
        {student && resultId && (
          <button
            onClick={() =>
              open(room, "result?attempt=" + encodeURIComponent(resultId))
            }
          >
            View result
          </button>
        )}
        {student && state === "Open" && !resultsOnly && (
          <button className="mainAction" onClick={() => pick(item)}>
            {resultId ? "Try again" : "Review & start"}
            <FiArrowRight />
          </button>
        )}
        {student && active && !resultsOnly && (
          <button
            className="mainAction"
            onClick={() =>
              open(
                room,
                "quiz/" +
                  suffix +
                  "?resume=" +
                  encodeURIComponent(item.resumeId),
              )
            }
          >
            Resume exam <FiArrowRight />
          </button>
        )}
        {role === "teacher" && (
          <button
            onClick={() =>
              open(
                room,
                (draft ? "teacher/edit/" : "teacher/analytics/") + suffix,
              )
            }
          >
            {draft ? "Edit draft" : "View report"}
          </button>
        )}
        {role === "owner" && (
          <button onClick={() => manage(room.id)}>Manage class</button>
        )}
      </div>
    </div>
  );
}
