// Pure exam logic shared by the API and the offline practice workspace.
export function problem(status, message) {
  return Object.assign(new Error(message), { status });
}
export const millis = (value) => Number(value?.toMillis?.() ?? value) || Date.parse(value) || 0;
export function checkAvailability(quiz, now) {
  if (!quiz || quiz.status === "draft") throw problem(409, "This quiz is not published.");
  const end = millis(quiz.deadline);
  if (quiz.singleAttempt && !end) throw problem(409, "This exam needs a deadline.");
  const duration = Number(quiz.duration);
  if (!Number.isFinite(duration) || duration <= 0)
    throw problem(409, "This quiz is not ready yet.");
  if (end && end <= now) throw problem(409, "This exam has closed.");
  return { end, duration };
}
function shuffle(values) {
  for (let i = values.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [values[i], values[j]] = [values[j], values[i]];
  }
  return values;
}

// Randomize once. The session snapshot is also used for resume, marking and review.
export function arrangeQuestions(quiz, items) {
  if (quiz.shuffleQuestions || quiz.drawCount > 0) shuffle(items);
  const selected = Number.isInteger(quiz.drawCount) && quiz.drawCount > 0
    ? items.slice(0, quiz.drawCount) : items;
  if (quiz.shuffleOptions) {
    for (const item of selected) {
      const order = shuffle(item.options.map((_, i) => i));
      item.correctIndex = order.indexOf(item.correctIndex);
      item.options = order.map(i => item.options[i]);
    }
  }
  return selected;
}

export function begin(quiz, questions, studentId, id, now) {
  const { end, duration } = checkAvailability(quiz, now);
  if (!questions.length) throw problem(409, "This quiz is not ready yet.");
  const items = questions.map((q) => {
    const correctIndex = Number(q.correctIndex);
    if (
      !q.questionText?.trim() ||
      !Array.isArray(q.options) ||
      q.options.length < 2 ||
      q.options.some((x) => !x?.trim()) ||
      q.correctIndex == null ||
      !Number.isInteger(correctIndex) ||
      correctIndex < 0 ||
      correctIndex >= q.options.length
    )
      throw problem(409, "A question needs review by the teacher.");
    return {
      id: q.id,
      questionText: q.questionText,
      options: q.options,
      correctIndex,
      difficulty: q.difficulty || "",
      explanation: q.explanation || "",
    };
  });
  return {
    id,
    singleAttempt: quiz.singleAttempt === true,
    studentId,
    quizId: quiz.id,
    teacherId: quiz.createdBy,
    title: quiz.title,
    topic: quiz.topic || "",
    deadline: end,
    startedAt: now,
    endsAt: Math.min(now + duration * 60000, end || Infinity),
    questions: arrangeQuestions(quiz, items),
    progress: {},
    revision: 0,
  };
}
export function publicSession(session, now) {
  const { id, title, topic, deadline, endsAt, questions, progress, revision } = session;
  return {
    id,
    title,
    topic,
    deadline,
    endsAt,
    questions: questions.map(({ id, questionText, options, difficulty }) => ({
      id,
      questionText,
      options,
      difficulty,
    })),
    progress,
    revision,
    serverTime: now,
  };
}
function clean(s, n) {
  return typeof s === "string" ? s.trim().slice(0, n) : "";
}
export function checkpoint(session, input, now) {
  if (
    now >= session.endsAt ||
    !Number.isSafeInteger(input.revision) ||
    input.revision <= session.revision
  )
    return session;
  const p = { answers: {}, confidence: {}, marked: {}, reportedQuestions: {}, questionComments: {} };
  for (const { id, options } of session.questions) {
    const choice = input.answers?.[id];
    if (Number.isInteger(choice) && choice >= 0 && choice < options.length) p.answers[id] = choice;
    if (p.answers[id] !== undefined && ["Sure", "Guess"].includes(input.confidence?.[id]))
      p.confidence[id] = input.confidence[id];
    if (input.marked?.[id]) p.marked[id] = true;
    const reason = clean(input.reportedQuestions?.[id], 180),
      comment = clean(input.questionComments?.[id], 1000);
    if (reason) p.reportedQuestions[id] = reason;
    if (comment) p.questionComments[id] = comment;
  }
  p.index = Number.isInteger(input.index) && session.questions[input.index] ? input.index : 0;
  p.activityCount = Math.max(
    session.progress.activityCount || 0,
    Number.isSafeInteger(input.activityCount) ? input.activityCount : 0,
  );
  p.aiMonitoringEnabled = Boolean(session.progress.aiMonitoringEnabled || input.aiMonitoringEnabled);
  // Clients send the entire history. Keep the acknowledged prefix across retries.
  const prior = session.progress.aiDetections || [];
  const incoming = Array.isArray(input.aiDetections) ? input.aiDetections : [];
  p.aiDetections = prior.concat(incoming.slice(prior.length, 30))
    .slice(0, 30)
    .map((d) => ({
      timestamp: Number.isFinite(d?.timestamp) && d.timestamp > 0 ? d.timestamp : now,
      reasons: Array.isArray(d?.reasons) ? d.reasons.slice(0, 6).map((r) => clean(r, 150)) : [],
    }));
  return { ...session, progress: p, revision: input.revision };
}
export function grade(s, now) {
  const { id, quizId, title, studentId, teacherId, progress: p, questions } = s;
  const answers = p.answers || {};
  let score = 0;
  const analysis = { correctSure: 0, wrongSure: 0, correctGuess: 0, wrongGuess: 0 };
  const reportedQuestions = [],
    comments = [];
  for (const q of questions) {
    const correct = answers[q.id] === q.correctIndex;
    if (correct) score++;
    const confidence = p.confidence?.[q.id];
    if (answers[q.id] !== undefined && confidence)
      analysis[(correct ? "correct" : "wrong") + confidence]++;
    const meta = { questionId: q.id, questionText: q.questionText };
    if (p.reportedQuestions?.[q.id])
      reportedQuestions.push({ ...meta, reason: p.reportedQuestions[q.id] });
    if (p.questionComments?.[q.id]) comments.push({ ...meta, comment: p.questionComments[q.id] });
  }
  const activityCount = p.activityCount || 0;
  const attempt = {
    quizId,
    reviewAfter: s.singleAttempt ? s.deadline : 0,
    studentId,
    teacherId,
    quizTitle: title,
    score,
    total: questions.length,
    submittedAt: Math.min(now, s.endsAt),
    startedAt: s.startedAt,
    activityCount,
    suspiciousActivity: activityCount >= 5,
    aiDetections: p.aiDetections || [],
    aiMonitoringEnabled: !!p.aiMonitoringEnabled,
    analysis,
    reportedQuestions,
    comments,
    reviewAvailable: true,
  };
  return { id, attempt, review: { studentId, questions, answers } };
}
