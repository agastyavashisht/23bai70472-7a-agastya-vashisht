let pending = null;
const installed = window.matchMedia("(display-mode: standalone)");
const listeners = new Set();
let appInstalled = false;
const notify = () => listeners.forEach(listener => listener());

export function observeInstall(listener) {
  listeners.add(listener);
  installed.addEventListener?.("change", listener);
  return () => {
    listeners.delete(listener);
    installed.removeEventListener?.("change", listener);
  };
}
export function installState() {
  if (appInstalled || installed.matches || navigator.standalone) return "installed";
  return pending ? "prompt" : "help";
}
export async function installApp() {
  const event = pending;
  if (!event) return false;
  pending = null;
  notify();
  try {
    await event.prompt();
    return (await event.userChoice).outcome === "accepted";
  } catch {
    return false;
  }
}

window.addEventListener("beforeinstallprompt", event => {
  event.preventDefault();
  pending = event;
  notify();
});
window.addEventListener("appinstalled", () => {
  appInstalled = true;
  pending = null;
  notify();
});
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  navigator.serviceWorker.register("/edcue-sw.js").catch(() => {
    console.warn("EdCue offline fallback is unavailable.");
  });
}
