import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { FiCopy, FiUpload, FiBookOpen } from "react-icons/fi";
import { appendQuestions, duplicateQuiz, getAllQuizzes, getQuizQuestions } from "../../services/quizService";
import { usableQuestion } from "../../utils/questionTools";
import { readQuestions, template } from "../../utils/questionImport";
import { download, workbook } from "../../utils/workbook";

const key = q => JSON.stringify([q.questionText.trim().toLowerCase(), q.options.map(s => s.trim().toLowerCase()).sort()]);
export default function QuizTools({ quizId, uid, draft, busy, run, questions, added }) {
  const navigate = useNavigate();
  const [panel, show] = useState("");
  const [sources, list] = useState([]);
  const [pool, setPool] = useState([]);
  const [selected, select] = useState([]);
  const [term, search] = useState("");
  const [notice, note] = useState("");
  function reset(name) {
    show(name);
    setPool([]);
    select([]);
    note("");
    search("");
  }
  function preview(rows, all) {
    const seen = new Set(questions.filter(usableQuestion).map(key));
    const unique = rows.filter(q => {
      if (!usableQuestion(q) || seen.has(key(q))) return false;
      seen.add(key(q));
      return true;
    });
    setPool(unique);
    search("");
    select(all ? unique : []);
    note(unique.length + " available · " + (rows.length - unique.length) + " repeated or incomplete skipped");
  }
  const matches = pool.filter(q => q.questionText.toLowerCase().includes(term.trim().toLowerCase()));
  return (
    <section className="paper stack qt-tools">
      <div className="spread">
        <h2>Quiz tools</h2>
        <button disabled={busy} className="outline" onClick={() => run(async () => {
          if (!window.confirm("Copy the saved quiz to a draft? Deadlines, assignments and results are excluded.")) return;
          const id = await duplicateQuiz(quizId, uid);
          navigate("/teacher/edit/" + id);
        })}><FiCopy /> Duplicate quiz</button>
      </div>
      {!draft ? <p>Return to draft or duplicate this quiz to import questions.</p> : <>
        <div className="row">
          <button className="outline" disabled={busy} aria-pressed={panel === "bank"} onClick={() => run(async () => {
            reset("");
            const quizzes = (await getAllQuizzes()).filter(q => q.createdBy === uid && q.id !== quizId);
            list(quizzes);
            show("bank");
          })}><FiBookOpen /> Question bank</button>
          <button className="outline" disabled={busy} aria-pressed={panel === "file"} onClick={() => reset("file")}>
            <FiUpload /> Import file
          </button>
        </div>
        {panel === "bank" && (sources.length ?
          <label>Reuse questions from your quizzes
            <select defaultValue="" disabled={busy} onChange={e => {
              const id = e.target.value;
              reset("bank");
              if (id) run(async () => preview(await getQuizQuestions(id), false));
            }}>
              <option value="">Select a quiz</option>
              {sources.map(q => <option value={q.id} key={q.id}>{q.title} · {q.topic}</option>)}
            </select>
          </label> : <p>Your other quizzes in this class will appear here.</p>)}
        {panel === "file" && <>
          <p>CSV or Excel (.xlsx) · up to 100 questions, 2 MB. Use the first sheet. Enter A–D or 1–4 for the answer. Replace formulas with values.</p>
          <div className="row">
            <button className="outline" onClick={() => download(workbook(template),"EdCue-template.xlsx")}>Excel template</button>
            <button className="outline" onClick={() => download(new Blob([template.map(r => r.join(",")).join("\r\n")], {type:"text/csv;charset=utf-8"}),"EdCue-template.csv")}>CSV template</button>
          </div>
          <input aria-label="Question file" type="file" accept=".xlsx,.csv" disabled={busy} onChange={e => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            reset("file");
            run(async () => {
              try { preview(await readQuestions(file), true); }
              catch (err) { note(err.message || "Could not read this file."); }
            });
          }} />
        </>}
        {notice && <p role="status">{notice}</p>}
        {pool.length > 0 && <>
          <input type="search" aria-label="Search questions" placeholder="Search questions" value={term} onChange={e => search(e.target.value)} />
          <div className="row">
            <button disabled={busy} onClick={() => select([...new Set([...selected,...matches])])}>Select matches</button>
            <button disabled={busy} onClick={() => select([])}>Clear selection</button>
          </div>
          <div className="qt-list">
            {matches.map(q => <label key={key(q)}>
              <input type="checkbox" disabled={busy} checked={selected.includes(q)} onChange={e =>
                select(e.target.checked ? [...selected,q] : selected.filter(item => item !== q))} />
              <span>{q.questionText}<small>{q.options.map((v,i) => (i === Number(q.correctIndex) ? "✓ " : "") + v).join(" · ")}</small></span>
            </label>)}
            {!matches.length && <p>No matching questions.</p>}
          </div>
          <button className="solid" disabled={busy || !selected.length} onClick={() => run(async () => {
            const existing = new Set(questions.filter(usableQuestion).map(key));
            const rows = selected.filter(q => !existing.has(key(q)));
            if (!rows.length) throw Error("These questions are already in the quiz.");
            added(await appendQuestions(quizId, rows));
            reset("");
          })}>Add selected ({selected.length})</button>
        </>}
        {panel && <button className="outline" disabled={busy} onClick={() => reset("")}>Close tools</button>}
      </>}
    </section>
  );
}
