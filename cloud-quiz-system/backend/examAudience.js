import { problem } from "./examLogic.js";

// Only teachers receive the student list. A quiz is readable by the class,
// so it carries the mode but never student IDs or email addresses.
export function candidateList(people) {
  return people
    .filter((p) => p.role === "student" && p.approved === true)
    .map(({ id, name, email, eligible }) => ({
      id, name: name || email, email, eligible: eligible === true,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function prepareExam(input, students, previous, now) {
  const { details, selected, mode, publish, confirmed } = input;
  if (!details || typeof details.singleAttempt !== "boolean" ||
      typeof details.title !== "string" || !details.title.trim() ||
      typeof details.topic !== "string" || !details.topic.trim() ||
      !(details.subjectId === null || typeof details.subjectId === "string") ||
      !Number.isFinite(details.duration) || details.duration < 1 ||
      (details.deadline !== null && !Number.isFinite(details.deadline)))
    throw problem(400, "Check the quiz details.");
  const { singleAttempt, title, topic, subjectId, duration, deadline } = details;
  const live = publish === true || previous?.status === "published";
  if (singleAttempt && !deadline)
    throw problem(400, "Choose an exam deadline.");
  if (publish && deadline && deadline <= now)
    throw problem(400, "Choose a future deadline.");
  if (singleAttempt && !["all", "selected"].includes(mode))
    throw problem(400, "Choose who can take this exam.");
  const audience = singleAttempt ? mode : "all";
  const approved = new Set(students.filter((p) => p.eligible).map((p) => p.id));
  if (audience === "selected" && (!Array.isArray(selected) || !selected.length ||
      selected.some((uid) => !approved.has(uid))))
    throw problem(400, "Choose approved students from this class.");
  if (live && singleAttempt && (!approved.size || confirmed !== true))
    throw problem(400, "Review and confirm who can take this exam.");
  return {
    fields: {
      title, topic, subjectId, duration, deadline, singleAttempt, audience,
      shuffleQuestions: details.shuffleQuestions === true,
      shuffleOptions: details.shuffleOptions === true,
      drawCount: Number.isSafeInteger(details.drawCount) && details.drawCount > 0 ? details.drawCount : 0,
      updatedAt: now,
      ...(publish === true ? { status: "published", publishedAt: now } : {}),
    },
    students: audience === "selected" ? [...new Set(selected)] : [],
  };
}

export function canTake(quiz, student, uid, selection) {
  return !quiz.singleAttempt || (student.eligible === true &&
    (quiz.audience == null || quiz.audience === "all" ||
      (quiz.audience === "selected" && Array.isArray(selection) && selection.includes(uid))));
}
