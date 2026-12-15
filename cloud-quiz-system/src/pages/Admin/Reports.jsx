import { useState } from "react";
import { FiTrash2, FiFileText, FiFlag } from "react-icons/fi";
import { collection, doc, getDocs, writeBatch } from "firebase/firestore";
import { db } from "../../firebase/firebase";
import { at, date, useClock } from "../Student/workspaceTools";
import { Filter, Search, Identity, Metrics } from "./Elements";
import { when, stats, matches, percent, plural } from "./metrics";
import { matchesQuizFilter, quizStatus } from "../../utils/assessment";

export function Activity({ attempts }) {
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - 6 + i);
    return d;
  });
  const counts = days.map(
    (day) =>
      attempts.filter((a) => new Date(at(a.submittedAt)).toDateString() === day.toDateString()).length,
  );
  return (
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
  );
}
export function Quizzes({ quizzes, people, ask, busy }) {
  const [term, search] = useState(""),
    [filter, change] = useState("all");
  const now = useClock();
  const list = quizzes.filter((q) => {
    const user = people.get(q.createdBy);
    return (
      matches(term, q.title, q.topic, user?.name, user?.displayName, user?.email) &&
      matchesQuizFilter(q, filter, now)
    );
  });
  function remove(q) {
    ask({
      title: "Delete quiz?",
      detail:
        "This permanently removes “" +
        q.title +
        "”, including its questions and AI drafts. Existing attempt records will remain.",
      label: "Delete quiz",
      danger: true,
      message: "Quiz deleted.",
      action: async () => {
        // Delete the parent and its question sets together, or leave the quiz untouched.
        const batch = writeBatch(db);
        const children = await Promise.all(
          ["questions", "ai_drafts"].map((key) => getDocs(collection(db, "quizzes", q.id, key))),
        );
        children.forEach((snapshot) => snapshot.docs.forEach((d) => batch.delete(d.ref)));
        batch.delete(doc(db, "quizzes", q.id));
        await batch.commit();
      },
    });
  }
  return (
    <section className="paper">
      <div className="spread">
        <div className="row filters">
          <Search label="Search quiz, topic or teacher" value={term} change={search} />
          <Filter
            label="Quiz filter"
            value={filter}
            change={change}
            items={{
              all: "All quizzes",
              open: "Open",
              draft: "Drafts",
              closed: "Closed",
              ai: "AI generated",
              manual: "Manual",
            }}
          />
        </div>
        <p>
          {list.length} of {quizzes.length}
        </p>
      </div>
      {list.map((q) => (
        <div key={q.id} className="line libraryRow">
          <span className="initial">
            <FiFileText />
          </span>
          <div className="grow">
            <h3>
              {q.title} <span className={"quiz-state " + quizStatus(q, now)}>{quizStatus(q, now)}</span>
            </h3>
            <p>
              {q.topic} · {q.duration} min · {q.aiGenerated ? "AI generated" : "Manual"}
            </p>
            <p>
              {people.get(q.createdBy)?.email || "Unknown teacher"} ·{" "}
              {q.deadline ? "Deadline " + when(q.deadline) : "No deadline"}
            </p>
          </div>
          <div>
            <h3>{plural(q.attempts.length, "attempt")}</h3>
            <p>Average {stats(q.attempts).average}</p>
          </div>
          <button
            className="low"
            disabled={busy}
            aria-label={"Delete " + q.title}
            onClick={() => remove(q)}
          >
            <FiTrash2 />
          </button>
        </div>
      ))}
      {!list.length && <p className="empty">No matching quizzes.</p>}
    </section>
  );
}
export function Flagged({ flagged, people, library, params }) {
  const [term, search] = useState(""),
    [order, sort] = useState("newest");
  const [expanded, open] = useState(params.get("attempt"));
  const results = flagged.filter((a) =>
    matches(
      term,
      people.get(a.studentId)?.name,
      people.get(a.studentId)?.displayName,
      people.get(a.studentId)?.email,
      library.get(a.quizId)?.title,
      a.quizTitle,
    ),
  );
  if (order === "alerts") results.sort((a, b) => (b.activityCount || 0) - (a.activityCount || 0));
  const target = params.get("attempt");
  if (target && order === "newest")
    results.sort((a, b) => Number(b.id === target) - Number(a.id === target));
  return (
    <>
      <p>
        Review the recorded events and student comments. A flag alone does not establish misconduct.
      </p>
      <section className="paper">
        <div className="spread">
          <div className="row filters">
            <Search label="Find a student or quiz" value={term} change={search} />
            <Filter
              label="Sort attempts"
              value={order}
              change={sort}
              items={{ newest: "Newest first", alerts: "Most alerts" }}
            />
          </div>
          <p>{plural(results.length, "attempt")}</p>
        </div>
        {results.map((a) => {
          const student = people.get(a.studentId);
          const show = expanded === a.id;
          return (
            <div className="incident" key={a.id}>
              <button
                aria-expanded={show}
                className="incidentTitle"
                onClick={() => open(show ? null : a.id)}
              >
                <FiFlag />
                <div className="grow">
                  <h3>{student?.email || a.studentId || "Unknown student"}</h3>
                  <p>
                    {a.quizTitle || library.get(a.quizId)?.title || "Unavailable quiz"} ·{" "}
                    {when(a.submittedAt)}
                  </p>
                </div>
                <span className="status attention">{plural(a.activityCount || 0, "alert")}</span>
                <strong>
                  {a.score}/{a.total}
                </strong>
                <span>{show ? "−" : "+"}</span>
              </button>
              {show && (
                <section className="evidence stack">
                  <div className="spread">
                    <h3>Attempt details</h3>
                    <p>Score {stats([a]).average}</p>
                  </div>
                  <div>
                    <small>Monitoring events · {a.aiDetections?.length || 0}</small>
                    {a.aiDetections?.map((d, i) => (
                      <div className="event" key={i}>
                        <time>{when(d.timestamp)}</time>
                        <span>{d.reasons?.join(", ") || "Event recorded"}</span>
                      </div>
                    ))}
                    {!a.aiDetections?.length && <p>No event details recorded.</p>}
                  </div>
                  <div>
                    <small>Reported questions · {a.reportedQuestions?.length || 0}</small>
                    {a.reportedQuestions?.map((r, i) => (
                      <div key={i}>
                        <h3>{r.questionText}</h3>
                        <p>{r.reason}</p>
                      </div>
                    ))}
                  </div>
                  {a.comments?.map((c, i) => (
                    <div key={i}>
                      <small>Student comment</small>
                      <h3>{c.questionText}</h3>
                      <p>{c.comment}</p>
                    </div>
                  ))}
                </section>
              )}
            </div>
          );
        })}
        {!results.length && (
          <p className="empty">{flagged.length ? "No matching attempts." : "No flagged attempts."}</p>
        )}
      </section>
    </>
  );
}
function Breakdown({ title, items, total }) {
  return (
    <section className="paper stack">
      <h2>{title}</h2>
      {items.map(([label, n]) => (
        <div key={label}>
          <div className="spread">
            <h3>{label}</h3>
            <p>
              {n} · {percent(total ? (100 * n) / total : 0)}
            </p>
          </div>
          <div className="track">
            <span style={{ width: (total ? (100 * n) / total : 0) + "%" }} />
          </div>
        </div>
      ))}
    </section>
  );
}
export function Analytics({ users, teachers, quizzes, attempts, flagged }) {
  const { scores, average, pass } = stats(attempts);
  const bands = [
    [90, 101, "90–100%"],
    [70, 90, "70–89%"],
    [50, 70, "50–69%"],
    [0, 50, "Below 50%"],
  ];
  const ai = quizzes.filter((q) => q.aiGenerated).length;
  return (
    <>
      <Metrics
        items={[
          ["Attempts", attempts.length],
          ["Average score", average],
          ["Pass rate", pass],
          ["Flagged", flagged.length, "flagged"],
        ]}
      />
      <div className="columns">
        <Breakdown
          title="Score distribution"
          items={bands.map(([min, max, label]) => [
            label,
            scores.filter((v) => v >= min && v < max).length,
          ])}
          total={scores.length}
        />
        <Activity attempts={attempts} />
        <Breakdown
          title="Users by role"
          items={["Student", "Teacher", "Admin"].map((role) => [
            role + "s",
            users.filter((u) => u.role === role.toLowerCase()).length,
          ])}
          total={users.length}
        />
        <section className="paper">
          <h2>Quiz statistics</h2>
          {[
            ["All quizzes", quizzes.length],
            ["AI generated", ai],
            ["Manual", quizzes.length - ai],
            ["With deadlines", quizzes.filter((q) => q.deadline).length],
          ].map(([label, n]) => (
            <div className="spread line" key={label}>
              <p>{label}</p>
              <strong>{n}</strong>
            </div>
          ))}
        </section>
      </div>
      <section className="paper">
        <div className="spread">
          <h2>Teacher activity</h2>
          <p>Pass mark 50% · {plural(scores.length, "scored attempt")}</p>
        </div>
        {[...teachers]
          .sort((a, b) => b.results.length - a.results.length)
          .map((t) => (
            <div className="line" key={t.id}>
              <Identity
                user={t}
                detail={
                  plural(t.items.length, "quiz", "quizzes") +
                  " · " +
                  t.items.filter((q) => q.aiGenerated).length +
                  " AI generated"
                }
              />
              <div>
                <h3>{plural(t.results.length, "attempt")}</h3>
                <p>Average {stats(t.results).average}</p>
              </div>
            </div>
          ))}
        {!teachers.length && <p>No teachers yet.</p>}
      </section>
    </>
  );
}
