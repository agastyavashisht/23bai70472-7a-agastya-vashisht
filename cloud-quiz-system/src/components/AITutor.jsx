import { useState, useRef, useEffect } from "react";
import { askAITutor } from "../services/aiService";
import TutorAnswer from "./TutorAnswer";

/**
 * AI Tutor chat panel - shown after quiz submission on the Result page
 * Props:
 *   questions: array of quiz questions
 *   answers: { [questionId]: selectedIndex }
 */
export default function AITutor({ questions = [], answers = {} }) {
  const [selectedQuestion, setSelectedQuestion] = useState(null);
  const [userQuery, setUserQuery] = useState("");
  const [chatHistory, setChatHistory] = useState([]);
  const [loading, setLoading] = useState(false);
  const chatEndRef = useRef(null);

  useEffect(() => {
    if (chatHistory.length)
      chatEndRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [chatHistory]);

  const handleAsk = async (e) => {
    e.preventDefault();
    if (loading || !userQuery.trim() || !selectedQuestion) return;

    const q = selectedQuestion;
    const studentAnswerIndex = answers[q.id];
    const studentAnswer =
      studentAnswerIndex !== undefined ? q.options[studentAnswerIndex] : "Not answered";
    const correctAnswer = q.options[q.correctIndex];

    const userMsg = userQuery.trim();
    setUserQuery("");
    setChatHistory((prev) => [...prev, { role: "user", text: userMsg }]);
    setLoading(true);

    try {
      const result = await askAITutor({
        question: q.questionText,
        studentAnswer,
        correctAnswer,
        explanation: q.explanation || "",
        userQuery: userMsg,
        mode: "quiz",
        history: chatHistory
          .filter((m) => !m.isError)
          .slice(-8)
          .map((m) => ({ role: m.role === "ai" ? "assistant" : "user", content: m.text })),
      });

      setChatHistory((prev) => [...prev, { role: "ai", text: result.response }]);
    } catch (err) {
      setChatHistory((prev) => [
        ...prev,
        {
          role: "ai",
          text:
            err.message || "Sorry, I could not connect to the AI tutor right now. Please try again.",
          isError: true,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const selectQuestion = (q) => {
    if (loading) return;
    setSelectedQuestion(q);
    setChatHistory([]);
    setUserQuery("");
  };

  const isCorrect = (q) => {
    const studentIdx = answers[q.id];
    return studentIdx !== undefined && Number(studentIdx) === Number(q.correctIndex);
  };

  return (
    <section className="paper">
      <h2>Ask the AI tutor</h2>
      <select
        aria-label="Choose question"
        disabled={loading}
        value={selectedQuestion?.id || ""}
        onChange={(e) => selectQuestion(questions.find((q) => String(q.id) === e.target.value))}
      >
        <option value="">Choose a question</option>
        {questions.map((q, i) => (
          <option key={q.id} value={q.id}>
            Question {i + 1} ·{" "}
            {isCorrect(q) ? "Correct" : answers[q.id] === undefined ? "Skipped" : "Incorrect"}
          </option>
        ))}
      </select>
      {selectedQuestion && (
        <>
          <h3>{selectedQuestion.questionText}</h3>
          <p>Your answer: {selectedQuestion.options[answers[selectedQuestion.id]] || "Skipped"}</p>
          <p>Correct answer: {selectedQuestion.options[selectedQuestion.correctIndex]}</p>
          <div className="conversation" role="log">
            {chatHistory.map((m, i) => (
              <div key={i} className={m.role === "user" ? "mine" : "bubble"}>
                {m.role === "user" ? m.text : <TutorAnswer text={m.text} />}
              </div>
            ))}
            {loading && <p>Thinking…</p>}
            <div ref={chatEndRef} />
          </div>
          <form onSubmit={handleAsk} className="compose">
            <input
              placeholder="Ask about this answer…"
              aria-label="Your question"
              value={userQuery}
              onChange={(e) => setUserQuery(e.target.value)}
            />
            <button className="solid" disabled={loading || !userQuery.trim()}>
              Ask
            </button>
          </form>
        </>
      )}
    </section>
  );
}
