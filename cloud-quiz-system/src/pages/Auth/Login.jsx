import AuthLayout, { Field } from "../../components/CloudGuide";
import { FiArrowRight, FiSettings, FiUsers, FiBookOpen } from "react-icons/fi";
import { FcGoogle } from "react-icons/fc";
import { createElement, useState, useContext, useSyncExternalStore } from "react";
import {
  signInWithEmailAndPassword,
  signInWithPopup,
  sendPasswordResetEmail,
  sendEmailVerification,
} from "firebase/auth";
import { auth, googleProvider, db } from "../../firebase/firebase";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { useNavigate, useLocation } from "react-router-dom";
import { ToastContext } from "../../context/ToastContext";
import { isRetiredAccount } from "./retiredAccounts";
import {
  readAdminShortcut,
  observeAdminShortcut,
  resolveLoginEmail,
  updateAdminShortcut,
} from "./adminShortcut";

export default function Login() {
  const [loginId, setLoginId] = useState("");
  const saved = useSyncExternalStore(observeAdminShortcut, readAdminShortcut);
  const shortcut = loginId.trim().toLowerCase() === "admin";
  const email = resolveLoginEmail(loginId, saved);
  const retired = isRetiredAccount(email);
  const blocked = retired || (shortcut && !email);
  const [password, setPassword] = useState("");
  const [demoLoading, setDemoLoading] = useState(null);
  const [showResendVerify, setShowResendVerify] = useState(false);
  const [statusModal, setStatusModal] = useState(null); // { type: 'pending'|'not_registered', role?, name? }
  const navigate = useNavigate();
  const destination = useLocation().state?.from;
  function enter(role) {
    const home = "/" + role;
    const allowed =
      role === "student"
        ? /^\/(student|quiz|result|subject)([/?]|$)/
        : new RegExp("^/" + role + "([/?]|$)");
    navigate(allowed.test(destination) ? destination : home, { replace: true });
  }
  const { success, error, info, warning } = useContext(ToastContext);

  const handleLogin = async (e) => {
    e.preventDefault();
    if (blocked) return;
    try {
      const userCred = await signInWithEmailAndPassword(auth, email, password);

      // Block login if email not verified
      if (!userCred.user.emailVerified) {
        await auth.signOut();
        setShowResendVerify(true);
        warning("Please verify your email first. Check your inbox for the verification link.", 5000);
        return;
      }

      // Check Firestore for approval status
      const userDoc = await getDoc(doc(db, "users", userCred.user.uid));

      if (!userDoc.exists()) {
        // Signed in via Firebase Auth but no Firestore record
        await auth.signOut();
        setStatusModal({ type: "not_registered" });
        return;
      }

      const userData = userDoc.data();

      if (!userData.approved) {
        // Account exists but admin hasn't approved yet
        enter(userData.role);
        return;
      }

      // All good — redirect
      const role = userData.role;
      enter(role);
    } catch (err) {
      if (err.code === "auth/invalid-credential" || err.code === "auth/user-not-found") {
        // Check if email exists in Firestore but wrong password
        setStatusModal({ type: "invalid" });
      } else {
        error(err.message, 4000);
      }
    }
  };

  const handleGoogleLogin = async () => {
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const user = result.user;
      const userRef = doc(db, "users", user.uid);
      const existingUser = await getDoc(userRef);
      if (!existingUser.exists()) {
        await setDoc(userRef, {
          email: user.email,
          role: "student",
          approved: false,
          createdAt: Date.now(),
        });
      }
      enter(existingUser.data()?.role || "student");
    } catch (err) {
      error(err.message, 4000);
    }
  };

  const handleForgotPassword = async () => {
    if (blocked) return;
    if (!email) {
      info("Enter your email first.", 3000);
      return;
    }
    try {
      await sendPasswordResetEmail(auth, email);
      success("Password reset email sent!", 3000);
    } catch (err) {
      error(err.message, 4000);
    }
  };

  const handleResendVerification = async () => {
    if (blocked) return;
    if (!email || !password) {
      info("Enter your email and password first.", 3000);
      return;
    }
    try {
      const userCred = await signInWithEmailAndPassword(auth, email, password);
      try {
        await sendEmailVerification(userCred.user);
      } finally {
        await auth.signOut();
      }
      success("Verification email resent! Check your inbox.", 4000);
      setShowResendVerify(false);
    } catch (err) {
      error(err.message, 4000);
    }
  };

  function handleDemoLogin(role) {
    setDemoLoading(role);
    window.location.assign("/demo/index.html#/" + role);
  }
  return (
    <AuthLayout title="Sign in to CloudQuiz" subtitle="Continue to your dashboard" busy={demoLoading}>
      {statusModal && (
        <div className="cq-modal-backdrop" onClick={() => setStatusModal(null)}>
          <div className="cq-modal" onClick={(e) => e.stopPropagation()}>
            {statusModal.type === "pending" && (
              <>
                <div className="cq-modal-icon">⏳</div>
                <h3>Approval Pending</h3>
                <p>
                  Your <strong>{statusModal.role}</strong> account is awaiting admin approval. Check
                  back soon.
                </p>
                <button className="cq-modal-btn-primary" onClick={() => setStatusModal(null)}>
                  Got it
                </button>
              </>
            )}
            {statusModal.type === "not_registered" && (
              <>
                <div className="cq-modal-icon">🤔</div>
                <h3>Account Not Found</h3>
                <p>
                  No account for <strong>{loginId}</strong>. Want to create one?
                </p>
                <button
                  className="cq-modal-btn-primary"
                  onClick={() => {
                    setStatusModal(null);
                    navigate("/signup");
                  }}
                >
                  ✨ Create Account
                </button>
                <button className="cq-modal-btn-ghost" onClick={() => setStatusModal(null)}>
                  Try Again
                </button>
              </>
            )}
            {statusModal.type === "invalid" && (
              <>
                <div className="cq-modal-icon">❌</div>
                <h3>Wrong Credentials</h3>
                <p>Email or password is incorrect. Try again or reset your password.</p>
                <button className="cq-modal-btn-primary" onClick={() => setStatusModal(null)}>
                  Try Again
                </button>
                <button
                  className="cq-modal-btn-ghost"
                  onClick={() => {
                    setStatusModal(null);
                    handleForgotPassword();
                  }}
                >
                  🔑 Reset Password
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {showResendVerify && !blocked && (
        <p className="cq-note">
          Email not verified. Check your inbox.{" "}
          <button onClick={handleResendVerification}>Resend email</button>
        </p>
      )}
      <form onSubmit={handleLogin}>
        <Field
          label={saved ? "Email address or admin ID" : "Email address"}
          type={shortcut ? "text" : "email"}
          autoComplete="email"
          placeholder={saved ? "Email address or admin" : "you@university.edu"}
          value={loginId}
          onChange={(value) => {
            setLoginId(value);
            setShowResendVerify(false);
          }}
        />
        {shortcut && !saved && (
          <p className="cq-note" role="status">
            Sign in with your email or Google first. Then choose Admin shortcut on your admin overview.
          </p>
        )}
        {saved && (
          <p className="cq-note">
            This browser remembers the admin ID.{" "}
            <button
              type="button"
              onClick={() => {
                try {
                  updateAdminShortcut(null);
                  setLoginId("");
                  setPassword("");
                  setShowResendVerify(false);
                } catch (err) {
                  error(err.message);
                }
              }}
            >
              Forget shortcut
            </button>
          </p>
        )}
        {retired && (
          <p className="cq-note" role="status">
            This demo address is retired. Use your own email, continue with Google, or choose a demo
            below.
          </p>
        )}
        <Field
          label="Password"
          disabled={blocked}
          type="password"
          autoComplete="current-password"
          placeholder="Enter your password"
          value={password}
          onChange={setPassword}
        />
        <button type="button" className="cq-forgot" disabled={blocked} onClick={handleForgotPassword}>
          Forgot password?
        </button>
        <button className="cq-primary" disabled={blocked}>
          Sign in <FiArrowRight />
        </button>
      </form>
      <button className="cq-outline" onClick={handleGoogleLogin}>
        <FcGoogle />
        Continue with Google
      </button>
      <div className="cq-divider">Try a demo · sample data only</div>
      <div className="cq-roles">
        {[
          ["student", "Student", FiBookOpen],
          ["teacher", "Teacher", FiUsers],
          ["admin", "Admin", FiSettings],
        ].map(([role, label, Icon]) => (
          <button key={role} onClick={() => handleDemoLogin(role)} disabled={demoLoading !== null}>
            {createElement(Icon)}
            {demoLoading === role ? "Opening…" : label}
          </button>
        ))}
      </div>
      <p className="cq-note">
        New to CloudQuiz? <button onClick={() => navigate("/signup")}>Create account</button>
      </p>
    </AuthLayout>
  );
}
