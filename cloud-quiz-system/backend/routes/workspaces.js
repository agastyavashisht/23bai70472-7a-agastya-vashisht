import process from "node:process";
import { deliverInvitation } from "../invitationMail.js";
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
  rateLimit({
    windowMs: 60000,
    max: 8,
    keyGenerator: (req) => req.user.uid,
    skip: (req) => !["invite", "inviteTeacher"].includes(req.body?.action),
    message: { error: "Please wait a minute before inviting more teachers." },
  }),
  async (req, res) => {
    res.set("Cache-Control", "no-store");
    try {
      const result = await run(req.user, req.body);
      // Transactions can retry. Send only after commit.
      if (["invite", "inviteTeacher"].includes(req.body.action))
        result.delivery = await deliverInvitation(result, process.env);
      res.json(result);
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
