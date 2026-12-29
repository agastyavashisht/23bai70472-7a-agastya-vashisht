import { useContext, useState, useSyncExternalStore } from "react";
import { Link, useNavigate } from "react-router-dom";
import { FiArrowRight, FiPlayCircle, FiCheck, FiPlus, FiRefreshCw, FiDownload } from "react-icons/fi";
import { classCode } from "../utils/quickAccess";
import { AuthContext } from "../context/AuthContext";
import EdCue from "../components/EdCue";
import "../styles/home.css";

import { observeInstall, installState, installApp } from "../install";

function Install() {
  const state = useSyncExternalStore(observeInstall, installState);
  const [help, showHelp] = useState(false);
  if (state === "installed") return null;
  return (
    <div className="ec-install">
      <button type="button" aria-expanded={help} onClick={async () => {
        if (state === "prompt") showHelp(!(await installApp()));
        else showHelp(!help);
      }}><FiDownload aria-hidden="true" /> Install EdCue</button>
      {help && <div role="status">
        <p><strong>iPhone or iPad</strong> · Open in Safari, tap Share, then Add to Home Screen.</p>
        <p><strong>Android or desktop</strong> · Look for Install app or Add to Home screen in your browser menu.</p>
        <p>If installation is unavailable, bookmark this page. Classes and exams require internet access.</p>
      </div>}
    </div>
  );
}

const quiz = [
  ["What is the length of side c?", ["6 cm", "7 cm", "8 cm", "10 cm"], 3, "6² + 8² = 100, so the longest side measures 10 cm."],
  ["What is the area of this triangle?", ["24 cm²", "48 cm²", "14 cm²", "12 cm²"], 0, "Multiply the base by the height and divide by two. 8 × 6 ÷ 2 = 24 cm²."],
  ["What is the perimeter?", ["18 cm", "22 cm", "24 cm", "26 cm"], 2, "Add all three sides. 6 + 8 + 10 = 24 cm."],
];

function Sample() {
  const [answers, answer] = useState([]);
  const [index, advance] = useState(0);
  const done = index === quiz.length;
  const [question, choices, correct, why] = quiz[index] || [];
  const picked = answers[index];
  const score = answers.filter((choice, i) => quiz[i][2] === choice).length;
  return (
    <section className="ec-sample" aria-label="Sample geometry quiz">
      <div className="ec-sample-top"><span>Try a question</span><span>{done ? "Complete" : (index + 1) + " / 3"}</span></div>
      <div className="ec-meter">{quiz.map(([title], i) => <i key={title} className={i < answers.length ? "filled" : ""} />)}</div>
      {done ? (
        <div className="ec-score" role="status">
          <FiCheck size={32} /><h2>{score} out of 3</h2>
          <p>{score === 3 ? "You’ve got the hang of right triangles." : "Review your answers and give it another go."}</p>
          {quiz.map(([title, options, key], i) => <p key={title}>{answers[i] === key ? "✓ " : "○ "}{title} <b>{options[key]}</b></p>)}
          <button onClick={() => { answer([]); advance(0); }}><FiRefreshCw /> Try again</button>
        </div>
      ) : (
        <>
          <div className="ec-graph">
            <svg viewBox="0 0 320 164" role="img" aria-label="Right triangle with legs 6 and 8 centimetres and hypotenuse c">
              <path d="M91 19V139H251Z" fill="#b8ec98" stroke="#164c40" strokeWidth="3" strokeLinejoin="round" />
              <path d="M91 124h15v15" fill="none" stroke="#164c40" strokeWidth="2" />
              <g fill="#143e34" fontSize="16" fontWeight="600" textAnchor="middle">
                <text x="60" y="87">6 cm</text><text x="171" y="159">8 cm</text>
                <text x="190" y="70" fontStyle="italic">{index ? "10 cm" : "c"}</text>
              </g>
            </svg>
          </div>
          <h2 aria-live="polite">{question}</h2>
          <div className="ec-options">{choices.map((choice, i) => (
            <button key={choice} disabled={picked !== undefined}
              className={picked === undefined ? "" : i === correct ? "right" : i === picked ? "wrong" : ""}
              onClick={() => answer([...answers, i])}>
              <span>{String.fromCharCode(65 + i)}</span>{choice}
            </button>
          ))}</div>
          <div role="status" className="ec-feedback">{picked === undefined ? "Choose an answer for instant feedback." :
            <><b>{picked === correct ? "Correct! " : "Not quite. "}</b>{why}</>}</div>
          {picked !== undefined && <button className="ec-next" onClick={() => advance(index + 1)}>
            {index === 2 ? "See my score" : "Next question"} <FiArrowRight /></button>}
        </>
      )}
    </section>
  );
}

