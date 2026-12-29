import { useEffect, useState } from "react";
import { AuthContext } from "./AuthContext";

const empty = { currentUser: null, role: null, approved: false, loading: false };
export function AuthProvider({ children }) {
  const [session, set] = useState({ ...empty, loading: true });
  useEffect(() => {
    let stopped = false, version = 0, unsubscribe, stopProfile;
    function update(user) {
      if (stopped) return;
      const seq = ++version;
      stopProfile?.();
      stopProfile = undefined;
      if (!user) return set(empty);
      set({ ...empty, currentUser: user, loading: true });
      const fail = () => {
        if (seq === version) set({ ...empty, currentUser: user, issue: true });
      };
      // Public visitors don't need Firestore. Ignore stale imports after sign-out.
      import("../firebase/observeProfile").then(({ observeProfile }) => {
        if (seq !== version) return;
        stopProfile = observeProfile(user.uid, profile => {
          if (seq !== version) return;
          set({ currentUser: user, role: profile?.role, approved: profile?.approved === true,
            profile, loading: false });
        }, fail);
      }).catch(fail);
    }
    const unavailable = () => { if (!stopped) update(null); };
    import("../firebase/observeIdentity").then(({ observeIdentity }) => {
      if (!stopped) unsubscribe = observeIdentity(update, unavailable);
    }).catch(unavailable);
    return () => {
      stopped = true;
      version++;
      stopProfile?.();
      unsubscribe?.();
    };
  }, []);
  return <AuthContext.Provider value={session}>{children}</AuthContext.Provider>;
}
