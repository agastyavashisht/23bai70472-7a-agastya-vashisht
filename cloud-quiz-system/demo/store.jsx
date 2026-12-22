import { createContext } from "react";
import { candidateList, prepareExam, canTake } from "../backend/examAudience.js";
import { exitPreview } from "./entry";
import { begin, checkpoint, grade, publicSession } from "../backend/examLogic";
export const auth = {},
  db = {},
  AuthContext = createContext({});
let serial = 200;
const id = () => String(++serial),
  now = Date.now(),
  day = 86400000;
const names = [
  "Riya Shah",
  "Aditya Roy",
  "Meera Das",
  "Aarav Seth",
  "Ira Jain",
  "Maya Sen",
  "Nisha Gupta",
  "Kabir Rao",
  "Anil Shah",
  "Leena Khanna",
  "Neha Rana",
  "Avni Joshi",
  "Shiv Patel",
  "Yash Singh",
  "Amir Khan",
  "Nitin Pal",
];
const people = names.map((name, i) => ({
  id: "s" + i,
  displayName: name,
  email: name.toLowerCase().replace(" ", ".") + "@example.edu",
  role: "student",
}));

const pool = [
  [
    "Which device forwards packets between different networks?",
    "Router",
    "Hub",
    "Repeater",
    "Bridge",
    "Routers use network-layer addresses to select a path.",
  ],
  [
    "Which protocol provides reliable, ordered delivery?",
    "TCP",
    "UDP",
    "ARP",
    "ICMP",
    "TCP uses acknowledgments and sequence numbers.",
  ],
  [
    "Which service resolves a domain name to an IP address?",
    "DNS",
    "FTP",
    "SMTP",
    "DHCP",
    "DNS maps names to records including IP addresses.",
  ],
  [
    "Which layer uses MAC addresses?",
    "Data link",
    "Application",
    "Transport",
    "Physical",
    "Ethernet frames use MAC addresses.",
  ],
  [
    "How many bits are in an IPv4 address?",
    "32",
    "16",
    "48",
    "128",
    "IPv4 uses four octets.",
  ],
  [
    "What is the default HTTPS port?",
    "443",
    "21",
    "22",
    "80",
    "HTTPS normally uses port 443.",
  ],
  [
    "What identifies an application endpoint in TCP?",
    "Port",
    "MAC address",
    "Cable",
    "Subnet mask",
    "Ports help route data to applications.",
  ],
  [
    "Which tool tests network reachability?",
    "Ping",
    "Zip",
    "Sort",
    "Print",
    "Ping sends ICMP echo requests.",
  ],
];
function question(i) {
  const row = pool[i % pool.length],
    opts = row.slice(1, 5),
    correctIndex = i % 4;
  opts.splice(correctIndex, 0, opts.shift());
  return {
    id: id(),
    questionText: row[0],
    options: opts,
    correctIndex,
    explanation: row[5],
    difficulty: ["easy", "medium", "hard"][i % 3],
  };
}

export const users = [
  ...["teacher", "student", "admin"].map((role, i) => ({
    id: role,
    name: ["Dr. Mehra", "Ananya Patel", "Arun Jain"][i],
    displayName: ["Dr. Mehra", "Ananya Patel", "Arun Jain"][i],
    email: role + "@example.edu",
    role,
  })),
  ...people,
].map((u, i) => ({ ...u, approved: i < 16, createdAt: now - day * (20 - i) }));
export const signOut = () => {
  auth.currentUser = null;
  exitPreview(location);
};
export const getApp = () => ({ options: {} }),
  initializeApp = () => ({}),
  initializeAuth = () => ({}),
  inMemoryPersistence = {},
  deleteApp = async () => {},
  deleteUser = async () => {},
  sendEmailVerification = async () => {},
  createUserWithEmailAndPassword = async () => ({ user: { uid: id() } });
export const loadFaceDetectionModel = async () => false,
  detectFaces = async () => [],
  analyzeSuspiciousActivity = () => ({});
let subjects = [
  {
    id: "cs",
    name: "Computer networks",
    description: "Network protocols and the internet",
    createdBy: "teacher",
    colorIndex: 1,
    createdAt: now - day * 30,
  },
];
let units = {
  cs: [
    {
      id: "unit",
      name: "Network basics",
      content: "IP addresses, TCP and DNS",
      unitNumber: 1,
    },
  ],
};
let quizzes = [
  "Network fundamentals",
  "Internet protocols",
  "Routing practice",
].map((title, i) => ({
  id: "q" + i,
  title,
  topic: "Computer networks",
  subjectId: "cs",
  unitId: "unit",
  createdBy: "teacher",
  createdAt: now - day * (i + 2),
  duration: 20,
  deadline: now + day * (i + 1),
  status: i === 2 ? "draft" : "published",
}));
let attempts = people.slice(0, 10).map((u, i) => ({
  id: id(),
  studentId: u.id,
  quizId: "q0",
  teacherId: "teacher",
  quizTitle: quizzes[0].title,
  total: 8,
  score: 3 + (i % 6),
  submittedAt: now - i * 3600000,
  suspiciousActivity: i === 2,
  activityCount: i === 2 ? 6 : 0,
}));
let data = {
  users,
  quizzes,
  attempts,
  announcements: [],
  studyGroups: [
    {
      id: "group",
      name: "Networks study group",
      createdBy: "student",
      createdAt: now,
    },
  ],
};
for (const q of quizzes)
  data["quizzes/" + q.id + "/questions"] = Array.from({ length: 8 }, (_, i) =>
    question(i),
  );
