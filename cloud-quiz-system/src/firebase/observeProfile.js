import { doc, onSnapshot } from "firebase/firestore";
import { db } from "./firebase";

export function observeProfile(uid, next, fail) {
  return onSnapshot(doc(db, "users", uid), snap => next(snap.data()), fail);
}
