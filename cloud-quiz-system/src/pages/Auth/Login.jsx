import { useState, useContext } from "react";
import {
  signInWithEmailAndPassword,
  signInWithPopup,
  sendPasswordResetEmail,
  sendEmailVerification
} from "firebase/auth";
import { auth, googleProvider, db } from "../../firebase/firebase";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { useNavigate } from "react-router-dom";
import { ToastContext } from "../../context/ToastContext";
import "../../styles/login-split.css";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [showResendVerify, setShowResendVerify] = useState(false);
  const [statusModal, setStatusModal] = useState(null); // { type: 'pending'|'not_registered', role?, name? }
  const navigate = useNavigate();
  const { success, error, info, warning } = useContext(ToastContext);

  const redirectByRole = async (uid) => {
    const userDoc = await getDoc(doc(db, "users", uid));
    const role = userDoc.data()?.role;
    if (role === "admin") navigate("/admin");
    else if (role === "teacher") navigate("/teacher");
    else navigate("/student");
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const userCred = await signInWithEmailAndPassword(auth, email, password);

      // Block login if email not verified
      if (!userCred.user.emailVerified) {
        await auth.signOut();
        setShowResendVerify(true);
        warning('Please verify your email first. Check your inbox for the verification link.', 5000);
        return;
      }

      // Check Firestore for approval status
      const userDoc = await getDoc(doc(db, 'users', userCred.user.uid));

      if (!userDoc.exists()) {
        // Signed in via Firebase Auth but no Firestore record
        await auth.signOut();
        setStatusModal({ type: 'not_registered' });
        return;
      }

      const userData = userDoc.data();

      if (!userData.approved) {
        // Account exists but admin hasn't approved yet
        await auth.signOut();
        setStatusModal({ type: 'pending', role: userData.role, name: userData.name });
        return;
      }

      // All good — redirect
      const role = userData.role;
      if (role === 'admin') navigate('/admin');
      else if (role === 'teacher') navigate('/teacher');
      else navigate('/student');

    } catch (err) {
      if (err.code === 'auth/invalid-credential' || err.code === 'auth/user-not-found') {
        // Check if email exists in Firestore but wrong password
        setStatusModal({ type: 'invalid' });
      } else {
        error(err.message, 4000);
      }
    } finally { setBusy(false); }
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
      if (!existingUser.exists() || existingUser.data()?.approved !== true) {
        await auth.signOut(); setStatusModal({ type: 'pending', role: existingUser.data()?.role || 'student' }); return;
      }
      await redirectByRole(user.uid);
    } catch (err) {
      error(err.message, 4000);
    }
  };

  const handleForgotPassword = async () => {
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
    if (!email || !password) { info('Enter your email and password first.', 3000); return; }
    try {
      const userCred = await signInWithEmailAndPassword(auth, email, password);
      await sendEmailVerification(userCred.user);
      await auth.signOut();
      success('Verification email resent! Check your inbox.', 4000);
      setShowResendVerify(false);
    } catch (err) {
      error(err.message, 4000);
    }
  };

  return (
    <div className="ls-root">

      {/* ════════════════════════════════════
          FULLSCREEN BG VIDEO (behind everything)
      ════════════════════════════════════ */}
      
      

      {/* ════════════════════════════════════
          STATUS MODAL
      ════════════════════════════════════ */}
      {statusModal && (
        <div className="ls-modal-backdrop" onClick={() => setStatusModal(null)}>
          <div className="ls-modal" onClick={e => e.stopPropagation()}>
            {statusModal.type === 'pending' && (<>
              <div className="ls-modal-icon">⏳</div>
              <h3>Approval Pending</h3>
              <p>Your <strong>{statusModal.role}</strong> account is awaiting admin approval. Check back soon.</p>
              <button className="ls-modal-btn-primary" onClick={() => setStatusModal(null)}>Got it</button>
            </>)}
            {statusModal.type === 'not_registered' && (<>
              <div className="ls-modal-icon">🤔</div>
              <h3>Account Not Found</h3>
              <p>No account for <strong>{email}</strong>. Want to create one?</p>
              <button className="ls-modal-btn-primary" onClick={() => { setStatusModal(null); navigate('/signup'); }}>✨ Create Account</button>
              <button className="ls-modal-btn-ghost" onClick={() => setStatusModal(null)}>Try Again</button>
            </>)}
            {statusModal.type === 'invalid' && (<>
              <div className="ls-modal-icon">❌</div>
              <h3>Wrong Credentials</h3>
              <p>Email or password is incorrect. Try again or reset your password.</p>
              <button className="ls-modal-btn-primary" onClick={() => setStatusModal(null)}>Try Again</button>
              <button className="ls-modal-btn-ghost" onClick={() => { setStatusModal(null); handleForgotPassword(); }}>🔑 Reset Password</button>
            </>)}
          </div>
        </div>
      )}

      {/* ════════════════════════════════════
          SPLIT CARD
      ════════════════════════════════════ */}
      <div className="ls-card">

        {/* ── LEFT PANEL — lock animation video ── */}
        <div className="ls-left">
          
          <div className="rx-auth-art" aria-hidden="true"><div className="rx-auth-window"><div className="rx-auth-window-top"><i/><i/><i/><span>CloudQuiz / workspace</span></div><div className="rx-auth-window-search"><span>⌕</span> What would you like to study?<kbd>Ctrl K</kbd></div><div className="rx-auth-window-label">QUICK ACTIONS</div><div className="rx-auth-window-row active"><b>↗</b><span>Open a subject<small>Browse syllabus and study materials</small></span><em>↵</em></div><div className="rx-auth-window-row"><b>✓</b><span>Take a quiz<small>Test your understanding</small></span></div><div className="rx-auth-window-row"><b>✦</b><span>Ask the AI tutor<small>Get an explanation</small></span></div></div></div><div className="ls-left-content">
            <div className="ls-brand">
              <span className="ls-brand-icon">⌘</span>
              <span className="ls-brand-name">CloudQuiz</span>
            </div>
            <h2 className="ls-left-title">Your focus. Your progress.</h2>
            <p className="ls-left-sub">One workspace for coursework, assessments and better answers.</p>
          </div>
        </div>

        {/* ── RIGHT PANEL — login form ── */}
        <div className="ls-right">
          <div className="ls-form-wrap">

            {/* Header */}
            <div className="ls-form-header">
              <h1 className="ls-form-title">Sign in</h1>
              <p className="ls-form-sub">Enter your credentials to open your workspace.</p>
            </div>

            {/* Email not verified banner */}
            {showResendVerify && (
              <div className="ls-warn-banner">
                <p>📧 <strong>Email not verified.</strong> Check your inbox.</p>
                <button type="button" onClick={handleResendVerification} className="ls-warn-btn">
                  🔄 Resend email
                </button>
              </div>
            )}

            {/* Form */}
            <form onSubmit={handleLogin} className="ls-form">
              <div className="ls-field">
                <span className="ls-field-icon">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>
                </span>
                <input
                  type="email"
                  placeholder="Email address"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  required
                  autoComplete="email"
                  className="ls-input"
                />
              </div>
              <div className="ls-field">
                <span className="ls-field-icon">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
                </span>
                <input
                  type="password"
                  placeholder="Password"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  required
                  autoComplete="current-password"
                  className="ls-input"
                />
              </div>

              <div className="ls-forgot-row">
                <button type="button" className="ls-forgot" onClick={handleForgotPassword}>
                  Forgot password?
                </button>
              </div>

              <button type="submit" className="ls-submit-btn" disabled={busy}>
                {busy ? 'Signing in…' : 'Sign in →'}
              </button>
            </form>

            {/* Google */}
            <button onClick={handleGoogleLogin} className="ls-google-btn">
              <img src="https://www.svgrepo.com/show/475656/google-color.svg" alt="Google" width="18" height="18" />
              Continue with Google
            </button>

            {/* Switch to signup */}
            <p className="ls-switch">
              Don't have an account?{' '}
              <button type="button" onClick={() => navigate('/signup')} className="ls-switch-link">Create account</button>
            </p>

          </div>
        </div>
      </div>
    </div>
  );
}
