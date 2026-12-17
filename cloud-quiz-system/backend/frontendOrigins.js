export function frontendOrigins({ FRONTEND_URL, RENDER_EXTERNAL_HOSTNAME }) {
  const origins = (FRONTEND_URL ?? "").split(",")
    .map(value => value.trim().replace(/\/+$/, ""))
    .filter(Boolean);

  // Keep this production pairing local to EdCue's own Render service.
  if (RENDER_EXTERNAL_HOSTNAME === "cloud-quiz-n0m0.onrender.com") {
    origins.push("https://cloud-quiz-systemmm.vercel.app");
  }
  if (!origins.length && FRONTEND_URL == null) return true;
  return [...new Set(origins)];
}
