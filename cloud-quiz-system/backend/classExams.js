import { classAccess } from "./classAccess.js";
import { candidateList, prepareExam } from "./examAudience.js";
import { problem } from "./examLogic.js";
import { validId } from "./workspaceService.js";

export function manageClassExam(db, user, input) {
  if (!user.cid || !input || !["read", "save"].includes(input.action) ||
      (input.quizId != null && !validId(input.quizId)))
    throw problem(400, "Choose a class and a valid quiz.");
  return db.runTransaction(async (tx) => {
    const { role, room } = await classAccess(db, user.cid, user, tx);
    if (role !== "teacher") throw problem(403, "Only the class teacher can set exam access.");
    const quizzes = room.collection("quizzes");
    const ref = input.quizId ? quizzes.doc(input.quizId) : quizzes.doc();
    const previous = input.quizId ? (await tx.get(ref)).data() : null;
    if (input.quizId && previous?.createdBy !== user.uid)
      throw problem(403, "This quiz is unavailable.");
    const privateList = room.collection("examAudiences").doc(ref.id);
    const members = await tx.get(room.collection("users").where("role", "==", "student"));
    const students = candidateList(members.docs.map((d) => ({ ...d.data(), id: d.id })));
    if (input.action === "read") {
      const mode = previous?.audience ?? "all";
      const list = mode === "selected" ? (await tx.get(privateList)).data() : null;
      return { students, mode, selected: list?.students ?? [] };
    }
    if (input.publish && (!previous || !(await tx.get(ref.collection("questions").limit(1))).size))
      throw problem(400, "Add questions before publishing.");
    const now = Date.now();
    const result = prepareExam(input, students, previous, now);
    if (previous) tx.update(ref, result.fields);
    else tx.create(ref, { ...result.fields, createdBy: user.uid, status: "draft", createdAt: now });
    if (result.students.length) tx.set(privateList, { students: result.students });
    else tx.delete(privateList);
    return { id: ref.id };
  });
}

// Return only the caller's assignments. Keep in-progress attempts resumable.
export async function assignedExams(db, user) {
  if (!user.cid) throw problem(400, "Choose a class.");
  const [assigned, running] = await Promise.all([
    db.collection("examAudiences").where("students", "array-contains", user.uid).get(),
    db.collection("activeExams").where("studentId", "==", user.uid).select("quizId").get(),
  ]);
  return { ids: assigned.docs.map((d) => d.id), active: running.docs.map((d) => d.data().quizId) };
}
