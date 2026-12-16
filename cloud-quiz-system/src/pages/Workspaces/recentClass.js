// Store an opaque class ID per account. Current membership provides the display
// name and role on every visit, including after transfers and removals.
const key = (uid) => "cq:lastClass:" + uid;
export function rememberClass(uid, id, storage) {
  if (!uid || !id) return;
  try {
    (storage ?? window.localStorage).setItem(key(uid), id);
  } catch {
    /* Private browsing can disable storage. */
  }
}
export function recentClass(spaces, uid, storage) {
  if (!uid || !spaces?.length) return null;
  let id;
  try {
    id = (storage ?? window.localStorage).getItem(key(uid));
  } catch {
    return null;
  }
  if (!id) return null;
  for (const space of spaces) {
    if (space.state !== "active") continue;
    const room = space.rooms.find(
      (r) => r.id === id && ["teacher", "student"].includes(r.role),
    );
    if (room) return { space, room };
  }
  return null;
}
