// These shared identities are blocked by both the API and Firestore rules.
const retiredAccounts = new Set(["admin@quiz.com", "teacher@quiz.com", "student@quiz.com"]);

export function isRetiredAccount(email) {
  return retiredAccounts.has(email.trim().toLowerCase());
}
