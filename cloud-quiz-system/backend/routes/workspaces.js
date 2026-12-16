import { Router } from "express";
import rateLimit from "express-rate-limit";
import { db } from "../firebase-admin.js";
import { identity } from "../middleware/auth.js";
import { workspaceService } from "../workspaceService.js";
const router = Router();
const run = workspaceService(db);
router.post(
  "/",
  identity,
  rateLimit({
    windowMs: 60000,
    max: 45,
    keyGenerator: (req) => req.user.uid,
    message: { error: "Wait a minute and retry." },
  }),
  async (req, res) => {
    res.set("Cache-Control", "no-store");
    try {
      res.json(await run(req.user, req.body));
    } catch (err) {
      if (!err.status) console.error("Workspace request failed", err.code);
      res.status(err.status || 503).json({
        error: err.status
          ? err.message
          : "Workspace unavailable. Retry in a moment.",
      });
    }
  },
);
export default router;
