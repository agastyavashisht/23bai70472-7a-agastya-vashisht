import { useState } from "react";
import {
  FiSearch,
  FiArrowRight,
  FiDownload,
  FiLock,
  FiCheck,
  FiUsers,
} from "react-icons/fi";
import { exportCSV, rosterView } from "./roster";
import { filterClasses, leadName } from "./directory.js";

export function ClassFilters({ rooms, children }) {
  const [search, query] = useState("");
  const [department, choose] = useState("");
  const departments = [
    ...new Set(rooms.map((c) => c.department).filter(Boolean)),
  ].sort();
  const selected = departments.includes(department) ? department : "";
  const filtered = filterClasses(rooms, search, selected);
  return (
    <>
      {rooms.length > 1 && (
        <div className="deptFilters">
          <div>
            <FiSearch aria-hidden="true" />
            <input
              type="search"
              aria-label="Search classes or teachers"
              placeholder="Search classes or teachers"
              value={search}
              onChange={(e) => query(e.target.value)}
            />
          </div>
          {departments.length > 0 && (
            <select
              aria-label="Filter by department"
              value={selected}
              onChange={(e) => choose(e.target.value)}
            >
              <option value="">All departments</option>
              {departments.map((d) => (
                <option key={d}>{d}</option>
              ))}
            </select>
          )}
        </div>
      )}
      {filtered.length ? (
        children(filtered)
      ) : (
        <section className="zero">
          <p>
            {rooms.length
              ? "No classes match these filters."
              : "No class reports yet."}
          </p>
          {!!rooms.length && (
            <button
              onClick={() => {
                query("");
                choose("");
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

function EnrollmentCount({ room, manage }) {
  const { students, pending } = rosterView(room);
  return (
    <>
      {students.length}
      {pending.length > 0 && (
        <p>
          <button
            className="textButton"
            onClick={() => manage(room.id, "pending")}
          >
            {pending.length} waiting to join
          </button>
        </p>
      )}
    </>
  );
}

export function CollegeClasses({ space, manage, open }) {
  const rooms = space.rooms;
  const students = new Set(
    rooms.flatMap((c) =>
      c.people.filter((p) => p.role === "student").map((p) => p.id),
    ),
  ).size;
  return (
    <>
      <div className="hubStats campusSummary">
        <span>
          Classes<b>{rooms.length}</b>
        </span>
        <span>
          Enrolled students<b>{students}</b>
        </span>
        <span>
          Teaching staff<b>{space.staff.length}</b>
        </span>
        <span>
          Quiz attempts<b>{rooms.reduce((n, c) => n + c.attempts, 0)}</b>
        </span>
      </div>
      <ClassFilters rooms={rooms}>
        {(visible) => (
          <div className="campusTable">
            <table aria-label="Institution classes">
              <thead>
                <tr>
                  <th>Class / department</th>
                  <th>Lead teacher</th>
                  <th>Students</th>
                  <th>Quizzes</th>
                  <th aria-label="Class actions" />
                </tr>
              </thead>
              <tbody>
                {visible.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <button
                        className="textButton"
                        onClick={() => manage(c.id)}
                      >
                        {c.name}
                      </button>
                      <p>{c.department || "Unassigned"}</p>
                    </td>
                    <td data-name="Lead teacher">{leadName(c)}</td>
                    <td data-name="Students">
                      <EnrollmentCount room={c} manage={manage} />
                    </td>
                    <td data-name="Quizzes">{c.quizzes}</td>
                    <td>
                      <div className="actions">
                        <button onClick={() => manage(c.id)}>Manage</button>
                        {c.role && (
                          <button
                            className="mainAction"
                            onClick={() => open(c)}
                          >
                            {c.role === "teacher"
                              ? "Teach class"
                              : "Open class"}
                            <FiArrowRight />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </ClassFilters>
    </>
  );
}

export function EnrollmentSettings({ space, confirm }) {
  return (
    <>
      <h2>Who can join a class?</h2>
      <p>
        This policy applies to new enrollments across {space.name}. Current
        students keep their access.
      </p>
      <div className="hubList">
        {[true, false].map((only) => {
          const current = only === space.rosterOnly;
          const label = only
            ? "Exam roster required"
            : "Class code for practice";
          const detail = only
            ? "Students need a valid class code and a verified email on that class’s exam roster."
            : "Anyone with a verified email and a valid code can join for practice. Graded exams still require a roster match.";
          return (
            <div className="hubRow policyRow" key={label}>
              {only ? <FiLock /> : <FiUsers />}
              <span>
                <b>{label}</b>
                <p>{detail}</p>
              </span>
              {current ? (
                <strong>
                  <FiCheck />
                  Active
                </strong>
              ) : (
                <button
                  onClick={() =>
                    confirm(
                      "Change enrollment for all classes?",
                      detail + " This also applies to existing links.",
                      "enrollmentPolicy",
                      { rosterOnly: only },
                    )
                  }
                >
                  Apply policy
                </button>
              )}
            </div>
          );
        })}
      </div>
      <p>
        To close an individual class, open Manage and choose Close enrollment.
      </p>
    </>
  );
}

export function Activity({ events }) {
  const [filter, setFilter] = useState("");
  const rows = events.filter((e) =>
    [e.actor, e.action, e.detail]
      .join(" ")
      .toLowerCase()
      .includes(filter.trim().toLowerCase()),
  );
  return (
    <>
      <div className="hubRow">
        <h2>Recent activity</h2>
        <button
          disabled={!rows.length}
          onClick={() =>
            exportCSV("workspace-activity", [
              ["Time (UTC)", "Actor", "Action", "Details"],
              ...rows.map((e) => [
                new Date(e.at).toISOString(),
                e.actor,
                e.action,
                e.detail,
              ]),
            ])
          }
        >
          <FiDownload />
          Export CSV
        </button>
      </div>
      <p>
        Showing up to 30 recent workspace events. Times use your device’s time
        zone.
      </p>
      <input
        type="search"
        aria-label="Filter activity"
        placeholder="Search by person, action or class"
        value={filter}
        onChange={(e) => setFilter(e.target.value)}
      />
      <div className="hubList">
        {rows.map((e) => (
          <div key={e.id} className="hubRow">
            <span>
              <b>{e.action}</b>
              <p>
                {e.actor} · {e.detail}
              </p>
            </span>
            <p>
              {new Date(e.at).toLocaleString("en-GB", {
                dateStyle: "medium",
                timeStyle: "short",
              })}
            </p>
          </div>
        ))}
      </div>
      {!rows.length && <p>No matching activity.</p>}
    </>
  );
}
