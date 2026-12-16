import { useContext } from "react";
import { Navigate } from "react-router-dom";
import { AuthContext } from "../context/AuthContext";
import { auth } from "../firebase/firebase";
import { apiFetch } from "../services/api";
import WorkspaceHub from "./Workspaces/WorkspaceHub";

function request(payload) {
  return apiFetch("/api/workspaces", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
export default function Directory() {
  const { currentUser, loading, approved, role } = useContext(AuthContext);
  const code = window.location.hash.slice(1);
  if (loading) return <p role="status">Opening workspaces…</p>;
  if (!currentUser) {
    if (/^[A-Z2-9]{8,32}$/.test(code)) sessionStorage.setItem("cq:join", code);
    return <Navigate to="/" replace />;
  }
  if (!currentUser.emailVerified)
    return (
      <section className="student empty">
        <h2>Verify your email first</h2>
        <button onClick={() => auth.signOut()}>Return to sign in</button>
      </section>
    );
  return (
    <WorkspaceHub
      key={currentUser.uid}
      accountId={currentUser.uid}
      request={request}
      email={currentUser.email}
      legacy={approved ? role : null}
      invitation={code || sessionStorage.getItem("cq:join") || ""}
      onJoined={() => {
        sessionStorage.removeItem("cq:join");
        history.replaceState(null, "", "/workspaces");
      }}
      leave={async () => {
        await auth.signOut();
        window.location.assign("/");
      }}
      open={(room, path) =>
        window.location.assign("/c/" + room.id + "/" + (path || room.role))
      }
    />
  );
}
