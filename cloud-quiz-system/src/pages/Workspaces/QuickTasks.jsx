import { useState } from "react";
import { FiArrowRight, FiEdit3, FiSearch, FiBookOpen } from "react-icons/fi";
import { reviewQueue, teachingRooms } from "./tasks";

const roleName = {
  owner: "Institute owner",
  teacher: "Teacher",
  student: "Student",
};

export function HomeSpaces({ data, select }) {
  return (
    <>
      {data.platform && (
        <button onClick={() => select("platform")}>
          Review institutions ·{" "}
          {reviewQueue(data.platform, "", "pending").length} pending{" "}
          <FiArrowRight />
        </button>
      )}
      <div className="hubList">
        {data.spaces.map((space) => {
          const active = space.state === "active";
          const count = space.rooms.length;
          const independent =
            space.kind === "personal" && space.role === "owner";
          return (
            <div className="hubRow" key={space.id}>
              <span>
                <b>{space.name}</b>
                <p>
                  {independent ? "Independent teacher" : roleName[space.role]} ·{" "}
                  {active
                    ? count + (count === 1 ? " class" : " classes")
                    : space.state}
                </p>
              </span>
              <div className="actions">
                {active && count > 0 && (
                  <button onClick={() => select(space.id, "", "exams")}>
                    Exams
                  </button>
                )}
                <button onClick={() => select(space.id, "", "classes")}>
                  {active ? "Classes" : "View status"} <FiArrowRight />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}

export function QuizStart({ space, current, open, close }) {
  const rooms = teachingRooms(space);
  const [id, choose] = useState(
    current?.id || (rooms.length === 1 ? rooms[0].id : ""),
  );
  const room = rooms.find((c) => c.id === id);
  function start(path) {
    if (!room) return;
    close();
    open(room, path);
  }
  return (
    <div className="quizStart">
      <label>
        Class
        <select value={room?.id || ""} onChange={(e) => choose(e.target.value)}>
          <option value="" disabled>
            Choose a class you teach
          </option>
          {rooms.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
              {c.department && " · " + c.department}
            </option>
          ))}
        </select>
      </label>
      <div className="choices hubList">
        <button disabled={!room} onClick={() => start("teacher?tab=create")}>
          <FiEdit3 />
          <span>
            <b>Write questions</b>
            <p>Start with a blank quiz.</p>
          </span>
          <FiArrowRight />
        </button>
        <button disabled={!room} onClick={() => start("teacher/ai-generator")}>
          <FiBookOpen />
          <span>
            <b>Generate from syllabus</b>
            <p>Review AI suggestions before publishing.</p>
          </span>
          <FiArrowRight />
        </button>
      </div>
    </div>
  );
}

export function ReviewQueue({ entries, children }) {
  const [term, search] = useState("");
  const [state, filter] = useState("");
  const visible = reviewQueue(entries, term, state);
  const pending = entries.filter(
    (s) => s.kind === "institute" && s.state === "pending",
  ).length;
  return (
    <>
      <div className="hubRow">
        <h2>Institutions</h2>
        <button
          aria-pressed={state === "pending"}
          onClick={() => filter(state === "pending" ? "" : "pending")}
        >
          Awaiting review · {pending}
        </button>
      </div>
      <div className="deptFilters scheduleFilters">
        <div>
          <FiSearch aria-hidden="true" />
          <input
            type="search"
            aria-label="Search institutions"
            placeholder="Institution or owner email"
            value={term}
            onChange={(e) => search(e.target.value)}
          />
        </div>
        <select
          aria-label="Filter institutions by status"
          value={state}
          onChange={(e) => filter(e.target.value)}
        >
          <option value="">All statuses</option>
          <option value="pending">Awaiting review</option>
          <option value="active">Active</option>
          <option value="suspended">Suspended</option>
          <option value="declined">Declined</option>
        </select>
      </div>
      {visible.length ? (
        <div className="hubList">{visible.map(children)}</div>
      ) : (
        <section className="zero">
          <p>
            {state === "pending" && !term
              ? "No requests awaiting review."
              : "No matching institutions."}
          </p>
          {(state || term) && (
            <button
              onClick={() => {
                filter("");
                search("");
              }}
            >
              Clear filters
            </button>
          )}
        </section>
      )}
    </>
  );
}