const rows = (ref) => (data[ref.path] ??= []);
const listeners = new Set(),
  notify = () => listeners.forEach((fn) => fn());
export const collection = (_, ...parts) => ({ path: parts.join("/") }),
  doc = (_, ...parts) => ({
    path: parts.slice(0, -1).join("/"),
    id: parts.at(-1),
  });
export const serverTimestamp = () => Date.now(),
  where = (key, op, value) => (a) =>
    a.filter((r) =>
      op === "array-contains"
        ? r[key]?.includes(value)
        : op === "in"
          ? value.includes(r[key])
          : r[key] === value,
    ),
  orderBy = (key, dir) => (a) =>
    a.sort((x, y) => (x[key] - y[key]) * (dir === "desc" ? -1 : 1)),
  limit = (n) => (a) => a.slice(0, n),
  query = (ref, ...ops) => ({ ...ref, ops });
function snapshot(ref) {
  if (ref.id) {
    let value = rows(ref).find((v) => v.id === ref.id);
    if (
      activeRoom?.role === "student" &&
      ref.path === "quizzes" &&
      value?.status !== "published"
    )
      value = undefined;
    if (value && ref.path === "quizzes" && sessions.has(sessionKey(ref.id))) {
      value = {
        ...value,
        practiceEndsAt: sessions.get(sessionKey(ref.id)).endsAt,
      };
    }
    return {
      id: ref.id,
      ref,
      exists: () => !!value,
      data: () => value && structuredClone(value),
    };
  }
  let list = (ref.ops || []).reduce((a, fn) => fn(a), [...rows(ref)]);
  if (activeRoom?.role === "student" && ref.path === "quizzes")
    list = list.filter((q) => q.status === "published");
  const docs = list.map((v) => snapshot({ path: ref.path, id: v.id }));
  return {
    docs,
    empty: !docs.length,
    size: docs.length,
    forEach: (fn) => docs.forEach(fn),
  };
}
export const getDocs = async (ref) => snapshot(ref),
  getDoc = getDocs;
export function onSnapshot(ref, callback) {
  const fn = () => callback(snapshot(ref));
  listeners.add(fn);
  fn();
  return () => listeners.delete(fn);
}
function write(ref, value, merge) {
  const list = rows(ref),
    i = list.findIndex((v) => v.id === ref.id);
  if (value === null) {
    if (i >= 0) list.splice(i, 1);
  } else
    list[i < 0 ? list.length : i] = {
      ...(merge && list[i]),
      ...value,
      id: ref.id,
    };
  notify();
  return ref;
}
export const addDoc = async (ref, v) => write({ ...ref, id: id() }, v),
  setDoc = async (ref, v, opt) => write(ref, v, opt?.merge),
  updateDoc = async (ref, v) => write(ref, v, true),
  deleteDoc = async (ref) => write(ref, null);
export function writeBatch() {
  const ops = [];
  return {
    update: (r, v) => ops.push(() => write(r, v, true)),
    delete: (r) => ops.push(() => write(r, null)),
    set: (r, v) => ops.push(() => write(r, v)),
    commit: async () => ops.forEach((fn) => fn()),
  };
}
let sessions = new Map(),
  timers = new Map(),
  reviews = new Map(),
  drafts = new Map();

