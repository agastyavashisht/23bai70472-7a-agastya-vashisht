import AuthLayout, { Field } from "../../components/CloudGuide";
import { FiArrowRight, FiSettings, FiUsers, FiBookOpen } from "react-icons/fi";
import { FcGoogle } from "react-icons/fc";
import { useState, useContext } from "react";
import {
  signInWithEmailAndPassword,
  signInWithPopup,
  sendPasswordResetEmail,
  sendEmailVerification,
  createUserWithEmailAndPassword
} from "firebase/auth";
import { auth, googleProvider, db } from "../../firebase/firebase";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { useNavigate } from "react-router-dom";
import { ToastContext } from "../../context/ToastContext";


// Demo accounts config
const DEMO_ACCOUNTS = {
  admin:   { email: 'admin@quiz.com',   password: 'admin123',   role: 'admin',   approved: true },
  teacher: { email: 'teacher@quiz.com', password: 'teacher123', role: 'teacher', approved: true },
  student: { email: 'student@quiz.com', password: 'student123', role: 'student', approved: true },
};

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [demoLoading, setDemoLoading] = useState(null);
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
      redirectByRole(user.uid);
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

  /**
   * One-click demo login:
   * 1. Try to sign in directly
   * 2. If account doesn't exist (invalid-credential), create it + Firestore doc, then sign in
   */
  const handleDemoLogin = async (role) => {
    const account = DEMO_ACCOUNTS[role];
    setDemoLoading(role);

    try {
      // Try signing in first
      const userCred = await signInWithEmailAndPassword(auth, account.email, account.password);

      // Make sure Firestore doc exists with correct role
      const userRef = doc(db, "users", userCred.user.uid);
      const userSnap = await getDoc(userRef);
      if (!userSnap.exists()) {
        await setDoc(userRef, {
          email: account.email,
          role: account.role,
          approved: account.approved,
          createdAt: Date.now(),
        });
      }

      success(`Logged in as ${role}!`, 2000);
      redirectByRole(userCred.user.uid);

    } catch (err) {
      // Account doesn't exist yet — create it automatically
      if (err.code === 'auth/invalid-credential' || err.code === 'auth/user-not-found') {
        try {
          info(`Creating demo ${role} account...`, 2000);

          const newCred = await createUserWithEmailAndPassword(auth, account.email, account.password);

          // Save role to Firestore
          await setDoc(doc(db, "users", newCred.user.uid), {
            email: account.email,
            role: account.role,
            approved: account.approved,
            createdAt: Date.now(),
          });

          success(`Demo ${role} account created! Logging in...`, 2000);

          // Navigate based on role
          if (account.role === 'admin') navigate('/admin');
          else if (account.role === 'teacher') navigate('/teacher');
          else navigate('/student');

        } catch (createErr) {
          error('Failed to create demo account: ' + createErr.message, 5000);
        }
      } else {
        error(err.message, 4000);
      }
    } finally {
      setDemoLoading(null);
    }
  };

  return (
    <AuthLayout title="Sign in to CloudQuiz" subtitle="Continue to your dashboard" busy={demoLoading}>
      {statusModal && (
        <div className="cq-modal-backdrop" onClick={() => setStatusModal(null)}>
          <div className="cq-modal" onClick={e => e.stopPropagation()}>
            {statusModal.type === 'pending' && (<>
              <div className="cq-modal-icon">⏳</div>
              <h3>Approval Pending</h3>
              <p>Your <strong>{statusModal.role}</strong> account is awaiting admin approval. Check back soon.</p>
              <button className="cq-modal-btn-primary" onClick={() => setStatusModal(null)}>Got it</button>
            </>)}
            {statusModal.type === 'not_registered' && (<>
              <div className="cq-modal-icon">🤔</div>
              <h3>Account Not Found</h3>
              <p>No account for <strong>{email}</strong>. Want to create one?</p>
              <button className="cq-modal-btn-primary" onClick={() => { setStatusModal(null); navigate('/signup'); }}>✨ Create Account</button>
              <button className="cq-modal-btn-ghost" onClick={() => setStatusModal(null)}>Try Again</button>
            </>)}
            {statusModal.type === 'invalid' && (<>
              <div className="cq-modal-icon">❌</div>
              <h3>Wrong Credentials</h3>
              <p>Email or password is incorrect. Try again or reset your password.</p>
              <button className="cq-modal-btn-primary" onClick={() => setStatusModal(null)}>Try Again</button>
              <button className="cq-modal-btn-ghost" onClick={() => { setStatusModal(null); handleForgotPassword(); }}>🔑 Reset Password</button>
            </>)}
          </div>
        </div>
      )}


      {showResendVerify && <p className="cq-note">Email not verified. Check your inbox. <button onClick={handleResendVerification}>Resend email</button></p>}
      <form onSubmit={handleLogin}>
        <Field label="Email address" type="email" autoComplete="email" placeholder="you@university.edu" value={email} onChange={setEmail}/>
        <Field label="Password" type="password" autoComplete="current-password" placeholder="Enter your password" value={password} onChange={setPassword}/>
        <button type="button" className="cq-forgot" onClick={handleForgotPassword}>Forgot password?</button>
        <button className="cq-primary">Sign in <FiArrowRight/></button>
      </form>
      <button className="cq-outline" onClick={handleGoogleLogin}><FcGoogle/>Continue with Google</button>
      <div className="cq-divider">Try a demo</div>
      <div className="cq-roles">
        {[["student", "Student", FiBookOpen], ["teacher", "Teacher", FiUsers], ["admin", "Admin", FiSettings]].map(([role,label,Icon]) =>
          <button key={role} onClick={() => handleDemoLogin(role)} disabled={demoLoading !== null}>
            <Icon/>{demoLoading === role ? "Opening…" : label}
          </button>)}
      </div>
      <p className="cq-note">New to CloudQuiz? <button onClick={() => navigate("/signup")}>Create account</button></p>
    </AuthLayout>
  );
}
