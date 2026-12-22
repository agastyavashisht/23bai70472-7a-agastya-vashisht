// Shared with the offline sandbox. Only the HTTP adapter may supply an identity in production.
import { problem } from "./examLogic.js";
import { examOverview } from "./examOverview.js";
export const validId = (value) =>
  typeof value === "string" && /^[a-zA-Z0-9_-]{1,128}$/.test(value);
function check(
  ok,
  message = "You do not have access to this workspace.",
  status = 403,
) {
  if (!ok) throw problem(status, message);
}
function id(value) {
  check(validId(value), "Invalid identifier.", 400);
  return value;
}
function label(value, max = 80) {
  check(
    typeof value === "string" && value.trim() && value.trim().length <= max,
    "Enter a name up to " + max + " characters.",
    400,
  );
  return value.trim();
}
function emailOf(value) {
  const email = label(value, 254).toLowerCase();
  check(
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),
    "Enter a valid email address.",
    400,
  );
  return email;
}
function invitationEmail(value) {
  const email = emailOf(value);
  check(!/[<>,;:"\\\u0000-\u001f\u007f]/.test(email), "Enter a single email address.", 400);
  check(!["admin@quiz.com", "teacher@quiz.com", "student@quiz.com"].includes(email),
    "Use a real email address.", 400);
  return email;
}
function code(size) {
  const alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
  return Array.from(
    crypto.getRandomValues(new Uint8Array(size)),
    (n) => alphabet[n % 32],
  ).join("");
}
// Classes created before class-level choices inherit their workspace setting.
const invitedOnly = (room, space) => room.rosterOnly ?? (space.rosterOnly === true);
function joiningMode(choice) {
  check(["open", "invited"].includes(choice), "Choose who can join.", 400);
  return choice === "invited";
}
function instituteDetails(body) {
  const website = body.website ? label(body.website, 254) : "";
  check(
    !website || /^https?:\/\/[^\s/?#@]+\.[^\s/?#@]+(?:[/?#]\S*)?$/i.test(website),
    "Enter a website starting with https:// or http://.",
    400,
  );
  return { website, address: body.address ? label(body.address, 250) : "" };
}
const data = (snap) => snap.docs.map((d) => ({ ...d.data(), id: d.id }));
async function count(query) {
  return query.count
    ? (await query.count().get()).data().count
    : (await query.get()).size;
}
const profile = (user, role) => ({
  name: user.name || user.email.split("@")[0],
  email: user.email,
  role,
  approved: true,
});
export function workspaceService(db) {
  const schools = db.collection("workspaces"),
    classes = db.collection("classrooms"),
    links = db.collection("joinLinks");
  const index = (uid, wid) =>
    db.collection("directory").doc(id(uid)).collection("spaces").doc(wid);
  const gradeAccess = (room, email) =>
    room.collection("roster").doc(encodeURIComponent(email));
  const listRooms = (wid) => classes.where("wid", "==", wid);
  const requireIdle = async (tx, room) => {
    const running = await tx.get(room.collection("activeExams").limit(1));
    check(
      !running.docs.length,
      "Wait for current exams to finish before deleting.",
      409,
    );
  };
  const confirmDeletion = (body, name) =>
    check(
      body.confirmName === name,
      "Type the exact name to confirm deletion.",
      400,
    );
  const log = (tx, space, actor, action, detail) =>
    tx.set(space.collection("events").doc(), {
      actor: actor.email,
      action,
      detail,
      at: Date.now(),
    });
  async function home(user) {
    const trash = [];
    const refs = await db
      .collection("directory")
      .doc(user.uid)
      .collection("spaces")
      .get();
    const spaces = await Promise.all(
      refs.docs.map(async (ref) => {
        const space = schools.doc(ref.id),
          info = (await space.get()).data();
        const member = (
          await space.collection("members").doc(user.uid).get()
        ).data();
        if (!info || !member?.active) return null;
        const owner = member.role === "owner" && info.owner === user.uid;
        if (info.deletedAt) {
          if (owner)
            trash.push({
              wid: space.id,
              name: info.name,
              deletedAt: info.deletedAt,
              state: info.state,
              kind: info.kind,
            });
          return null;
        }
        const result = {
          id: space.id,
          name: info.name,
          kind: info.kind,
          state: info.state,
          role: member.role,
          rooms: [],
        };
        if (info.state !== "active") return result;
        result.rosterOnly = info.rosterOnly === true;
        const rows = await listRooms(space.id).get();
        const rooms = await Promise.all(
          rows.docs.map(async (snap) => {
            const c = snap.data(),
              room = classes.doc(snap.id);
            const mine = (
              await room.collection("users").doc(user.uid).get()
            ).data();
            const assigned =
              mine?.approved &&
              mine.email === user.email &&
              (mine.role === "student" ||
                (mine.role === "teacher" &&
                  c.teacher === user.uid &&
                  (owner || member.role === "teacher")));
            if (!owner && !assigned) return null;
            if (c.deletedAt) {
              if (owner || mine?.role === "teacher")
                trash.push({
                  wid: space.id,
                  workspace: info.name,
                  cid: room.id,
                  name: c.name,
                  department: c.department,
                  deletedAt: c.deletedAt,
                });
              return null;
            }
            const item = {
              id: room.id,
              name: c.name,
              department: c.department,
              role: assigned ? mine.role : null,
              eligible: !!mine?.eligible,
            };
            if (owner || item.role === "teacher") {
              item.rosterOnly = invitedOnly(c, info);
              item.teacher = c.teacher;
              item.code =
                c.codeExpires > Date.now() &&
                (c.generation ?? 0) === (info.generation ?? 0)
                  ? c.code
                  : "";
              item.codeExpires = item.code ? c.codeExpires : 0;
              item.people = data(await room.collection("users").get()).filter(
                (u) => u.approved,
              );
              item.roster = data(await room.collection("roster").get()).map(
                (r) => r.email,
              );
              const attempts = room.collection("attempts");
              [item.attempts, item.flagged, item.quizzes] = await Promise.all([
                count(attempts),
                count(attempts.where("suspiciousActivity", "==", true)),
                count(room.collection("quizzes")),
              ]);
            }
            return item;
          }),
        );
        result.rooms = rooms.filter(Boolean);
        if (owner) {
          result.staff = data(await space.collection("members").get()).filter(
            (m) => m.active && m.role !== "student",
          );
          result.invites = data(
            await links.where("wid", "==", space.id).get(),
          ).filter(
            (a) =>
              a.kind === "staff" &&
              a.expires > Date.now() &&
              (a.generation ?? 0) === (info.generation ?? 0),
          );
          result.events = data(
            await space
              .collection("events")
              .orderBy("at", "desc")
              .limit(30)
              .get(),
          );
        }
        return result;
      }),
    );
    const out = {
      spaces: spaces.filter(Boolean),
      trash: trash.sort((a, b) => b.deletedAt - a.deletedAt),
      email: user.email,
      legacy: user.legacy || null,
    };
    if (user.platform)
      out.platform = data(await schools.get())
        .filter((s) => !s.deletedAt)
        .map(({ id, name, kind, state, email, createdAt, owner, website, address }) => ({
          canReview: owner !== user.uid,
          website,
          address,
          id,
          name,
          kind,
          state,
          email,
          createdAt,
        }));
    return out;
  }
  async function action(user, body = {}) {
    id(user.uid);
    const op = body.action;
    if (op === "home") return home(user);
    return db.runTransaction(async (tx) => {
      const read = async (ref) => (await tx.get(ref)).data();
      const now = Date.now();
      if (["inviteTeacher", "cancelTeacherInvite", "teacherInvites"].includes(op)) {
        check(user.platform === true);
        const pending = data(await tx.get(links.where("issuer", "==", user.uid)))
          .filter((l) => l.kind === "platformTeacher");
        if (op === "teacherInvites")
          return { invitations: pending.filter((l) => l.expires > now) };
        if (op === "cancelTeacherInvite") {
          const found = pending.find((l) => l.id === body.code);
          check(found, "This invitation is no longer pending.", 404);
          tx.delete(links.doc(found.id));
          return {};
        }
        const email = invitationEmail(body.email);
        check(email !== user.email, "You already have admin access.", 409);
        const token = code(26);
        for (const item of pending)
          if (item.email === email) tx.delete(links.doc(item.id));
        tx.create(links.doc(token), {
          issuer: user.uid, email, kind: "platformTeacher", expires: now + 7 * 86400000,
        });
        return { code: token, email, workspace: "EdCue teacher dashboard" };
      }
      if (op === "create") {
        const institute = body.kind === "institute",
          name = label(body.name);
        check(
          institute || body.kind === "personal",
          "Choose the workspace type.",
          400,
        );
        const space = schools.doc();
        tx.set(space, {
          name,
          kind: body.kind,
          state: institute ? "pending" : "active",
          owner: user.uid,
          email: user.email,
          ...(institute ? instituteDetails(body) : {}),
          rosterOnly: institute && body.enrollment === "roster",
          createdAt: now,
        });
        tx.set(space.collection("members").doc(user.uid), {
          ...profile(user, "owner"),
          active: true,
        });
        tx.set(index(user.uid, space.id), { joinedAt: now });
        log(tx, space, user, "Created workspace", name);
        return { wid: space.id };
      }
      if (op === "preview" || op === "join") {
        const token = String(body.code || "")
          .trim()
          .toUpperCase();
        check(
          /^[A-Z2-9]{8,32}$/.test(token),
          "Enter a valid invitation code.",
          400,
        );
        const invite = links.doc(token),
          link = await read(invite);
        check(
          link && link.expires > now,
          "This invitation expired or was withdrawn.",
          404,
        );
        if (link.kind === "platformTeacher") {
          check(user.email === link.email, "Sign in with the email address that was invited.");
          const users = db.collection("users");
          const issuer = await read(users.doc(link.issuer));
          check(issuer?.role === "admin" && issuer.approved === true && !issuer.suspended,
            "This invitation is no longer active.");
          const ref = users.doc(user.uid), current = await read(ref);
          check(!current || (current.role === "teacher" && !current.suspended &&
            current.email?.toLowerCase() === user.email),
            "Your existing account has a different role. Contact the admin before continuing.", 409);
          if (op === "preview")
            return { workspace: "EdCue teacher dashboard", room: "", role: "teacher", platformTeacher: true };
          if (current) tx.update(ref, { approved: true });
          else tx.create(ref, { ...profile(user, "teacher"), createdAt: now });
          tx.delete(invite);
          return { platformTeacher: true };
        }
        const space = schools.doc(link.wid),
          info = await read(space);
        check(
          info?.state === "active" && !info.deletedAt,
          "This workspace is unavailable.",
        );
        check(
          (link.generation ?? 0) === (info.generation ?? 0),
          "This invitation was withdrawn.",
          404,
        );
        const staff = link.kind === "staff";
        if (staff)
          check(
            user.email === link.email,
            "Sign in with the email address that was invited.",
          );
        const room = staff ? null : classes.doc(link.cid),
          c = room && (await read(room));
        if (!staff)
          check(c?.wid === space.id && !c.deletedAt && c.code === token);
        // Check both preview and redemption against the current policy and
        // verified address. A link issued before a policy change also obeys it.
        const eligible =
          !staff && !!(await read(gradeAccess(room, user.email)));
        if (!staff && invitedOnly(c, info)) {
          check(
            eligible,
            "Only invited students can join. Ask your teacher to add the email you use for EdCue.",
          );
        }
        const membership = space.collection("members").doc(user.uid),
          member = await read(membership);
        check(
          !member || member.active,
          "Contact the workspace owner to restore access.",
        );
        if (op === "preview")
          return {
            workspace: info.name,
            room: c?.name || "",
            role: staff ? "teacher" : "student",
          };
        if (staff) {
          check(
            member?.role !== "owner",
            "You already own this workspace.",
            409,
          );
          tx.set(membership, { ...profile(user, "teacher"), active: true });
          tx.delete(invite);
        } else {
          const ref = room.collection("users").doc(user.uid),
            old = await read(ref);
          check(
            !old || old.approved,
            "Access to this class was removed. Contact the teacher.",
          );
          check(
            !old || old.role === "student",
            "You already teach this class.",
            409,
          );
          tx.set(ref, {
            ...profile(user, "student"),
            eligible,
            className: c.name,
          });
          if (!member)
            tx.set(membership, { ...profile(user, "student"), active: true });
        }
        tx.set(index(user.uid, space.id), { joinedAt: now });
        log(
          tx,
          space,
          user,
          staff ? "Accepted teacher invitation" : "Joined class",
          c?.name || info.name,
        );
        return { wid: space.id, cid: room?.id || null };
      }
      const space = schools.doc(id(body.wid)),
        info = await read(space);
      check(info, "Workspace not found.", 404);
      check(
        !info.deletedAt || op === "restoreWorkspace",
        "Workspace unavailable.",
        404,
      );
      if (op === "review") {
        check(
          user.platform === true &&
            info.kind === "institute" &&
            info.owner !== user.uid,
        );
        check(
          ["active", "declined", "suspended"].includes(body.state),
          "Choose a valid status.",
          400,
        );
        if (info.state === "active" && body.state !== "active") {
          const rooms = await tx.get(listRooms(space.id));
          for (const r of rooms.docs) {
            const running = await tx.get(
              classes.doc(r.id).collection("activeExams").limit(1),
            );
            check(
              !running.docs.length,
              "Wait for current exams to finish before suspending this institution.",
              409,
            );
          }
        }
        tx.update(space, { state: body.state });
        log(tx, space, user, "Workspace " + body.state, info.name);
        return {};
      }
      const member = await read(space.collection("members").doc(user.uid));
      check(member?.active);
      const owner = member.role === "owner" && info.owner === user.uid;
      const generation = info.generation ?? 0;
      if (op === "restoreWorkspace" || op === "deleteWorkspace") {
        check(owner && info.state !== "suspended");
        if (op === "restoreWorkspace") {
          check(info.deletedAt, "This workspace is already available.", 409);
          tx.update(space, { deletedAt: 0 });
          log(tx, space, user, "Restored workspace", info.name);
          return { wid: space.id };
        }
        confirmDeletion(body, info.name);
        const rooms = await tx.get(listRooms(space.id));
        await Promise.all(
          rooms.docs.map((r) => requireIdle(tx, classes.doc(r.id))),
        );
        // One write invalidates every outstanding invitation, even after restoration.
        tx.update(space, { deletedAt: now, generation: generation + 1 });
        log(tx, space, user, "Deleted workspace", info.name);
        return {};
      }
      check(info.state === "active");
      if (op === "examOverview")
        return examOverview(tx, classes, space, user, member, owner, now);
      if (op === "enrollmentPolicy") {
        check(owner && info.kind === "institute");
        check(
          typeof body.rosterOnly === "boolean",
          "Choose an enrollment policy.",
          400,
        );
        tx.update(space, { rosterOnly: body.rosterOnly });
        log(
          tx,
          space,
          user,
          "Changed enrollment policy",
          body.rosterOnly ? "Exam roster required" : "Class code for practice",
        );
        return {};
      }
      if (op === "class" || op === "createClass") {
        if (op === "createClass") joiningMode(body.joining);
        check(owner || member.role === "teacher");
        check(
          owner || !body.teacher || body.teacher === user.uid,
          "Only the owner can assign a class to another teacher.",
        );
        const teacher = owner && body.teacher ? id(body.teacher) : user.uid;
        const staff = await read(space.collection("members").doc(teacher));
        check(staff?.active && ["teacher", "owner"].includes(staff.role));
        const room = classes.doc(),
          name = label(body.name),
          token = code(8);
        tx.create(links.doc(token), {
          generation,
          wid: space.id,
          cid: room.id,
          kind: "class",
          expires: now + 30 * 86400000,
        });
        tx.create(room, {
          generation,
          wid: space.id,
          codeExpires: now + 30 * 86400000,
          name,
          teacher,
          code: token,
          ...(body.joining === undefined ? {} : { rosterOnly: joiningMode(body.joining) }),
          department: body.department ? label(body.department) : "",
          createdAt: now,
        });
        tx.set(room.collection("users").doc(teacher), {
          ...profile(staff, "teacher"),
          eligible: false,
          className: name,
        });
        log(tx, space, user, "Created class", name);
        return { wid: space.id, cid: room.id };
      }
      if (op === "invite" || op === "revoke") {
        check(owner && info.kind === "institute");
        if (op === "revoke") {
          const link = links.doc(id(body.code)),
            item = await read(link);
          check(item?.wid === space.id && item.kind === "staff");
          tx.delete(link);
          log(tx, space, user, "Revoked invitation", item.email);
          return {};
        }
        const email = invitationEmail(body.email),
          token = code(26);
        check(email !== user.email, "You can already teach as the owner.", 409);
        const previous = data(
          await tx.get(links.where("wid", "==", space.id)),
        ).filter((r) => r.kind === "staff" && r.email === email);
        for (const link of previous) tx.delete(links.doc(link.id));
        tx.create(links.doc(token), {
          generation,
          wid: space.id,
          email,
          kind: "staff",
          expires: now + 7 * 86400000,
        });
        log(tx, space, user, "Invited teacher", email);
        return { code: token, email, workspace: info.name };
      }
      if (op === "removeStaff") {
        check(owner && body.uid !== user.uid);
        const ref = space.collection("members").doc(id(body.uid)),
          person = await read(ref);
        check(person?.role === "teacher");
        const rooms = data(await tx.get(listRooms(space.id)));
        check(
          !rooms.some((c) => c.teacher === body.uid && c.deletedAt),
          "Restore this teacher’s classes from Trash and reassign them before removing access.",
          409,
        );
        check(
          !rooms.some((c) => c.teacher === body.uid),
          "Reassign this teacher’s classes first.",
          409,
        );
        const stale = data(
          await tx.get(links.where("wid", "==", space.id)),
        ).filter((r) => r.kind === "staff" && r.email === person.email);
        // Preserve separate student enrollments when teaching rights end.
        const enrollments = await Promise.all(
          rooms.map((c) =>
            read(classes.doc(c.id).collection("users").doc(body.uid)),
          ),
        );
        for (const link of stale) tx.delete(links.doc(link.id));
        if (enrollments.some((p) => p?.approved && p.role === "student"))
          tx.update(ref, { role: "student" });
        else {
          tx.delete(ref);
          tx.delete(index(body.uid, space.id));
        }
        log(tx, space, user, "Removed teaching rights", person.email);
        return {};
      }
      const room = classes.doc(id(body.cid)),
        c = await read(room);
      check(
        c?.wid === space.id &&
          (owner || (member.role === "teacher" && c.teacher === user.uid)),
      );
      const people = room.collection("users");
      if (!owner) {
        const lead = await read(people.doc(user.uid));
        check(
          lead?.approved &&
            lead.role === "teacher" &&
            lead.email === user.email,
        );
      }
      if (op === "restoreClass") {
        check(c.deletedAt, "This class is already available.", 409);
        tx.update(room, { deletedAt: 0 });
        log(tx, space, user, "Restored class", c.name);
        return { wid: space.id, cid: room.id };
      }
      check(!c.deletedAt, "Class unavailable.", 404);
      if (op === "deleteClass") {
        confirmDeletion(body, c.name);
        await requireIdle(tx, room);
        if (c.code) tx.delete(links.doc(c.code));
        tx.update(room, { deletedAt: now, code: "", codeExpires: 0 });
        log(tx, space, user, "Deleted class", c.name);
        return { wid: space.id };
      }
      if (op === "classJoining") {
        const rosterOnly = joiningMode(body.joining);
        tx.update(room, { rosterOnly });
        log(tx, space, user, "Changed who can join", c.name + (rosterOnly ? " · Invited students only" : " · Anyone with the code"));
        return { wid: space.id, cid: room.id };
      }
      if (op === "rotate" || op === "close") {
        const token = op === "rotate" ? code(8) : "";
        if (c.code) tx.delete(links.doc(c.code));
        if (token)
          tx.create(links.doc(token), {
            generation,
            wid: space.id,
            cid: room.id,
            kind: "class",
            expires: now + 30 * 86400000,
          });
        tx.update(room, {
          generation,
          code: token,
          codeExpires: token ? now + 30 * 86400000 : 0,
        });
      } else if (op === "roster" || op === "studentReminder") {
        check(
          Array.isArray(body.emails) &&
            body.emails.length > 0 &&
            body.emails.length <= 150,
          "Import 1–150 email addresses per batch.",
          400,
        );
        const reminder = op === "studentReminder";
        const notify = reminder || body.notify === true;
        const emails = new Set(body.emails.map(notify ? invitationEmail : emailOf));
        if (notify) {
          check(c.code && c.codeExpires > now && (c.generation ?? 0) === generation,
            "Generate a new class code before sending invitations.", 409);
        }
        if (reminder) {
          check(emails.size === 1, "Choose one waiting student.", 400);
          check(await read(gradeAccess(room, [...emails][0])),
            "Add this address to the student list first.", 409);
        }
        check(
          !emails.has(user.email),
          "You cannot grant yourself exam access.",
          403,
        );
        const lead = await read(people.doc(c.teacher));
        check(
          !emails.has(lead?.email),
          "The class teacher cannot join as a student.",
          409,
        );
        const students = data(await tx.get(people)).filter(
          (p) => p.role === "student" && emails.has(p.email),
        );
        const joined = new Set(students.map((p) => p.email));
        if (reminder) {
          check(!students.length, "This student already joined.", 409);
        } else {
          for (const email of emails) tx.set(gradeAccess(room, email), { email });
          for (const p of students)
            tx.update(people.doc(p.id), { eligible: true, approved: true });
        }
        if (notify) {
          const recipients = [...emails].filter((email) => !joined.has(email));
          log(tx, space, user, reminder ? "Requested student reminder" : "Updated student list", c.name);
          return {
            wid: space.id, cid: room.id,
            studentInvite: { recipients, code: c.code, classroom: c.name, workspace: info.name },
          };
        }
      } else if (op === "remove" || op === "restrict") {
        const email = emailOf(body.email);
        const users = data(await tx.get(people)).filter(
          (p) => p.role === "student" && p.email === email,
        );
        if (op === "remove") {
          for (const p of users) {
            const running = await tx.get(
              room
                .collection("activeExams")
                .where("studentId", "==", p.id)
                .limit(1),
            );
            check(
              !running.docs.length,
              "Wait for this student to finish the current exam before removing them.",
              409,
            );
          }
        }
        tx.delete(gradeAccess(room, email));
        for (const p of users)
          tx.update(people.doc(p.id), {
            eligible: false,
            ...(op === "remove" ? { approved: false } : {}),
          });
      } else if (op === "transfer") {
        check(owner);
        const uid = id(body.uid),
          staff = await read(space.collection("members").doc(uid));
        check(
          staff?.active &&
            ["teacher", "owner"].includes(staff.role) &&
            uid !== c.teacher,
        );
        check(
          !["teacher", "student"].includes((await read(people.doc(uid)))?.role),
          "Choose a teacher without student history in this class.",
          409,
        );
        const active = await tx.get(room.collection("activeExams").limit(1));
        check(
          !active.docs.length,
          "Wait until active exams have finished.",
          409,
        );
        const assets = [
          ...(await tx.get(room.collection("quizzes"))).docs,
          ...(await tx.get(room.collection("subjects"))).docs,
        ];
        check(assets.length < 490, "This class requires a bulk transfer.", 409);
        for (const asset of assets) tx.update(asset.ref, { createdBy: uid });
        tx.update(room, { teacher: uid });
        tx.set(people.doc(c.teacher), {
          approved: false,
          role: "formerTeacher",
        });
        tx.set(people.doc(uid), {
          ...profile(staff, "teacher"),
          eligible: false,
          className: c.name,
        });
      } else if (op === "notice") {
        tx.set(room.collection("announcements").doc(), {
          title: label(body.title),
          type: "Class",
          body: label(body.message, 1000),
          createdAt: now,
        });
      } else throw problem(400, "Unsupported workspace action.");
      const descriptions = {
        close: "Closed enrollment",
        rotate: "Renewed code",
        roster: "Updated student list",
        remove: "Removed student",
        restrict: "Removed exam access",
        transfer: "Transferred class",
        notice: "Posted notice",
      };
      log(tx, space, user, descriptions[op], c.name);
      return { wid: space.id, cid: room.id };
    });
  }
  return action;
}
