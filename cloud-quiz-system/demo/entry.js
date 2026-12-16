// Preview-only navigation. Real authentication is handled by Firebase.
export function demoEntry(path, account) {
  if (path === "/signup") return "signup";
  if (path === "/") return "login";
  if (!account) return "redirect";
  return path === "/workspaces" ? "workspaces" : "dashboard";
}

export function routeMatches(pathname, account, room) {
  const target = /^\/teacher(?:\/|$)/.test(pathname)
    ? "teacher"
    : pathname === "/admin"
      ? "admin"
      : /^\/(student|quiz|subject|result)(?:\/|$)/.test(pathname)
        ? "student"
        : null;
  if (!target) return false;
  return room
    ? room.actorId === account && room.role === target
    : account === target;
}
