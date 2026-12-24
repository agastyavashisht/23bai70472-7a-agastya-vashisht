import { createHash } from "node:crypto";
import { checkAvailability, begin, checkpoint, grade, problem, publicSession } from "./examLogic.js";
export function createExamService(db, authorizeStart) {
  const checked = (value) => {
    if (typeof value !== "string" || !value || value.includes("/") || value.length > 256)
      throw problem(400, "Invalid identifier.");
    return value;
  };
  function finish(tx, ref, session, now) {
    const { id, attempt, review } = grade(session, now);
    const target = db.collection("attempts").doc(id);
    tx.create(target, attempt);
    tx.create(target.collection("private").doc("review"), review);
    if (session.singleAttempt) tx.set(db.collection("completedExams").doc(ref.id), { resultId: id });
    tx.delete(ref);
    return { resultId: id };
  }
  const sessions = db.collection("activeExams");
  async function run(uid, quizId, action, input = {}) {
    checked(quizId);
    if (!input || typeof input !== "object" || Array.isArray(input))
      throw problem(400, "Invalid exam request.");
    if (!["start", "save", "submit"].includes(action)) throw problem(400, "Unknown exam action.");
    const key = createHash("sha256")
      .update(JSON.stringify([uid, quizId]))
      .digest("hex");
    const ref = sessions.doc(key);
    return db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      let session = snap.data();
      if (input?.id && session?.id !== input.id) {
        const id = checked(input.id),
          old = (await tx.get(db.collection("attempts").doc(id))).data();
        if (old?.studentId === uid && old.quizId === quizId) return { resultId: id };
        if (action !== "start" || !session)
          throw problem(409, "This session is no longer available. Check your attempt history.");
      }
      // Browser readiness is a client signal, never a substitute for authorization.
      const ready = input?.cameraReady === true && input?.fullscreen === true;
      if (action === "start") {
        if (session?.singleAttempt && !ready) {
          const now = Date.now();
          if (now >= session.endsAt) return finish(tx, ref, session, now);
          return { requiresSetup: true, endsAt: session.endsAt, serverTime: now };
        }
        if (!session) {
          const quizRef = db.collection("quizzes").doc(quizId);
          const quiz = await tx.get(quizRef);
          if (!quiz.exists) throw problem(404, "Quiz unavailable.");
          if (authorizeStart) await authorizeStart(tx, quiz.data(), quizId);
          if (quiz.data().singleAttempt) {
            const completed = await tx.get(db.collection("completedExams").doc(key));
            if (completed.exists) return { resultId: completed.data().resultId };
          }
          checkAvailability(quiz.data(), Date.now());
          if (quiz.data().singleAttempt && !ready)
            return { requiresSetup: true };
          const questions = await tx.get(quizRef.collection("questions"));
          session = begin(
            { ...quiz.data(), id: quizId },
            questions.docs.map((d) => ({ ...d.data(), id: d.id })),
            uid,
            db.collection("attempts").doc().id,
            Date.now(),
          );
          if (Buffer.byteLength(JSON.stringify(session)) > 710000)
            throw problem(409, "This exam is too large. Ask the teacher to split it.");
          tx.create(ref, session);
        }
        const now = Date.now();
        return now >= session.endsAt ? finish(tx, ref, session, now) : publicSession(session, now);
      }
      if (!session || input?.id !== session.id) throw problem(409, "Reopen the exam to resume.");
      const now = Date.now();
      if (now >= session.endsAt) return finish(tx, ref, session, now);
      if (action === "submit" && session.singleAttempt && !ready)
        throw problem(428, "Reconnect your camera and enter fullscreen to submit.");
      if (!Number.isSafeInteger(input.revision))
        throw problem(400, "Invalid revision.");
      // A tab can have several requests in flight. A different tab may take over
      // only from the version it actually loaded, even if its local counter is higher.
      const writer = input.writer ?? null;
      if (writer !== null && (typeof writer !== "string" || !writer || writer.length > 100 ||
          !Number.isSafeInteger(input.baseRevision)))
        throw problem(400, "Invalid exam save.");
      const digest = createHash("sha256").update(JSON.stringify(input)).digest("hex");
      if (action === "save" && input.revision === session.revision && session.digest === digest)
        return { revision: session.revision, serverTime: now };
      const sameWriter = writer && writer === session.writer;
      const legacy = !writer && !session.writer && input.baseRevision === undefined;
      if (input.revision <= session.revision ||
          (!legacy && !sameWriter && input.baseRevision !== session.revision))
        throw problem(409, "This exam changed in another tab. Reload to see the saved answers.");
      const next = checkpoint(session, input, now);
      if (Buffer.byteLength(JSON.stringify(next.progress)) > 220000)
        throw problem(413, "Answer notes are too long. Shorten your comments.");
      if (action === "submit" || next.progress.activityCount >= 10)
        return finish(tx, ref, next, now);
      if (Buffer.byteLength(JSON.stringify(next)) > 940000)
        throw problem(413, "Answer notes are too long. Shorten your comments.");
      tx.update(ref, { progress: next.progress, revision: next.revision, writer, digest });
      return { revision: next.revision, serverTime: now };
    });
  }
  async function results(uid, id) {
    const ref = db.collection("attempts").doc(checked(id));
    const a = (await ref.get()).data();
    if (a?.studentId !== uid) throw problem(404, "Result unavailable.");
    if (a.reviewAfter > Date.now()) return { ...a, reviewPending: true, questions: [], answers: {} };
    const review = (await ref.collection("private").doc("review").get()).data();
    return { ...a, questions: review?.questions || [], answers: review?.answers || {} };
  }
  // Finalize saved work even after a tab closes. Transactions also handle a simultaneous submit.
  async function closeExpired() {
    const now = Date.now();
    const due = await sessions.where("endsAt", "<=", now).limit(50).get();
    await Promise.all(
      due.docs.map(({ ref }) =>
        db.runTransaction(async (tx) => {
          const s = (await tx.get(ref)).data();
          if (s && s.endsAt <= now) finish(tx, ref, s, now);
        }),
      ),
    );
  }
  return { run, results, closeExpired };
}
