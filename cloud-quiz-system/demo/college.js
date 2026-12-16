// Only imported by the isolated demo. Exercise real enrollment operations so
// the account switcher, reports and enrollment policy all see the same data.
export async function buildCollege({ db, run, user, users, seedPracticeRoom }) {
  const owner = user("owner"),
    lead = user("teacher"),
    learner = user("student");
  const { wid } = await run(owner, {
    action: "create",
    kind: "institute",
    name: "Westbridge College",
    enrollment: "roster",
  });
  await run(user("admin"), { action: "review", wid, state: "active" });
  const invite = await run(owner, { action: "invite", wid, email: lead.email });
  await run(lead, { action: "join", code: invite.code });
  const learners = users
    .filter((p) => /^s\d+$/.test(p.id))
    .slice(0, 12)
    .map((p) => ({ ...p, uid: p.id, name: p.displayName }));
  const classes = [
    ["Computer networks · 7A", "Computer Science", lead, 0, 10],
    ["Network systems · 5B", "Information Technology", owner, 4, 9],
    ["Internet protocols · 7B", "Computer Science", lead, 6, 10],
  ];
  for (const [name, department, teacher, start, end] of classes) {
    const { cid } = await run(owner, {
      action: "class",
      wid,
      name,
      teacher: teacher.uid,
      department,
    });
    const prefix = "classrooms/" + cid;
    const { code } = db.records.get(prefix);
    const students = [learner, ...learners.slice(start, end + 2)];
    await run(teacher, {
      action: "roster",
      wid,
      cid,
      emails: students.map((s) => s.email),
    });
    for (const student of students)
      await run(student, { action: "join", code });
    const sample = seedPracticeRoom(cid, start, end, teacher.uid);
    for (const [key, records] of Object.entries(sample)) {
      for (const row of records)
        db.records.set(prefix + "/" + key + "/" + row.id, structuredClone(row));
    }
  }
  await run(owner, { action: "invite", wid, email: "instructor@example.edu" });
  return wid;
}
