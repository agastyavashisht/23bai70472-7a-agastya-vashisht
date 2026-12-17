import { useEffect, useRef, useState } from "react";
import { FiX } from "react-icons/fi";
import "../styles/practice.css";

// Only the quiz editor and released result pages supply questions here.
// This component does not start, save or submit an exam.
export default function QuestionPractice({
  questions,
  title,
  preview = false,
  close,
}) {
  const dialog = useRef(null);
  const heading = useRef(null);
  const [round, setRound] = useState(questions);
  const [index, move] = useState(0);
  const [choice, choose] = useState(null);
  const [checked, check] = useState(false);
  const [misses, record] = useState([]);
  const question = round[index];
  const correct = Number(question?.correctIndex);

  useEffect(() => {
    const node = dialog.current;
    node.showModal();
    return () => node.close();
  }, []);
  useEffect(() => {
    dialog.current.scrollTop = 0;
    heading.current?.focus({ preventScroll: true });
  }, [index, round]);

  function next() {
    if (choice !== correct) record([...misses, question]);
    check(false);
    choose(null);
    move(index + 1);
  }
  function repeat(items) {
    setRound(items);
    record([]);
    move(0);
  }

  return (
    <dialog
      className="questionPractice"
      ref={dialog}
      aria-labelledby="practice-title"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <div className="spread">
        <small>{preview ? "Teacher preview" : "Personal practice"}</small>
        <button type="button" onClick={close} aria-label="Close practice">
          <FiX />
        </button>
      </div>
      <h2 id="practice-title">{title}</h2>
      <p>
        {preview
          ? "Untimed preview. No student attempt will be created."
          : "Practice only. Your original score stays the same."}
      </p>
      {question ? (
        <div key={index}>
          <progress
            value={index + 1}
            max={round.length}
            aria-label="Question progress"
          />
          <h3 ref={heading} tabIndex={-1}>
            <small>
              Question {index + 1} of {round.length}
            </small>
            {question.questionText}
          </h3>
          {question.options.map((option, i) => (
            <label key={i} className="choice">
              <input
                type="radio"
                name="practice-choice"
                disabled={checked}
                checked={choice === i}
                onChange={() => choose(i)}
              />
              {option}
            </label>
          ))}
          <div aria-live="polite">
            {checked && (
              <div className="answerNote">
                <b>
                  {choice === correct
                    ? "Correct"
                    : "Correct answer · " + question.options[correct]}
                </b>
                {question.explanation && <p>{question.explanation}</p>}
              </div>
            )}
          </div>
          <div className="spread">
            <button type="button" onClick={close}>
              {preview ? "Back to editor" : "Back to results"}
            </button>
            <button
              type="button"
              className="solid"
              disabled={choice === null}
              onClick={() => (checked ? next() : check(true))}
            >
              {!checked
                ? "Check answer"
                : index + 1 === round.length
                  ? "Finish"
                  : "Next question"}
            </button>
          </div>
        </div>
      ) : (
        <>
          <h3 tabIndex={-1} ref={heading}>
            {round.length - misses.length} of {round.length} correct
          </h3>
          <div className="row">
            {!!misses.length && (
              <button
                type="button"
                className="solid"
                onClick={() => repeat(misses)}
              >
                Retry missed ({misses.length})
              </button>
            )}
            <button type="button" onClick={() => repeat(questions)}>
              Start over
            </button>
            <button type="button" onClick={close}>
              {preview ? "Back to editor" : "Back to results"}
            </button>
          </div>
        </>
      )}
    </dialog>
  );
}
