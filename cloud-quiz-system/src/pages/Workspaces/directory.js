export function leadName(room) {
  const lead = room.people?.find((p) => p.id === room.teacher);
  return lead?.name || lead?.email || "Unassigned";
}
export function filterClasses(rooms, search = "", department = "") {
  const term = search.trim().toLowerCase();
  return rooms.filter(
    (c) =>
      (!department || c.department === department) &&
      (!term ||
        [c.name, c.department, leadName(c)].some((x) =>
          x?.toLowerCase().includes(term),
        )),
  );
}
export function initialWorkspace(data, recent, invitation) {
  if (invitation) return "";
  const owned = data.spaces.filter(
    (s) => s.kind === "institute" && s.role === "owner",
  );
  if (recent?.space.kind === "institute" && recent.space.role === "owner")
    return recent.space.id;
  if (recent) return "";
  if (owned.length === 1) return owned[0].id;
  if (data.spaces.length === 1) return data.spaces[0].id;
  if (data.platform && !data.spaces.length) return "platform";
  return "";
}
