// Preview-only navigation. Real authentication is handled by Firebase.
// Allow the tour and old role shortcuts only on fresh hosted visits.
// A stale history entry must not select a sample account on Back/Forward.
export function hostedStart(hash, navigationType) {
  if (navigationType === "back_forward") return null;
  return /^#\/(tour|student|teacher|admin)$/.test(hash) ? hash.slice(1) : null;
}

export function exitPreview(location) {
  if (location.protocol !== "file:") {
    // Replace the single demo entry and discard its in-memory accounts and data.
    location.replace("/");
    return;
  }
  // A downloaded file has no live login. Reopen its sample form with fresh data.
  location.replace("#/");
  location.reload();
}

export function demoEntry(path, account, offline = false) {
  if (path === "/tour") return "tour";
  if (path === "/signup") return offline ? "signup" : "exit";
  if (path === "/") return offline ? "login" : "exit";
  if (!account) return offline ? "redirect" : "exit";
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
