import { canTake } from "./examAudience.js";
import { problem } from "./examLogic.js";
import { validId } from "./workspaceService.js";

export function scopedStore(db, room) {
  return {
    collection: (key) => room.collection(key),
    batch: () => db.batch(),
    runTransaction: (fn) => db.runTransaction(fn),
  };
}
export async function classAccess(db, cid, user, tx = null) {
  if (!validId(cid)) throw problem(403, "Class unavailable.");
  const read = async (ref) => (await (tx ? tx.get(ref) : ref.get())).data();
  const room = db.collection("classrooms").doc(cid),
    c = await read(room);
  if (!c || c.deletedAt) throw problem(403, "Class unavailable.");
  const space = db.collection("workspaces").doc(c.wid);
  const [s, m, p] = await Promise.all([
    read(space),
    read(space.collection("members").doc(user.uid)),
    read(room.collection("users").doc(user.uid)),
  ]);
  if (
    s?.state !== "active" ||
    s.deletedAt ||
    !m?.active ||
    !p?.approved ||
    !["teacher", "student"].includes(p.role) ||
    (p.role === "teacher" &&
      (c.teacher !== user.uid || !["owner", "teacher"].includes(m.role))) ||
    p.email !== user.email
  )
    throw problem(403, "Class access changed. Return to Workspaces.");
  return {
    room,
    role: p.role,
    eligible: p.eligible === true,
    name: c.name,
    wid: c.wid,
  };
}
export function examGate(db, cid, user) {
  return async (tx, quiz, quizId) => {
    const access = await classAccess(db, cid, user, tx);
    if (access.role !== "student" || quiz.createdBy === user.uid)
      throw problem(403, "Only assigned students may take this exam.");
    if (quiz.status !== "published") throw problem(409, "This quiz is not published.");
    const list = quiz.audience === "selected"
      ? (await tx.get(access.room.collection("examAudiences").doc(quizId))).data()
      : null;
    if (!canTake(quiz, access, user.uid, list?.students))
      throw problem(403, "You need your teacher’s approval for this exam.");
  };
}
