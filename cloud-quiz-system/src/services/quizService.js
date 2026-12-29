import { quizGroups } from "../utils/quickAccess";
import {
  collection,
  addDoc,
  getDocs,
  doc,
  getDoc,
  query,
  where,
  updateDoc,
  deleteDoc,
  writeBatch,
  onSnapshot,
} from "firebase/firestore";
import { db } from "../firebase/firebase";
import { apiFetch } from "./api";

export async function assignedQuizzes(quizzes) {
  if (!quizzes.some((q) => q.singleAttempt && q.audience)) return quizzes;
  const { ids, active } = await apiFetch("/api/exams/assigned");
  const visible = new Set([...ids, ...active]);
  const running = new Set(active);
  return quizzes
    .filter((q) => !q.singleAttempt || q.audience !== "selected" || visible.has(q.id))
    .map((q) => running.has(q.id) ? { ...q, resume: true } : q);
}

export const createQuiz = async (quizData) => {
  const ref = await addDoc(collection(db, "quizzes"), {
    ...quizData,
    status: "draft",
    createdAt: Date.now(),
  });
  return ref.id;
};

export const addQuestionToQuiz = async (quizId, questionData) => {
  if (!quizId) throw new Error("Quiz ID missing");
  await addDoc(collection(db, "quizzes", quizId, "questions"), {
    ...questionData,
    createdAt: Date.now(),
  });
};

export const getAllQuizzes = async () => {
  const snap = await getDocs(collection(db, "quizzes"));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
};

export const getQuizById = async (quizId) => {
  const snap = await getDoc(doc(db, "quizzes", quizId));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
};

export const getQuizQuestions = async (quizId) => {
  const snap = await getDocs(collection(db, "quizzes", quizId, "questions"));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
};

export function watchStudentDashboard(uid, receive, fail) {
  let quizzes, attempts, version = 0;
  const emit = () => {
    if (quizzes && attempts) receive([quizzes, attempts]);
  };
  const rows = (snap) => snap.docs.map((d) => ({ ...d.data(), id: d.id }));
  const a = onSnapshot(
    db.type === "document"
      ? query(collection(db, "quizzes"), where("status", "==", "published"))
      : collection(db, "quizzes"),
    (snap) => {
      const current = ++version;
      assignedQuizzes(rows(snap)).then((list) => {
        if (current !== version) return;
        quizzes = list;
        emit();
      }).catch((err) => {
        if (current === version) fail(err);
      });
    },
    fail,
  );
  const b = onSnapshot(
    query(collection(db, "attempts"), where("studentId", "==", uid)),
    (snap) => {
      attempts = rows(snap);
      emit();
    },
    fail,
  );
  return () => {
    version++;
    a();
    b();
  };
}
export async function getQuizAttempts(quizId) {
  const snap = await getDocs(
    query(collection(db, "attempts"), where("quizId", "==", quizId)),
  );
  return snap.docs.map((d) => ({ ...d.data(), id: d.id }));
}
export async function getAttemptsByTeacher(teacherId, quizzes) {
  const mine = (quizzes || (await getAllQuizzes())).filter(
    (q) => q.createdBy === teacherId,
  );
  // Classroom teachers can read attempts in their own class. The legacy rules
  // authorize one quiz at a time, so keep the per-quiz query in that workspace.
  if (db.type === "document") {
    const groups = quizGroups(mine, teacherId);
    const rows = [];
    for (let i = 0; i < groups.length; i += 4) {
      const snapshots = await Promise.all(groups.slice(i, i + 4).map(ids =>
        getDocs(query(collection(db, "attempts"), where("quizId", "in", ids))),
      ));
      for (const snapshot of snapshots) {
        for (const d of snapshot.docs) rows.push({ ...d.data(), id: d.id });
      }
    }
    return rows;
  }
  const results = [];
  for (let i = 0; i < mine.length; i += 8)
    results.push(
      ...(
        await Promise.all(
          mine.slice(i, i + 8).map((q) => getQuizAttempts(q.id)),
        )
      ).flat(),
    );
  return results;
}
export const updateQuiz = async (quizId, quizData) => {
  await updateDoc(doc(db, "quizzes", quizId), {
    ...quizData,
    updatedAt: Date.now(),
  });
  return true;
};

export async function deleteQuiz(quizId) {
  const batch = writeBatch(db.firestore || db);
  for (const group of ["questions", "ai_drafts"]) {
    const snap = await getDocs(collection(db, "quizzes", quizId, group));
    snap.docs.forEach((d) => batch.delete(d.ref));
  }
  batch.delete(doc(db, "quizzes", quizId));
  await batch.commit();
}
export const deleteAllQuizzesByTeacher = async (teacherId) => {
  const all = await getAllQuizzes();
  const mine = all.filter((q) => q.createdBy === teacherId);
  await Promise.all(mine.map((q) => deleteQuiz(q.id)));
  return mine.length;
};

export const deleteQuestion = async (quizId, questionId) => {
  await deleteDoc(doc(db, "quizzes", quizId, "questions", questionId));
  return true;
};

export const updateQuestion = async (quizId, questionId, questionData) => {
  await updateDoc(doc(db, "quizzes", quizId, "questions", questionId), {
    ...questionData,
    updatedAt: Date.now(),
  });
  return true;
};

export async function getStudentAttempts(studentId) {
  const attempts = query(
    collection(db, "attempts"),
    where("studentId", "==", studentId),
  );
  const snapshot = await getDocs(attempts);
  return snapshot.docs.map((entry) => ({ ...entry.data(), id: entry.id }));
}

export async function appendQuestions(quizId, rows) {
  if (!rows.length || rows.length > 400) throw Error("Choose 1–400 questions.");
  const batch = writeBatch(db.firestore || db);
  const added = rows.map(q => {
    const id = crypto.randomUUID();
    const data = {
      questionText: q.questionText.trim(), options: q.options.map(value => value.trim()),
      correctIndex: Number(q.correctIndex), explanation: q.explanation || "",
      difficulty: q.difficulty || "", createdAt: Date.now(),
    };
    batch.set(doc(db, "quizzes", quizId, "questions", id), data);
    return { ...data, id };
  });
  await batch.commit();
  return added;
}

export async function duplicateQuiz(quizId, uid) {
  const source = await getQuizById(quizId);
  if (!source || source.createdBy !== uid) throw Error("Quiz unavailable.");
  const rows = await getQuizQuestions(quizId);
  if (rows.length > 400) throw Error("Use the question bank to copy this quiz in smaller groups.");
  // Question write rules require an existing parent owned by this teacher.
  const copy = await createQuiz({
    title: ("Copy of " + source.title).slice(0,120), topic: source.topic || "",
    duration: source.duration, subjectId: source.subjectId || null, createdBy: uid,
    singleAttempt: !!source.singleAttempt, deadline: null,
    shuffleQuestions: !!source.shuffleQuestions, shuffleOptions: !!source.shuffleOptions,
    drawCount: source.drawCount || 0,
  });
  if (rows.length) {
    try { await appendQuestions(copy, rows); }
    catch { throw Error("Draft created, but the question copy was not confirmed. Check My quizzes before retrying."); }
  }
  return copy;
}
