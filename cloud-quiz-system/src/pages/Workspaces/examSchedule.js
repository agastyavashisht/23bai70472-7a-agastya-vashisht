const priority = [
  "In progress",
  "Open",
  "Roster required",
  "Draft",
  "Submitted",
  "Closed",
  "Time up",
  "Unavailable",
];
export function examState(item, now) {
  if (item.draft) return "Draft";
  if (item.endsAt) return item.endsAt > now ? "In progress" : "Time up";
  if (item.completed) return "Submitted";
  if (item.deadline && item.deadline <= now) return "Closed";
  if (item.duration <= 0 || (item.single && !item.deadline))
    return "Unavailable";
  if (item.restricted) return "Roster required";
  return "Open";
}

export function examSchedule(rooms, items, now) {
  const byId = new Map(rooms.map((r) => [r.id, r]));
  return items
    .flatMap((item) => {
      const room = byId.get(item.cid);
      if (
        !room ||
        (item.role === "owner" ? !room.people : item.role !== room.role)
      )
        return [];
      const state = examState(item, now);
      return [{ ...item, room, state }];
    })
    .sort(
      (a, b) =>
        priority.indexOf(a.state) - priority.indexOf(b.state) ||
        (a.endsAt || a.deadline || Infinity) -
          (b.endsAt || b.deadline || Infinity) ||
        a.title.localeCompare(b.title) ||
        a.room.name.localeCompare(b.room.name),
    );
}

export function filterExams(rows, term, state, roomId) {
  const text = term.trim().toLowerCase();
  return rows.filter(
    (row) =>
      (!state || row.state === state) &&
      (!roomId || roomId === row.cid) &&
      [row.title, row.room.name, row.room.department].some((s) =>
        s?.toLowerCase().includes(text),
      ),
  );
}
