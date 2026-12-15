import { Router } from "express";
import { createExamService } from "../examService.js";
import { db } from "../firebase-admin.js";
import { verifyToken, requireStudent } from "../middleware/auth.js";
export const { run, results, closeExpired } = createExamService(db);

const router = Router();
router.use(verifyToken, requireStudent);
const wrap = (handler) => async (req, res) => {
  try {
    res.set("Cache-Control", "no-store").json(await handler(req));
  } catch (err) {
    if (!err.status) console.error("Exam request failed", err.code);
    res
      .status(err.status || 503)
      .json({ error: err.status ? err.message : "Exam service unavailable. Please retry." });
  }
};
router.post(
  "/:quizId/:action",
  wrap((req) => run(req.user.uid, req.params.quizId, req.params.action, req.body)),
);
router.get(
  "/results/:id",
  wrap((req) => results(req.user.uid, req.params.id)),
);
export default router;
