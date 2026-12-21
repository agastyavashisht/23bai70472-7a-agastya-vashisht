import { manageClassExam, assignedExams } from "../classExams.js";
import { Router } from "express";
import { createExamService } from "../examService.js";
import { db } from "../firebase-admin.js";
import { verifyToken, requireStudent } from "../middleware/auth.js";
import { scopedStore, examGate } from "../classAccess.js";
const original = createExamService(db);
function service(req) {
  return req.user.cid
    ? createExamService(req.db, examGate(db, req.user.cid, req.user))
    : original;
}
export async function closeExpired() {
  await original.closeExpired();
  const due = await db
    .collectionGroup("activeExams")
    .where("endsAt", "<=", Date.now())
    .limit(50)
    .get();
  const rooms = new Map();
  for (const doc of due.docs) {
    const room = doc.ref.parent.parent;
    if (room?.parent.id === "classrooms") rooms.set(room.id, room);
  }
  await Promise.all(
    [...rooms.values()].map((room) =>
      createExamService(scopedStore(db, room)).closeExpired(),
    ),
  );
}

const router = Router();
router.use(verifyToken);
const wrap = (handler) => async (req, res) => {
  try {
    res.set("Cache-Control", "no-store").json(await handler(req));
  } catch (err) {
    if (!err.status) console.error("Exam request failed", err.code);
    res
      .status(err.status || 503)
      .json({
        error: err.status
          ? err.message
          : "Exam service unavailable. Please retry.",
      });
  }
};
router.post("/audience", wrap((req) => manageClassExam(db, req.user, req.body)));
router.use(requireStudent);
router.get("/assigned", wrap((req) => assignedExams(req.db, req.user)));
router.post(
  "/:quizId/:action",
  wrap((req) =>
    service(req).run(
      req.user.uid,
      req.params.quizId,
      req.params.action,
      req.body,
    ),
  ),
);
router.get(
  "/results/:id",
  wrap((req) => service(req).results(req.user.uid, req.params.id)),
);
export default router;
