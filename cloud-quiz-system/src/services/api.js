import { sendSignInLinkToEmail } from "firebase/auth";
import { completeDelivery, completeStudentDelivery } from "../utils/teacherInvitation";
import { auth, classId } from "../firebase/firebase";
const base = (
  import.meta.env.VITE_BACKEND_URL || (import.meta.env.DEV ? "http://localhost:5000" : "")
).replace(/\/+$/, "");
export async function apiFetch(path, options = {}) {
  const user = auth.currentUser;
  if (!user) throw Error("Sign in again to continue.");
  if (!base) throw Error("The EdCue API address is missing. Contact your administrator.");
  const token = await user.getIdToken();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), path.startsWith("/api/exams") ? 35000 : 120000);
  try {
    const res = await fetch(base + path, {
      ...options,
      signal: controller.signal,
      headers: {
        ...(options.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
        ...(classId ? {'X-Classroom':classId} : {}),
        Authorization: "Bearer " + token,
        ...options.headers,
      },
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data)
      throw Object.assign(Error(data?.error || "The service is unavailable. Please retry."), {
        status: res.status,
      });
    return data;
  } catch (e) {
    if (e.name === "AbortError" || e instanceof TypeError)
      throw Error("Connection interrupted. Check your connection and retry.");
    throw e;
  } finally {
    clearTimeout(timer);
  }
}
export function examRequest(quizId, action, data = {}) {
  const body = JSON.stringify(data);
  return apiFetch("/api/exams/" + encodeURIComponent(quizId) + "/" + action, {
    method: "POST",
    body,
    // Small in-flight saves can continue during navigation.
    keepalive: action === "save" && new Blob([body]).size < 16000,
  });
}

export async function workspaceRequest(payload) {
  const result = await apiFetch("/api/workspaces", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  const send = (email, options) => sendSignInLinkToEmail(auth, email, options);
  if (result.mail)
    result.mail = await completeStudentDelivery(result.mail, window.location.origin, send);
  if (payload.action !== "invite" && payload.action !== "inviteTeacher") return result;
  return completeDelivery(result, window.location.origin, send);
}