const snapshots = new Map();
// Build independent classroom snapshots from fictional records only.
const tourBase = structuredClone({ data, quizzes, attempts, subjects, units });
export function seedPracticeRoom(id, offset, count, teacher) {
  const snapshot = structuredClone(tourBase);
  snapshot.attempts.splice(count);
  snapshot.attempts.splice(0, offset);
  snapshot.quizzes.splice(offset ? 2 : 3);
  for (const q of [...snapshot.quizzes, ...snapshot.subjects])
    q.createdBy = teacher;
  for (const a of snapshot.attempts) a.teacherId = teacher;
  snapshots.set(id, {
    ...snapshot,
    sessions: new Map(),
    drafts: new Map(),
    reviews: new Map(),
  });
  return { quizzes: snapshot.quizzes, attempts: snapshot.attempts };
}
let activeRoom = null;
export function changePracticeRoom(room, roster = [], notices = []) {
  for (const timer of timers.values()) clearTimeout(timer);
  timers.clear();
  snapshots.set(activeRoom?.id || "default", {
    data,
    quizzes,
    attempts,
    subjects,
    units,
    sessions,
    drafts,
    reviews,
  });
  const key = room?.id || "default";
  const old = snapshots.get(key);
  if (old)
    ({ data, quizzes, attempts, subjects, units, sessions, drafts, reviews } =
      old);
  else {
    quizzes = [];
    attempts = [];
    subjects = [];
    units = {};
    sessions = new Map();
    drafts = new Map();
    reviews = new Map();
    data = { quizzes, attempts, users: [], announcements: [], studyGroups: [] };
  }
  activeRoom = room;
  if (room) {
    data.users = roster;
    for (const asset of [...quizzes, ...subjects])
      asset.createdBy = room.teacher;
    data.announcements = notices;
  }
  for (const session of sessions.values())
    scheduleDeadline(session.quizId, session.id);
}
export function practiceRecords() {
  return { attempts, quizzes, examAudiences: data.examAudiences || [], activeExams: [...sessions.values()] };
}

const sessionKey = (qid, uid = activeRoom?.actorId || "student") =>
  JSON.stringify([uid, qid]);
