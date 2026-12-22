import { useVerificationCooldown, verificationError } from "./useVerificationCooldown";
import AuthLayout, { Field } from "../../components/CloudGuide";
import { FiArrowRight } from "react-icons/fi";
import { FcGoogle } from "react-icons/fc";
import { useState, useContext, useSyncExternalStore } from "react";
import {
  signInWithEmailAndPassword,
  signInWithPopup,
  sendPasswordResetEmail,
  sendEmailVerification,
} from "firebase/auth";
import { auth, googleProvider } from "../../firebase/firebase";

import { useNavigate, useLocation } from "react-router-dom";
import { ToastContext } from "../../context/ToastContext";
import { isRetiredAccount } from "./retiredAccounts";
import {
  readAdminShortcut,
  observeAdminShortcut,
  resolveLoginEmail,
  updateAdminShortcut,
} from "./adminShortcut";

import { invitationCode } from "../../utils/teacherInvitation";

export default function Login() {
  const { seconds, reserve } = useVerificationCooldown();
  const invite = invitationCode(useLocation().hash.slice(1));
  const [loginId, setLoginId] = useState("");
  const saved = useSyncExternalStore(observeAdminShortcut, readAdminShortcut);
  const shortcut = loginId.trim().toLowerCase() === "admin";
  const email = resolveLoginEmail(loginId, saved);
  const retired = isRetiredAccount(email);
  const blocked = retired || (shortcut && !email);
  const [password, setPassword] = useState("");
  const [showResendVerify, setShowResendVerify] = useState(false);
  const [statusModal, setStatusModal] = useState(null); // { type: 'pending'|'not_registered', role?, name? }
  const navigate = useNavigate();
  const destination = useLocation().state?.from;
  function enter() {
    if (invite) return window.location.replace("/invite#" + invite);
    if (
      destination &&
      /^\/(teacher|student|quiz|result|subject|admin)([/?]|$)/.test(destination)
    )
      navigate(destination, { replace: true });
    else window.location.replace("/workspaces");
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
        warning(
          "Please verify your email first. Check your inbox for the verification link.",
          5000,
        );
        return;
      }

      enter();
    } catch (err) {
      if (
        err.code === "auth/invalid-credential" ||
        err.code === "auth/user-not-found"
      ) {
        // Check if email exists in Firestore but wrong password
        setStatusModal({ type: "invalid" });
      } else {
        error(err.code === "auth/too-many-requests" ? verificationError(err) : err.message, 4000);
      }
    }
  };

  const handleGoogleLogin = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      enter();
    } catch (err) {
      error(err.code === "auth/too-many-requests" ? verificationError(err) : err.message, 4000);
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
      error(err.code === "auth/too-many-requests" ? verificationError(err) : err.message, 4000);
    }
  };

  const handleResendVerification = async () => {
    if (blocked) return;
    if (!email || !password) {
      info("Enter your email and password first.", 3000);
      return;
    }
    if (!reserve()) return;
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
      error(verificationError(err), 5000);
    }
  };

  function tryNow() {
    window.location.assign("/demo/index.html#/tour");
  }
  return (
    <AuthLayout
      title="Sign in to EdCue"
      subtitle={invite ? "Sign in with the email that received your teacher invitation." : "Access your classes, exams and results."}
      onTry={tryNow}
    >
      {statusModal && (
        <div className="cq-modal-backdrop" onClick={() => setStatusModal(null)}>
          <div className="cq-modal" onClick={(e) => e.stopPropagation()}>
            {statusModal.type === "invalid" && (
              <>
                <div className="cq-modal-icon">❌</div>
                <h3>Wrong Credentials</h3>
                <p>
                  Email or password is incorrect. Try again or reset your
                  password.
                </p>
                <button
                  className="cq-modal-btn-primary"
                  onClick={() => setStatusModal(null)}
                >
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
          <button disabled={seconds > 0} onClick={handleResendVerification}>
            {seconds ? `Resend in ${seconds}s` : "Resend email"}
          </button>
        </p>
      )}
      <form onSubmit={handleLogin}>
        <Field
          label={saved ? "Email address or admin ID" : "Email address"}
          type={shortcut ? "text" : "email"}
          autoComplete="email"
          placeholder={saved ? "Email address or admin" : "you@example.com"}
          value={loginId}
          onChange={(value) => {
            setLoginId(value);
            setShowResendVerify(false);
          }}
        />
        {shortcut && !saved && (
          <p className="cq-note" role="status">
            Sign in with your email or Google first. Then choose Admin shortcut
            on your admin overview.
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
            This demo address is retired. Use your own email, continue with
            Google, or select Try now.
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
        <button
          type="button"
          className="cq-forgot"
          disabled={blocked}
          onClick={handleForgotPassword}
        >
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
      <p className="cq-note">
        New to EdCue?{" "}
        <button onClick={() => navigate(invite ? "/signup#" + invite : "/signup")}>Create account</button>
      </p>
    </AuthLayout>
  );
}
