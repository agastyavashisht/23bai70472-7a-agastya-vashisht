export function landingTab(space) {
  return space?.state === "active" &&
    space.role === "student" &&
    space.rooms.length
    ? "exams"
    : "classes";
}

// An institution role alone never authorizes teaching a particular class.
export function teachingRooms(space) {
  if (space.state !== "active" || !["teacher", "owner"].includes(space.role))
    return [];
  return space.rooms.filter((room) => room.role === "teacher");
}

export function reviewQueue(entries, term = "", state = "") {
  const text = term.trim().toLowerCase();
  return entries
    .filter(
      (s) =>
        s.kind === "institute" &&
        (!state || state === s.state) &&
        [s.name, s.email].some((value) => value?.toLowerCase().includes(text)),
    )
    .sort(
      (a, b) =>
        Number(b.state === "pending") - Number(a.state === "pending") ||
        (a.createdAt || 0) - (b.createdAt || 0) ||
        a.name.localeCompare(b.name),
    );
}

export function examGroups(rows) {
  const taking = rows.filter((r) => r.role === "student");
  const todo = taking.filter(
    (r) => r.state === "In progress" || (r.state === "Open" && !r.resultId),
  );
  const results = taking.filter((r) => r.resultId);
  return { all: rows, todo, results };
}
