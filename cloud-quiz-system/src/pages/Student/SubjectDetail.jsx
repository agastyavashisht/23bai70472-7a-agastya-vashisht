import { useEffect, useState, useRef } from "react";
import { useParams, Link } from "react-router-dom";
import { getSubjectDetail } from "../../services/subjectService";
import { askAITutor } from "../../services/aiService";
import Workspace, { Exams } from "./Workspace";
import TutorAnswer from "../../components/TutorAnswer";

function SyllabusAITutor({ subject, units }) {
  const [query, setQuery] = useState("");
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selectedUnit, setSelectedUnit] = useState(null);
  const chatEndRef = useRef(null);

  useEffect(() => {
    if (messages.length) chatEndRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [messages]);

  const handleAsk = async (e) => {
    e.preventDefault();
    if (loading || !query.trim()) return;
    const q = query.trim();
    setQuery("");
    setMessages((prev) => [...prev, { role: "user", text: q }]);
    setLoading(true);

    try {
      // Build context from syllabus
      const context = selectedUnit
        ? `Unit: ${selectedUnit.name}\n${selectedUnit.content}`
        : subject.fullSyllabus || units.map((u) => `${u.name}: ${u.content}`).join("\n\n");

      const result = await askAITutor({
        question: `Syllabus topic from ${subject.name}`,
        mode: "study",
        context: context.slice(0, 10000),
        history: messages
          .filter((m) => !m.isError)
          .slice(-8)
          .map((m) => ({ role: m.role === "ai" ? "assistant" : "user", content: m.text })),
        userQuery: q,
      });
      setMessages((prev) => [...prev, { role: "ai", text: result.response }]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          role: "ai",
          text: err.message || "Could not reach AI tutor. Please try again.",
          isError: true,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const quickPrompts = [
    "Summarise this topic",
    "Give me key points to remember",
    "Explain this in simple terms",
    "What are common exam questions on this?",
    "Teach this in detail with examples",
    "Explain with a diagram and reference image",
  ];
  return (
    <div className="paper">
      <div className="spread">
        <h2>Study with the AI tutor</h2>
        <select
          aria-label="Study scope"
          value={selectedUnit?.id || ""}
          onChange={(e) => setSelectedUnit(units.find((u) => u.id === e.target.value))}
        >
          <option value="">Full syllabus</option>
          {units.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name}
            </option>
          ))}
        </select>
      </div>
      <div className="conversation" role="log">
        {!messages.length && (
          <div className="prompts">
            {quickPrompts.map((prompt) => (
              <button key={prompt} onClick={() => setQuery(prompt)}>
                {prompt}
              </button>
            ))}
          </div>
        )}
        {messages.map((m, i) => (
          <div key={i} className={m.role === "user" ? "mine" : "bubble"}>
            {m.role === "user" ? m.text : <TutorAnswer text={m.text} />}
          </div>
        ))}
        {loading && <p>Thinking…</p>}
        <div ref={chatEndRef} />
      </div>
      <form className="compose" onSubmit={handleAsk}>
        <input
          aria-label="Ask the tutor"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Ask about this subject…"
        />
        <button className="solid" disabled={loading || !query.trim()}>
          Ask
        </button>
      </form>
    </div>
  );
}

export default function SubjectDetail() {
  const { subjectId } = useParams();
  const [data, setData] = useState();
  const [tab, setTab] = useState("Syllabus");
  useEffect(() => {
    let active = true;
    getSubjectDetail(subjectId)
      .then((result) => {
        if (active) setData(result || null);
      })
      .catch(() => {
        if (active) setData(null);
      });
    return () => {
      active = false;
    };
  }, [subjectId]);
  const { subject, units = [], quizzes = [] } = data || {};
  return (
    <Workspace active="subjects" title={subject?.name || "Subject"}>
      <Link to="/student?tab=subjects">← All subjects</Link>
      {!subject ? (
        <p>{data === undefined ? "Loading syllabus…" : "Could not load this subject."}</p>
      ) : (
        <>
          {subject.description && <p>{subject.description}</p>}
          <div className="switches">
            {["Syllabus", "Exams", "AI tutor"].map((t) => (
              <button key={t} aria-pressed={tab === t} onClick={() => setTab(t)}>
                {t}
              </button>
            ))}
          </div>
          {tab === "Syllabus" && (
            <section className="paper">
              {subject.fullSyllabus && (
                <details open={!units.length}>
                  <summary>Full syllabus</summary>
                  <p className="reading">{subject.fullSyllabus}</p>
                </details>
              )}
              {units.map((u, i) => (
                <details key={u.id}>
                  <summary>
                    {u.order || i + 1}. {u.name}
                  </summary>
                  <div className="row">
                    {u.topics?.map((topic, j) => (
                      <span key={j} className="tag">
                        {topic}
                      </span>
                    ))}
                  </div>
                  <p className="reading">{u.content}</p>
                </details>
              ))}
              {!units.length && !subject.fullSyllabus && (
                <p>Your teacher hasn’t added the syllabus yet.</p>
              )}
            </section>
          )}
          {tab === "Exams" && (
            <section className="paper">
              {quizzes.length ? <Exams items={quizzes} /> : <p>No exams yet for this subject.</p>}
            </section>
          )}
          {tab === "AI tutor" && <SyllabusAITutor subject={subject} units={units} />}
        </>
      )}
    </Workspace>
  );
}
