import { workspaceService } from "../backend/workspaceService";
import { memory } from "../tests/memory.mjs";
import {
  changePracticeRoom,
  practiceRecords,
  users,
  seedPracticeRoom,
  expirePracticeRooms,
} from "./store";
import { buildCollege } from "./college.js";
const db = memory(),
  dispatch = workspaceService(db);
function run(actor, payload) {
  expirePracticeRooms(syncExam);
  return dispatch(actor, payload);
}
const identities = {
  teacher: "Dr. Mehra",
  student: "Ananya Patel",
  owner: "Institute admin",
  instructor: "Invited teacher",
  admin: "Platform admin",
};
function user(uid) {
  return {
    uid,
    email: uid + "@example.edu",
    name: uid === "owner" ? "Dr. Kavya Rao" : identities[uid],
    platform: uid === "admin",
  };
}

let current;
export const getOpenRoom = () => current;
export { run, user, identities };
let prepared;
export function prepareCollege() {
  if (!prepared)
    prepared = buildCollege({ db, run, user, users, seedPracticeRoom });
  return prepared;
}
function records(room, group) {
  const prefix = "classrooms/" + room.id + "/" + group + "/";
  return [...db.records]
    .filter(
      ([k]) => k.startsWith(prefix) && !k.slice(prefix.length).includes("/"),
    )
    .map(([k, v]) => ({ ...v, id: k.slice(prefix.length) }));
}
export function returnToHub() {
  if (!current) return;
  const { activeExams, ...records } = practiceRecords();
  const prefix = "classrooms/" + current.id + "/activeExams/";
  for (const key of db.records.keys())
    if (key.startsWith(prefix)) db.records.delete(key);
  for (const exam of activeExams) syncExam(current.id, exam);
  for (const [group, arr] of Object.entries(records)) {
    const base = "classrooms/" + current.id + "/" + group + "/";
    for (const key of [...db.records.keys()])
      if (key.startsWith(base)) db.records.delete(key);
    for (const row of arr) db.records.set(base + row.id, row);
  }
  changePracticeRoom(null);
  current = null;
}

function syncExam(cid, exam, attempt) {
  const base = "classrooms/" + cid;
  const key = base + "/activeExams/" + exam.id;
  if (attempt) {
    db.records.delete(key);
    db.records.set(base + "/attempts/" + attempt.id, attempt);
  } else
    db.records.set(key, {
      id: exam.id,
      studentId: exam.studentId,
      quizId: exam.quizId,
      endsAt: exam.endsAt,
    });
}
export function openSample(room, uid) {
  const classroom = db.records.get("classrooms/" + room.id);
  const workspace = db.records.get("workspaces/" + classroom?.wid);
  const membership = db.records.get(
    "workspaces/" + classroom?.wid + "/members/" + uid,
  );
  if (
    !classroom ||
    classroom.deletedAt ||
    workspace?.state !== "active" ||
    workspace.deletedAt ||
    !membership?.active
  )
    return false;
  const roster = records(room, "users").filter((p) => p.approved);
  const actor = roster.find((p) => p.id === uid);
  const lead = roster.find((p) => p.role === "teacher");
  if (
    !lead ||
    !actor ||
    actor.role !== room.role ||
    actor.email !== user(uid).email
  )
    return false;
  current = {
    ...room,
    actorId: uid,
    teacher: lead.id,
    eligible: actor.eligible === true,
    profile: { ...actor, uid, displayName: actor.name, className: room.name },
  };
  changePracticeRoom(current, roster, records(room, "announcements"));
  return true;
}
