import { millis } from "./examLogic.js";

// Read only summary fields. In particular, sessions also contain the answer key.
async function rows(tx, query, fields) {
  const snapshot = await tx.get(query.select ? query.select(...fields) : query);
  return snapshot.docs.map((doc) => ({ ...doc.data(), docId: doc.id }));
}

export async function examOverview(
  tx,
  classes,
  space,
  user,
  member,
  owner,
  now,
) {
  const rooms = await rows(tx, classes.where("wid", "==", space.id), [
    "deletedAt",
    "teacher",
  ]);
  const results = await Promise.all(
    rooms
      .filter((c) => !c.deletedAt)
      .map(async (c) => {
        const room = classes.doc(c.docId);
        const mine = (
          await tx.get(room.collection("users").doc(user.uid))
        ).data();
        const approved = mine?.approved && mine.email === user.email;
        const learner = approved && mine.role === "student";
        const lead =
          approved &&
          mine.role === "teacher" &&
          c.teacher === user.uid &&
          (owner || member.role === "teacher");
        if (!owner && !lead && !learner) return [];
        const role = learner ? "student" : lead ? "teacher" : "owner";
        const personal = (key) => {
          const collection = room.collection(key);
          return learner
            ? collection.where("studentId", "==", user.uid)
            : collection;
        };
        const quizzes = room.collection("quizzes");
        const [list, attempts, sessions] = await Promise.all([
          rows(
            tx,
            lead ? quizzes : quizzes.where("status", "==", "published"),
            [
              "title",
              "status",
              "duration",
              "deadline",
              "singleAttempt",
              "audience",
              "createdBy",
            ],
          ),
          rows(
            tx,
            personal("attempts"),
            learner ? ["quizId", "submittedAt", "reviewAfter"] : ["quizId"],
          ),
          rows(
            tx,
            personal("activeExams"),
            learner ? ["quizId", "endsAt", "id"] : ["quizId", "endsAt"],
          ),
        ]);
        const latest = new Map(),
          totals = new Map(),
          running = new Map(),
          ends = new Map();
        for (const a of attempts) {
          totals.set(a.quizId, (totals.get(a.quizId) || 0) + 1);
          const prior = latest.get(a.quizId);
          if (
            learner &&
            (!prior || millis(a.submittedAt) > millis(prior.submittedAt))
          )
            latest.set(a.quizId, a);
        }
        for (const session of sessions) {
          const end = millis(session.endsAt);
          if (end > now) {
            running.set(session.quizId, (running.get(session.quizId) || 0) + 1);
            ends.set(session.quizId, { endsAt: end, resumeId: session.id });
          }
        }
        let visible = list;
        if (learner && list.some((q) => q.audience === "selected")) {
          const selections = await tx.get(room.collection("examAudiences")
            .where("students", "array-contains", user.uid));
          const assigned = new Set(selections.docs.map((a) => a.id));
          visible = list.filter((q) => q.audience !== "selected" ||
            assigned.has(q.docId) || running.has(q.docId) || latest.has(q.docId));
        }
        return visible.map((q) => {
          const single = q.singleAttempt === true;
          const row = {
            cid: c.docId,
            quizId: q.docId,
            role,
            title: q.title || "Untitled quiz",
            duration: Number(q.duration) || 0,
            deadline: millis(q.deadline),
            single,
            draft: q.status !== "published",
          };
          if (!learner)
            return {
              ...row,
              submissions: totals.get(q.docId) || 0,
              running: running.get(q.docId) || 0,
            };
          const last = latest.get(q.docId);
          return {
            ...row,
            ...ends.get(q.docId),
            resultId: last?.docId || null,
            completed: single && !!last?.reviewAfter,
            restricted: (single && !mine.eligible) || q.createdBy === user.uid,
          };
        });
      }),
  );
  return { at: now, items: results.flat() };
}
