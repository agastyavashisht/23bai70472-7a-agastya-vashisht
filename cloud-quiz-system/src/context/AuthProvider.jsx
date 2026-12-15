import { useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { doc, onSnapshot } from "firebase/firestore";
import { auth, db } from "../firebase/firebase";

import { AuthContext } from "./AuthContext";
const empty = { currentUser: null, role: null, approved: false, loading: false };
export function AuthProvider({ children }) {
  const [session, set] = useState({ ...empty, loading: true });
  useEffect(() => {
    let stop,
      version = 0;
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      const seq = ++version;
      stop?.();
      if (!user) {
        set(empty);
        return;
      }
      set({ ...empty, currentUser: user, loading: true });
      stop = onSnapshot(
        doc(db, "users", user.uid),
        (snap) => {
          if (seq !== version) return;
          const profile = snap.data();
          set({
            currentUser: user,
            role: profile?.role,
            approved: profile?.approved === true,
            profile,
            loading: false,
          });
        },
        () => {
          if (seq === version) set({ ...empty, currentUser: user, issue: true });
        },
      );
    });
    return () => {
      version++;
      stop?.();
      unsubscribe();
    };
  }, []);
  return <AuthContext.Provider value={session}>{children}</AuthContext.Provider>;
}
