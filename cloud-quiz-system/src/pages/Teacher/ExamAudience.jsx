import { useState } from "react";

export default function ExamAudience({ value, change, retry, busy, showConfirmation }) {
  const [search, filter] = useState("");
  if (!value) return <p role="status">Loading students…</p>;
  if (value.error) return (
    <div role="alert">
      <p>{value.error}</p>
      <button type="button" onClick={retry}>Retry</button>
    </div>
  );
  const { students, mode, selected } = value;
  const approved = students.filter((p) => p.eligible);
  const term = search.trim().toLowerCase();
  const visible = approved.filter((p) =>
    (p.name + " " + p.email).toLowerCase().includes(term),
  );
  const count = mode === "all" ? approved.length : selected.length;
  const update = (fields) => change({ ...value, ...fields, confirmed: false });
  return (
    <fieldset className="examAudience" disabled={busy}>
      <legend>Who can take this exam?</legend>
      <label>
        <input type="radio" name="audience" checked={mode === "all"}
          onChange={() => update({ mode: "all" })} />
        All approved students in this class
      </label>
      <label>
        <input type="radio" name="audience" checked={mode === "selected"}
          onChange={() => update({ mode: "selected" })} />
        Selected students
      </label>
      {mode === "selected" && approved.length > 0 && (
        <>
          <input type="search" placeholder="Search by name or email"
            aria-label="Search approved students" value={search}
            onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }}
            onChange={(e) => filter(e.target.value)} />
          <div className="candidateList">
            {visible.map((p) => (
              <label key={p.id}>
                <input type="checkbox" checked={selected.includes(p.id)}
                  onChange={(e) => update({
                    selected: e.target.checked
                      ? [...selected, p.id] : selected.filter((id) => id !== p.id),
                  })} />
                <span>{p.name}<span className="quiet">{p.email}</span></span>
              </label>
            ))}
            {!visible.length && <p>No matching students.</p>}
          </div>
        </>
      )}
      <p aria-live="polite">
        {count} of {students.length} students can take this exam.
        {mode === "all" && " Students you approve later will also be included."}
      </p>
      {(!approved.length || approved.length < students.length) && (
        <p>Approve students in the class student list before assigning graded exams.</p>
      )}
      {showConfirmation && count > 0 && (
        <label>
          <input type="checkbox" checked={!!value.confirmed}
            onChange={(e) => change({ ...value, confirmed: e.target.checked })} />
          I’ve checked who can take this exam.
        </label>
      )}
    </fieldset>
  );
}
