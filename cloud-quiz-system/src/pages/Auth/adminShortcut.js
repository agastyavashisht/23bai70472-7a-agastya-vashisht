import { isRetiredAccount } from "./retiredAccounts.js";

// A browser-local convenience only. Firebase authenticates the email and the server
// and Firestore still check the role on every request.
const key = "cloudQuiz.adminShortcut.v1";
const valid = (value) =>
  typeof value === "string" && /^[^\s@]+@[^\s@]+$/.test(value) && !isRetiredAccount(value);

export function readAdminShortcut() {
  try {
    const email = localStorage.getItem(key);
    return valid(email) ? email : "";
  } catch {
    return "";
  }
}

export function observeAdminShortcut(refresh) {
  function changed(event) {
    if (!event.key || event.key === key) refresh();
  }
  window.addEventListener("storage", changed);
  window.addEventListener(key, changed);
  return () => {
    window.removeEventListener("storage", changed);
    window.removeEventListener(key, changed);
  };
}

export function updateAdminShortcut(session) {
  if (session) {
    const { currentUser, approved, role } = session;
    if (role !== "admin" || !approved || !currentUser?.emailVerified || !valid(currentUser.email)) {
      throw Error("Sign in with your verified admin account first.");
    }
  }
  try {
    if (session) localStorage.setItem(key, session.currentUser.email);
    else localStorage.removeItem(key);
    window.dispatchEvent(new Event(key));
  } catch {
    throw Error("This browser cannot update the shortcut. Sign in with your email instead.");
  }
}

export function resolveLoginEmail(input, saved) {
  const value = input.trim();
  if (value.toLowerCase() === "admin") return valid(saved) ? saved : "";
  return value;
}
