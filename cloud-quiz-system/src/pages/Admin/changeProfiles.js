import { doc, writeBatch } from "firebase/firestore";
import { db } from "../../firebase/firebase";

import { plural } from "./metrics";
const changes = {
  approve: ["Approve", { approved: true }, "Approve access for the current role."],
  revoke: [
    "Revoke approval",
    { approved: false },
    "The profile will return to pending. Existing sessions may stay active.",
  ],
  promote: [
    "Make teacher",
    { role: "teacher", approved: true },
    "This grants teacher access and approves the profile.",
  ],
  demote: [
    "Move to students",
    { role: "student", approved: false },
    "This changes the role to student and returns the profile to pending.",
  ],
  remove: [
    "Delete profile",
    null,
    "This permanently removes profile data. The Firebase sign-in account and exam records will remain.",
  ],
};
export function changeProfiles(items, kind, done) {
  const [label, patch, description] = changes[kind];
  const target = items.length === 1 ? items[0].email || items[0].name : plural(items.length, "profile");
  const list = items.map((u) => (u.email || u.name || u.id) + " (" + u.role + ")").join("\n");
  return {
    title: items.length > 1 ? (kind === "remove" ? "Delete " : "Approve ") + target + "?" : label + "?",
    label: kind === "remove" && items.length > 1 ? "Delete profiles" : label,
    detail: description + "\n\n" + list,
    danger: ["remove", "demote", "revoke"].includes(kind),
    message: kind === "remove" ? "Deleted " + target + "." : "Updated " + target + ".",
    action: async () => {
      const batch = writeBatch(db);
      for (const u of items) {
        const ref = doc(db, "users", u.id);
        if (patch) batch.update(ref, patch);
        else batch.delete(ref);
      }
      await batch.commit();
      done?.();
    },
  };
}
