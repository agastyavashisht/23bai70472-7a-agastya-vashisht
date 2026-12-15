import { Router } from "express";
import { db } from "../firebase-admin.js";
import { generateMCQs, getTutorExplanation, getAdaptiveDifficulty } from "../gemini.js";
import { verifyToken, requireTeacher, requireStudent } from "../middleware/auth.js";

const router = Router();
async function owned(req, res, next) {
  const id = req.params.quizId || req.body?.quizId;
  if (typeof id !== "string" || !id || id.includes("/"))
    return res.status(400).json({ error: "Choose a quiz." });
  try {
    const quiz = await db.collection("quizzes").doc(id).get();
    if (quiz.data()?.createdBy !== req.user.uid)
      return res.status(403).json({ error: "Quiz unavailable." });
    next();
  } catch {
    return res.status(503).json({ error: "Unable to load quiz." });
  }
}

/* ============================================================
   POST /api/ai/generate-quiz
   Teacher uploads syllabus → Groq generates MCQs
   Body: { syllabusText, count, difficulty, topic, quizId?,
           generateFrom: 'syllabus'|'unit'|'topic',
           unitName?, customTopic? }
============================================================ */
router.post("/generate-quiz", verifyToken, requireTeacher, owned, async (req, res) => {
  const {
    syllabusText,
    count = 10,
    difficulty = "mixed",
    topic = "",
    quizId,
    generateFrom = "syllabus",
    unitName,
    customTopic,
  } = req.body;

  if (!syllabusText || syllabusText.trim().length < 3) {
    return res.status(400).json({ error: "Please enter some syllabus content" });
  }

  if (count < 1 || count > 30) {
    return res.status(400).json({ error: "Question count must be between 1 and 30" });
  }

  try {
    // Build focused content based on generateFrom mode
    let focusedContent = syllabusText;
    let focusTopic = topic;

    if (generateFrom === "unit" && unitName) {
      // Extract just the unit section from full syllabus
      focusedContent = syllabusText;
      focusTopic = `${topic} - ${unitName}`;
    } else if (generateFrom === "topic" && customTopic) {
      focusedContent = `Topic: ${customTopic}\n\nContext from syllabus:\n${syllabusText}`;
      focusTopic = customTopic;
    }

    const questions = await generateMCQs(focusedContent, count, difficulty, focusTopic);

    // If quizId provided, save as draft questions (status: pending_review)
    if (quizId) {
      // Verify teacher owns this quiz
      const quizDoc = await db.collection("quizzes").doc(quizId).get();
      if (!quizDoc.exists || quizDoc.data().createdBy !== req.user.uid) {
        return res.status(403).json({ error: "Quiz not found or unauthorized" });
      }

      const batch = db.batch();
      const savedQuestions = [];

      for (const q of questions) {
        const ref = db.collection("quizzes").doc(quizId).collection("ai_drafts").doc();
        batch.set(ref, {
          ...q,
          status: "pending_review", // teacher must approve before publishing
          generatedAt: Date.now(),
          generatedBy: req.user.uid,
        });
        savedQuestions.push({ id: ref.id, ...q });
      }

      await batch.commit();

      return res.json({
        success: true,
        questions: savedQuestions,
        message: `${questions.length} questions generated and saved as drafts. Review and publish them.`,
      });
    }

    // Otherwise just return questions without saving
    res.json({ success: true, questions });
  } catch (err) {
    console.error("Generate quiz error:", err);

    if (err.message?.includes("JSON")) {
      return res.status(500).json({ error: "AI returned invalid format. Please try again." });
    }

    res.status(500).json({ error: "Failed to generate questions: " + err.message });
  }
});

/* ============================================================
   POST /api/ai/publish-all
   Publish ALL pending draft questions for a quiz in one batch
   Body: { quizId, questions: [{ draftId, edits? }] }
============================================================ */