function recordGrade(s, time, store) {
  const result = grade(s, time);
  const attempt = { ...result.attempt, id: s.id };
  store.attempts.push(attempt);
  store.reviews.set(s.id, { ...result.attempt, ...result.review });
  store.sessions.delete(sessionKey(s.quizId, s.studentId));
  return attempt;
}
// A classroom that is no longer on screen still owns its deadlines.
export function expirePracticeRooms(sync) {
  const now = Date.now();
  for (const [cid, stored] of snapshots) {
    if (cid === "default" || cid === activeRoom?.id) continue;
    for (const exam of stored.sessions.values()) {
      if (exam.endsAt <= now) sync(cid, exam, recordGrade(exam, now, stored));
    }
  }
}
function finish(s, time) {
  const key = sessionKey(s.quizId, s.studentId);
  recordGrade(s, time, { attempts, reviews, sessions });
  clearTimeout(timers.get(key));
  timers.delete(key);
  notify();
  return { resultId: s.id };
}
function scheduleDeadline(quizId, attemptId) {
  const current = [...sessions.values()].find(
    (s) => s.id === attemptId && s.quizId === quizId,
  );
  if (!current) return;
  const t = Date.now();
  if (t >= current.endsAt) return finish(current, t);
  timers.set(
    sessionKey(quizId, current.studentId),
    setTimeout(
      () => scheduleDeadline(quizId, attemptId),
      Math.min(current.endsAt - t, 2147483647),
    ),
  );
}
export async function examRequest(quizId, action, input = {}) {
  const t = Date.now();
  if (activeRoom && activeRoom.role !== "student")
    throw Error("Open this quiz as an enrolled student.");
  const student = activeRoom?.actorId || "student";
  const sessionId = sessionKey(quizId, student);
  let s = sessions.get(sessionId);
  const completed = attempts.find(
    (a) => a.quizId === quizId && a.studentId === student && a.reviewAfter,
  );
  if (completed && quizzes.find((q) => q.id === quizId)?.singleAttempt)
    return { resultId: completed.id };
  if (
    input.id &&
    reviews.get(input.id)?.quizId === quizId &&
    reviews.get(input.id)?.studentId === student
  )
    return { resultId: input.id };
  if (!s && action === "start") {
    if (input.id) throw Error("This attempt is no longer available. Check your results.");
    const quiz = quizzes.find((q) => q.id === quizId);
    const list = data.examAudiences?.find((a) => a.id === quizId);
    if (activeRoom && quiz && !canTake(quiz, activeRoom, student, list?.students))
      throw Error("You need your teacher’s approval for this exam.");
    s = begin(
      quizzes.find((q) => q.id === quizId),
      structuredClone(data["quizzes/" + quizId + "/questions"] || []),
      student,
      id(),
      t,
    );
  }
  if (!s || (action !== "start" && input.id !== s.id))
    throw Error("Restart the practice quiz.");
  s = checkpoint(s, input, t);
  sessions.set(sessionId, s);
  if (action === "submit" || t >= s.endsAt) return finish(s, t);
  if (!timers.has(sessionId)) {
    const expired = scheduleDeadline(quizId, s.id);
    if (expired) return expired;
  }
  return publicSession(s, t);
}
export async function apiFetch(path, options = {}) {
  const [, , service, key, action, item] = path.split("/");
  const body = typeof options.body === "string" ? JSON.parse(options.body) : {};
  const method = options.method || "GET";
  if (path === "/api/exams/assigned" && activeRoom?.role === "student") {
    const uid = activeRoom.actorId;
    return {
      ids: (data.examAudiences || []).filter((a) => a.students.includes(uid)).map((a) => a.id),
      active: [...sessions.values()].filter((s) => s.studentId === uid).map((s) => s.quizId),
    };
  }
  if (path === "/api/exams/audience") {
    if (activeRoom?.role !== "teacher") throw Error("Open a class as its teacher.");
    const students = candidateList(data.users);
    const quiz = quizzes.find((q) => q.id === body.quizId);
    if (body.quizId && (!quiz || quiz.createdBy !== activeRoom.actorId))
      throw Error("Quiz unavailable.");
    const lists = data.examAudiences ||= [];
    if (body.action === "read") return {
      students, mode: quiz?.audience ?? "all",
      selected: lists.find((a) => a.id === quiz?.id)?.students ?? [],
    };
    if (body.publish && !data["quizzes/" + quiz?.id + "/questions"]?.length)
      throw Error("Add questions before publishing.");
    const result = prepareExam(body, students, quiz, Date.now());
    const quizId = quiz?.id || id();
    data.examAudiences = lists.filter((a) => a.id !== quizId);
    if (result.students.length) data.examAudiences.push({ id: quizId, students: result.students });
    write({ path: "quizzes", id: quizId }, quiz ? result.fields : {
      ...result.fields, createdBy: activeRoom.actorId, createdAt: Date.now(), status: "draft",
    }, true);
    return { id: quizId };
  }
  if (service === "exams" && key === "results" && reviews.has(action)) {
    const r = reviews.get(action);
    if (
      activeRoom &&
      (activeRoom.role !== "student" || r.studentId !== activeRoom.actorId)
    )
      throw Error("Result unavailable.");
    return r.reviewAfter > Date.now()
      ? { ...r, questions: [], answers: {}, reviewPending: true }
      : r;
  }
  if (service === "subjects") {
    if (!key && method === "POST") {
      const subjectId = id();
      subjects.push({
        ...body,
        id: subjectId,
        createdBy: activeRoom?.teacher || "teacher",
        createdAt: Date.now(),
      });
      units[subjectId] = (body.units || []).map((unit) => ({
        ...unit,
        id: id(),
      }));
      return { subjectId };
    }
    if (!key || key === "all") return { subjects: [...subjects] };
    const list = units[key] || [];
    if (action === "detail")
      return {
        subject: subjects.find((x) => x.id === key),
        units: list,
        quizzes: quizzes.filter(
          (q) => q.subjectId === key && q.status !== "draft",
        ),
      };
    if (action === "units" && method === "GET") return { units: [...list] };
    if (action === "units" && method === "POST") {
      const unitId = id();
      list.push({ ...body, id: unitId });
      return { unitId };
    }
    if (method === "PUT")
      Object.assign(
        list.find((u) => u.id === item),
        body,
      );
    if (method === "DELETE") {
      const a = item ? list : subjects;
      const i = a.findIndex((u) => u.id === (item || key));
      if (i >= 0) a.splice(i, 1);
    }
    return {};
  }
  if (service === "ai" && key === "drafts")
    return { drafts: [...drafts.values()].filter((q) => q.quizId === action) };
  if (service === "ai" && key === "generate-quiz") {
    const questions = Array.from(
      { length: Math.min(50, body.count || 5) },
      (_, i) => question(i),
    );
    for (const q of questions) drafts.set(q.id, { ...q, quizId: body.quizId });
    return { questions };
  }
  if (service === "ai" && key?.startsWith("publish")) {
    const ids = [];
    for (const { draftId, edits } of body.questions || [body]) {
      const q = drafts.get(draftId);
      if (!q) continue;
      await addDoc(collection(db, "quizzes", body.quizId, "questions"), {
        ...q,
        ...edits,
      });
      ids.push({ draftId });
      drafts.delete(draftId);
    }
    return { ids, published: ids.length };
  }
  if (key === "reject-question") {
    drafts.delete(body.draftId);
    return {};
  }
  if (key === "tutor") {
    const message =
      body.explanation ||
      "Practice mode uses sample questions. Sign in to use the live AI tutor.";
    return { answer: message, response: message, reply: message };
  }
  throw Error("This feature requires a live account. No data was sent.");
}

const sampleInvites = new Map();
export async function workspaceRequest({ action, email, code }) {
  if (action === "inviteTeacher") {
    const address = email.trim().toLowerCase();
    const key = id();
    sampleInvites.set(address, { id: key, email: address, expires: Date.now() + 7 * day });
    return { delivery: "demo" };
  }
  if (action === "cancelTeacherInvite") {
    for (const item of sampleInvites.values())
      if (item.id === code) sampleInvites.delete(item.email);
  }
  return { invitations: [...sampleInvites.values()] };
}
