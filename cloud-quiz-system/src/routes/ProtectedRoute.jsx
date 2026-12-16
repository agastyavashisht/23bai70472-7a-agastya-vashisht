import { useContext } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { AuthContext } from "../context/AuthContext";
import { auth } from "../firebase/firebase";
import EdCue from "../components/EdCue";
import "../styles/student.css";

export default function ProtectedRoute({ children, allowedRole }) {
  const { currentUser, role, approved, loading, issue } =
    useContext(AuthContext);
  const location = useLocation();
  if (loading || auth.currentUser?.uid !== currentUser?.uid)
    return (
      <div className="student empty" role="status">
        <EdCue />
        Opening your dashboard…
      </div>
    );
  if (!currentUser)
    return (
      <Navigate
        to="/"
        replace
        state={{ from: location.pathname + location.search }}
      />
    );
  if (currentUser.emailVerified && (!role || issue || !approved))
    return <Navigate to="/workspaces" replace />;
  if (
    issue ||
    !currentUser.emailVerified ||
    !approved ||
    !["student", "teacher", "admin"].includes(role)
  )
    return (
      <div
        className={
          localStorage.getItem("cloudQuizAuthTheme") === "dark"
            ? "student empty night"
            : "student empty"
        }
      >
        <section className="paper empty">
          <h2>
            {issue
              ? "Unable to load your profile"
              : !currentUser.emailVerified
                ? "Verify your email"
                : !role
                  ? "Profile unavailable"
                  : "Approval pending"}
          </h2>
          <p>
            {issue
              ? "Check your connection and reload."
              : !currentUser.emailVerified
                ? "Open the verification email, then sign in again."
                : !role
                  ? "Contact your administrator."
                  : "Your dashboard will open when an administrator approves your account."}
          </p>
          <button className="solid" onClick={() => auth.signOut()}>
            Sign out
          </button>
        </section>
      </div>
    );
  if (role !== allowedRole) return <Navigate replace to={"/" + role} />;
  return children;
}