const paths = {
  Teachers: [
    ["Set up your class", "Create a teaching workspace, add a class and share its join code."],
    ["Build a quiz", "Write your own questions or review an AI draft before publishing."],
    ["Plan the next lesson", "Check results and see which questions your class found difficult."],
  ],
  Students: [
    ["Join your class", "Verify your email and enter the code your teacher shared."],
    ["Practise at your pace", "Retake practice quizzes and review the answers you missed."],
    ["Set a goal", "Track your progress by subject and choose what to revise next."],
  ],
};

function JoinClass() {
  const navigate = useNavigate();
  const [code, change] = useState("");
  const [invalid, warn] = useState(false);
  function join(e) {
    e.preventDefault();
    const value = classCode(code);
    if (!value) return warn(true);
    navigate("/invite#" + value);
  }
  return (
    <form className="ec-join" onSubmit={join}>
      <label htmlFor="class-code">Have a class code?</label>
      <div>
        <input id="class-code" type="text" placeholder="8-character code" value={code}
          maxLength={24} autoCapitalize="characters" autoComplete="off" spellCheck={false}
          aria-invalid={invalid} aria-describedby={invalid ? "code-error" : undefined}
          onChange={e => { change(e.target.value); warn(false); }} />
        <button type="submit">Join class <FiArrowRight aria-hidden="true" /></button>
      </div>
      {invalid && <p role="alert" id="code-error">Enter the 8 letters or digits from your teacher’s code. Digits run from 2 to 9.</p>}
    </form>
  );
}

export default function Home() {
  const { currentUser } = useContext(AuthContext);
  const [role, select] = useState("Teachers");
  const signedIn = currentUser?.emailVerified;
  const destination = signedIn ? "/workspaces" : "/signup";
  return (
    <div className="ec-home" id="top">
      <header>
        <div className="ec-width ec-nav">
          <a href="#top"><EdCue withName /></a>
          <nav aria-label="Main"><a href="#start">How it works</a><a href="#faq">FAQ</a></nav>
          {signedIn ? <Link className="ec-btn" to="/workspaces">Workspaces <FiArrowRight /></Link> :
            <><Link to="/login">Sign in</Link><Link className="ec-btn" to="/signup">Get started <FiArrowRight /></Link></>}
        </div>
      </header>
      <main>
        <div className="ec-width ec-hero">
          <div>
            <p className="ec-kicker">For teachers and students</p>
            <h1>Quiz today.<br /><em>Know what to<br />teach next.</em></h1>
            <p className="ec-lead">Create quizzes with AI, take exams and track progress by topic.</p>
            <div className="ec-actions">
              <Link className="ec-btn" to={destination}>{signedIn ? "Open workspaces" : "Start for free"} <FiArrowRight /></Link>
              <a href="/demo/index.html#/tour"><FiPlayCircle size={21} /> Explore demo</a>
            </div>
            <JoinClass />
            <Install />
          </div>
          <div className="ec-stage"><Sample /></div>
        </div>
        <section id="start" className="ec-path">
          <div className="ec-width">
            <h2>How EdCue works</h2>
            <div className="ec-switch" role="group" aria-label="Show steps for">
              {Object.keys(paths).map(name => <button key={name} aria-pressed={role === name} onClick={() => select(name)}>{name}</button>)}
            </div>
            <ol aria-live="polite">{paths[role].map(([title, body], i) =>
              <li key={title}><span>0{i+1}</span><h3>{title}</h3><p>{body}</p></li>)}</ol>
            <Link className="ec-btn" to={signedIn ? destination : role === "Teachers" ? "/signup?path=teacher" : "/signup?path=student"}>{signedIn ? "Open workspaces" : role === "Teachers" ? "Get started as a teacher" : "Get started as a student"} <FiArrowRight /></Link>
          </div>
        </section>
        <section className="ec-width ec-faq" id="faq">
          <h2>Common questions</h2>
          <div>
            {[
              ["Is EdCue free?", "You can create a workspace and join classes for free. AI features have usage limits."],
              ["Do I need a camera?", "Camera and fullscreen are optional for practice. Both are required throughout a graded exam. Leaving fullscreen adds an activity alert, and the timer keeps running during interruptions."],
              ["How do I join a class?", "Enter your teacher’s code on the homepage. Sign in or create an account, then confirm the class. Your teacher must approve access to graded exams."],
              ["Can I edit an AI quiz?", "Yes. Review the questions, options and correct answers before publishing the quiz to your class."],
            ].map(([title, body]) => <details key={title}><summary>{title}<FiPlus aria-hidden="true" /></summary><p>{body}</p></details>)}
          </div>
        </section>
      </main>
      <footer className="ec-width"><EdCue withName /><a href="#top">Back to top ↑</a></footer>
    </div>
  );
}
