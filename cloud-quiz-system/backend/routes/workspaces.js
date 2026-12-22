import process from "node:process";
import { deliverInvitation, deliverStudents } from "../invitationMail.js";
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
  rateLimit({
    windowMs: 60000,
    max: 6,
    keyGenerator: (req) => req.user.uid,
    skip: (req) => req.body?.action !== "studentReminder" &&
      !(req.body?.action === "roster" && req.body.notify === true),
    message: { error: "Wait a minute before sending another student invitation." },
  }),
  async (req, res) => {
    res.set("Cache-Control", "no-store");
    try {
      const result = await run(req.user, req.body);
      // Transactions can retry. Send only after commit.
      if (["invite", "inviteTeacher"].includes(req.body.action))
        result.delivery = await deliverInvitation(result, process.env);
      if (result.studentInvite) {
        result.mail = await deliverStudents(result.studentInvite, process.env);
        delete result.studentInvite;
      }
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