async function publish(req, res) {
  const quiz = db.collection("quizzes").doc(req.body.quizId);
  const list = req.body.questions || [req.body];
  if (
    !Array.isArray(list) ||
    !list.length ||
    list.length > 30 ||
    new Set(list.map((a) => a?.draftId)).size !== list.length ||
    list.some((x) => typeof x?.draftId !== "string" || !x.draftId || x.draftId.includes("/"))
  )
    return res.status(400).json({ error: "Invalid draft selection." });
  try {
    const ids = await db.runTransaction(async (tx) => {
      const drafts = await tx.getAll(...list.map((x) => quiz.collection("ai_drafts").doc(x.draftId)));
      return drafts.map((d, i) => {
        const source = d.data();
        if (source?.status === "published") return { draftId: d.id, liveId: source.liveId };
        if (source?.status !== "pending_review") throw Error("Draft no longer pending");
        const { questionText, options, correctIndex, topic, difficulty, explanation } = {
          ...source,
          ...list[i].edits,
        };
        if (
          !questionText?.trim() ||
          !Array.isArray(options) ||
          options.length < 2 ||
          options.some((x) => !x?.trim()) ||
          !Number.isInteger(correctIndex) ||
          !options[correctIndex]
        )
          throw Error("Invalid answer");
        const live = quiz.collection("questions").doc();
        tx.create(live, {
          questionText,
          options,
          correctIndex,
          topic: topic || "",
          difficulty: difficulty || "",
          explanation: explanation || "",
          publishedAt: Date.now(),
          publishedBy: req.user.uid,
        });
        tx.update(d.ref, { status: "published", liveId: live.id });
        return { draftId: d.id, liveId: live.id };
      });
    });
    res.json({ success: true, ids, published: ids.length, questionId: ids[0].liveId });
  } catch {
    res
      .status(409)
      .json({ error: "Could not add these questions. Check the drafts and their answers." });
  }
}
router.post("/publish-all", verifyToken, requireTeacher, owned, publish);
router.post("/publish-question", verifyToken, requireTeacher, owned, publish);
router.delete("/reject-question", verifyToken, requireTeacher, owned, async (req, res) => {
  const { quizId, draftId } = req.body;
  if (typeof draftId !== "string" || !draftId || draftId.includes("/"))
    return res.status(400).json({ error: "Choose a draft." });
  const ref = db.collection("quizzes").doc(quizId).collection("ai_drafts").doc(draftId);
  try {
    await db.runTransaction(async (tx) => {
      const draft = await tx.get(ref);
      if (draft.data()?.status !== "pending_review") throw Error("Already reviewed");
      tx.update(ref, { status: "rejected" });
    });
    res.json({ success: true });
  } catch {
    res.status(409).json({ error: "Unable to reject this draft. Refresh the list." });
  }
});
router.get("/drafts/:quizId", verifyToken, requireTeacher, owned, async (req, res) => {
  const { quizId } = req.params;

  try {
    const snapshot = await db
      .collection("quizzes")
      .doc(quizId)
      .collection("ai_drafts")
      .where("status", "==", "pending_review")
      .get();

    const drafts = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
    res.json({ drafts });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/* ============================================================
   POST /api/ai/tutor
   Student asks AI tutor a question about a quiz answer
   Body: { question, studentAnswer, correctAnswer, explanation, userQuery }
============================================================ */
router.post("/tutor", verifyToken, requireStudent, async (req, res) => {
  const { question, studentAnswer, correctAnswer, explanation, userQuery, mode, context, history } =
    req.body;
  if (typeof userQuery !== "string" || userQuery.trim().length < 3 || userQuery.length > 4000) {
    return res.status(400).json({ error: "Enter a question between 3 and 4000 characters." });
  }
  if (typeof question !== "string" || !question.trim())
    return res.status(400).json({ error: "Question context required" });
  const clean = (value, limit) => (typeof value === "string" ? value.slice(0, limit) : "");
  const safeHistory = Array.isArray(history)
    ? history
        .slice(-8)
        .filter((m) => m && ["user", "assistant"].includes(m.role) && typeof m.content === "string")
        .map((m) => ({ role: m.role, content: clean(m.content, 2500) }))
    : [];
  try {
    const response = await getTutorExplanation(
      clean(question, 2000),
      clean(studentAnswer, 2000) || "Not answered",
      clean(correctAnswer, 2000),
      clean(explanation, 4000),
      userQuery.trim(),
      {
        mode: mode === "study" ? "study" : "quiz",
        context: clean(context, 10000),
        history: safeHistory,
      },
    );
    try {
      await db.collection("tutor_interactions").add({
        studentId: req.user.uid,
        question: clean(question, 2000),
        userQuery: userQuery.trim(),
        response,
        timestamp: Date.now(),
      });
    } catch (logError) {
      console.warn("Tutor analytics unavailable:", logError.message);
    }
    res.json({ success: true, response });
  } catch (err) {
    console.error("Tutor error:", err);
    if (err.status === 429)
      return res
        .status(429)
        .json({ error: "AI rate limit reached. Try again in a minute or ask for a shorter answer." });
    res.status(500).json({ error: "AI tutor unavailable. Please try again." });
  }
});

/* ============================================================
   POST /api/ai/adaptive-next
   Get next question difficulty based on student performance
   Body: { correctCount, totalCount, currentDifficulty, quizId }
============================================================ */
router.post("/adaptive-next", verifyToken, requireStudent, async (req, res) => {
  const { correctCount, totalCount, currentDifficulty, quizId } = req.body;

  const nextDifficulty = getAdaptiveDifficulty(correctCount, totalCount, currentDifficulty);

  res.json({
    nextDifficulty,
    accuracy: totalCount > 0 ? Math.round((correctCount / totalCount) * 100) : 0,
  });
});

export default router;
