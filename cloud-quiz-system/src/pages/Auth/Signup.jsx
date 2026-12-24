import { useVerificationCooldown, verificationError } from "./useVerificationCooldown";
import AuthLayout, { Field } from "../../components/CloudGuide";
import { FiArrowRight } from "react-icons/fi";
import { FcGoogle } from "react-icons/fc";
import { useState, useContext } from "react";
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  signInWithPopup,
  signOut,
  updateProfile,
} from "firebase/auth";

import { auth, googleProvider } from "../../firebase/firebase";
import { invitationCode, teacherCode } from "../../utils/teacherInvitation";
import { useLocation, useNavigate } from "react-router-dom";
import { ToastContext } from "../../context/ToastContext";
import { isRetiredAccount } from "./retiredAccounts";
export default function Signup() {
  const { seconds, reserve } = useVerificationCooldown();
  const invite = invitationCode(useLocation().hash.slice(1));
  const path = new URLSearchParams(useLocation().search).get("path");
  function rememberPath(uid) {
    if (invite || !["teacher", "student"].includes(path)) return;
    // This only orders onboarding choices. Membership and permissions are unchanged.
    try { sessionStorage.setItem("cq:intent:" + uid, path); } catch { /* Storage disabled */ }
  }
  const loginTo = invite ? "/#" + invite : "/login";
  const [step, setStep] = useState(1);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [resending, setResending] = useState(false);
  const [createdUser, setCreatedUser] = useState(null);

  const navigate = useNavigate();
  const { success, error, warning } = useContext(ToastContext);

  const pwLen = password.length;
  const pwStrength =
    pwLen === 0 ? 0 : pwLen < 6 ? 1 : pwLen < 10 ? 2 : pwLen < 14 ? 3 : 4;
  const pwColor = ["", "#ef4444", "#f59e0b", "#3b82f6", "#10b981"][pwStrength];
  const pwLabel = ["", "Too short", "Weak", "Good", "Strong"][pwStrength];

  const handleGoogleSignup = async () => {
    if (loading || googleBusy) return;
    setGoogleBusy(true);
    try {
      const { user } = await signInWithPopup(auth, googleProvider);
      rememberPath(user.uid);
      window.location.replace(invite ? "/invite#" + invite : "/workspaces");
    } catch (err) {
      if (err.code !== "auth/popup-closed-by-user") error(err.message, 4000);
      setGoogleBusy(false);
    }
  };

  const handleSignup = async (e) => {
    e.preventDefault();
    if (loading || googleBusy) return;
    if (isRetiredAccount(email)) {
      warning(
        "This demo address is retired. Use an email you can verify.",
        5000,
      );
      return;
    }
    if (password.length < 6) {
      warning("Password must be at least 6 characters.", 3000);
      return;
    }
    if (password !== confirm) {
      warning("Passwords do not match.", 3000);
      return;
    }
    setLoading(true);
    try {
      const userCred = await createUserWithEmailAndPassword(
        auth,
        email,
        password,
      );
      await updateProfile(userCred.user, { displayName: name.trim() });
      rememberPath(userCred.user.uid);
      setCreatedUser(userCred.user);
      setStep(2);
      try {
        reserve();
        await sendEmailVerification(userCred.user);
        success("Verification email sent.");
      } catch (err) {
        warning(
          "Your profile was saved. " + verificationError(err),
          6000,
        );
      }
    } catch (err) {
      if (err.code === "auth/email-already-in-use")
        error("This email is already registered. Try logging in.", 4000);
      else error(err.message, 4000);
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (!createdUser || resending || !reserve()) return;
    setResending(true);
    try {
      await sendEmailVerification(createdUser);
      success("Verification email resent! 📬", 3000);
    } catch (err) {
      error(verificationError(err), 5000);
    } finally {
      setResending(false);
    }
  };

  const handleCancel = async () => {
    await signOut(auth);
    setPassword("");
    setConfirm("");
    setStep(1);
    setCreatedUser(null);
  };

  if (step === 2)
    return (
      <AuthLayout signup verified loginTo={loginTo} title="Check your email" subtitle={email}>
        <p>{invite ? "Open the verification email, then return here to accept your invitation." : "Verify your email, then sign in to choose how to get started."}</p>
        <button
          className="cq-primary"
          onClick={async () => {
            if (invite) {
              try {
                await createdUser.reload();
                if (!createdUser.emailVerified) return warning("Verify your email first.");
                await createdUser.getIdToken(true);
                window.location.replace("/invite#" + invite);
              } catch {
                navigate(loginTo);
              }
              return;
            }
            await signOut(auth);
            navigate(loginTo);
          }}
        >
          {invite ? "I’ve verified my email" : "Go to sign in"} <FiArrowRight />
        </button>
        <button
          className="cq-outline"
          onClick={handleResend}
          disabled={resending || seconds > 0}
        >
          {resending ? "Sending…" : seconds ? `Resend in ${seconds}s` : "Resend verification email"}
        </button>
        <button onClick={handleCancel}>Use a different email</button>
      </AuthLayout>
    );

  return (
    <AuthLayout
      signup
      loginTo={loginTo}
      title={teacherCode(invite) ? "Join EdCue as a teacher" : invite ? "Join your class" : path === "teacher" ? "Start teaching with EdCue" : path === "student" ? "Start learning with EdCue" : "Create your account"}
      subtitle={invite ? "Create your account using the email address that received the invitation." : "One account for all your classes and institutions."}
    >
      <form onSubmit={handleSignup}>
        <Field
          label="Full name"
          autoComplete="name"
          placeholder="Your name"
          value={name}
          onChange={setName}
        />
        <Field
          label="Email address"
          type="email"
          autoComplete="email"
          placeholder="you@example.com"
          value={email}
          onChange={setEmail}
        />
        <Field
          label="Password"
          type="password"
          autoComplete="new-password"
          placeholder="At least 6 characters"
          value={password}
          onChange={setPassword}
        />
        {password && (
          <div className="cq-strength">
            {[1, 2, 3, 4].map((i) => (
              <span
                key={i}
                style={{
                  background: i <= pwStrength ? pwColor : "var(--line)",
                }}
              />
            ))}
            {pwLabel}
          </div>
        )}
        <Field
          label="Confirm password"
          type="password"
          autoComplete="new-password"
          placeholder="Repeat your password"
          value={confirm}
          onChange={setConfirm}
        />
        <button className="cq-primary" disabled={loading || googleBusy}>
          {loading ? "Creating account…" : "Create account"}
          <FiArrowRight />
        </button>
      </form>
      <button
        type="button"
        className="cq-outline"
        onClick={handleGoogleSignup}
        disabled={loading || googleBusy}
      >
        <FcGoogle />
        {googleBusy ? "Connecting…" : "Continue with Google"}
      </button>
      <p className="cq-note">
        Already registered?{" "}
        <button onClick={() => navigate(loginTo)}>Sign in</button>
      </p>
    </AuthLayout>
  );
}
