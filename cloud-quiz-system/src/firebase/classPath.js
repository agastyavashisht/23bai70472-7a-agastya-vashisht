// Each class has a stable URL. Switching classes reloads the app, clearing live listeners.
export const classId =
  window.location.pathname.match(/^\/c\/([a-zA-Z0-9_-]{1,128})(?:\/|$)/)?.[1] ||
  "";
