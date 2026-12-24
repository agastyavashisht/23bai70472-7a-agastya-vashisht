import "dotenv/config";
import process from "node:process";
import express from "express";
import cors from "cors";
import { frontendOrigins } from "./frontendOrigins.js";
import rateLimit from "express-rate-limit";
import aiRoutes from "./routes/ai.js";
import syllabusRoutes from "./routes/syllabus.js";
import subjectRoutes from "./routes/subjects.js";

import workspaces from "./routes/workspaces.js";
import exams, { closeExpired } from "./routes/exams.js";
const app = express();
if (process.env.RENDER === "true") app.set("trust proxy", 1);
const PORT = process.env.PORT || 5000;

// ── CORS ──────────────────────────────────────────────────────
app.use(cors({ origin: frontendOrigins(process.env) }));

// ── Body Parser ───────────────────────────────────────────────
// Quiz answers have a much smaller budget than syllabus uploads.
app.use("/api/exams", express.json({ limit: "512kb" }));
app.use(express.json({ limit: "15mb" })); // Allow base64 images + large syllabus

// ── Rate Limiting ─────────────────────────────────────────────
// Only limit actual AI generation calls (Groq API), not Firestore operations
const aiGenerateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 5, // 5 generation requests per minute
  message: { error: "Too many requests. Please wait a moment." },
  skip: (req) => {
    // Only rate-limit the generation and tutor endpoints, not publish/reject/drafts
    const limited = ["/generate-quiz", "/tutor"];
    return !limited.some((path) => req.path.startsWith(path));
  },
});

// ── Routes ────────────────────────────────────────────────────
app.use("/api/workspaces",workspaces);
app.use("/api/exams", exams);
app.use("/api/ai", aiGenerateLimiter, aiRoutes);
app.use("/api/syllabus", syllabusRoutes);
app.use("/api/subjects", subjectRoutes);

// Health check
app.get("/health", (req, res) => {
  res.json({ status: "ok", invitations: "teacher-student-v1", timestamp: new Date().toISOString() });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: "Route not found" });
});

// Global error handler
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err.type === "entity.too.large")
    return res.status(413).json({ error: "Request too large. Shorten notes or reduce the upload size." });
  if (err.type === "entity.parse.failed")
    return res.status(400).json({ error: "Invalid request format." });
  console.error("Unhandled error:", err.code || err.name);
  res.status(500).json({ error: "Internal server error" });
});

// Backfill expired exams on startup and while the service is awake.
let sweeping = false;
async function sweep() {
  if (sweeping) return;
  sweeping = true;
  try {
    await closeExpired();
  } catch (e) {
    console.error("Could not finalize expired exams", e.code);
  } finally {
    sweeping = false;
  }
}
setInterval(sweep, 60000).unref();
sweep();
app.listen(PORT, () => {
  console.log(`✅ Quiz AI Backend running on http://localhost:${PORT}`);
  console.log(
    `   Groq API: ${process.env.GROQ_API_KEY ? "✓ configured" : "✗ missing GROQ_API_KEY"}`,
  );
  console.log(
    `   Firebase:   ${process.env.FIREBASE_PROJECT_ID ? "✓ configured" : "✗ missing FIREBASE_PROJECT_ID"}`,
  );
});
