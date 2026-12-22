import { useContext, useEffect, useState } from "react";
import { Navigate, useLocation } from "react-router-dom";
import {
  getAdditionalUserInfo, isSignInWithEmailLink, signInWithEmailLink,
  signOut, updatePassword, updateProfile,
} from "firebase/auth";
import { auth } from "../../firebase/firebase";
import { AuthContext } from "../../context/AuthContext";
import { workspaceRequest } from "../../services/api";
import { teacherCode } from "../../utils/teacherInvitation";
import AuthLayout, { Field } from "../../components/CloudGuide";

export default function TeacherInvite() {
  const { search, hash } = useLocation();
  const code = teacherCode(hash.slice(1) || new URLSearchParams(search).get("invite"));
  const { currentUser, loading } = useContext(AuthContext);
  if (!code) return <Navigate to="/" replace />;
  if (isSignInWithEmailLink(auth, window.location.href))
    return <EmailLink key={code} code={code} current={currentUser} />;
  if (loading) return <p role="status">Opening teacher invitation…</p>;
  if (!currentUser) return <Navigate to={"/signup#" + code} replace />;
  return <Review key={code + currentUser.uid} user={currentUser} code={code} />;
}

function EmailLink({ code, current }) {
  const [newTeacher, setNewTeacher] = useState(null);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, fail] = useState("");
  async function verify(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const credential = await signInWithEmailLink(auth, email.trim(), window.location.href);
      if (getAdditionalUserInfo(credential)?.isNewUser) {
        setNewTeacher(credential.user);
        return;
      }
      window.location.replace("/invite#" + code);
    } catch {
      fail("Check the invited address. If the sign-in link expired, sign in or create an account below.");
      setBusy(false);
    }
  }
  if (newTeacher) return <Review user={newTeacher} code={code} welcome />;
  return (
    <AuthLayout signup loginTo={"/#" + code} title="Teacher invitation"
      subtitle="Confirm the email that received this link to sign in or create your account.">
      <form onSubmit={verify}>
        <Field label="Invited email" type="email" autoComplete="email" value={email} onChange={setEmail} />
        {problem && <p role="alert">{problem}</p>}
        <button className="cq-primary" disabled={busy}>{busy ? "Checking…" : "Continue"}</button>
      </form>
      {current && <a href={"/invite#" + code}>Continue as {current.email}</a>}
      <a href={"/signup#" + code}>Create an account with a password</a>
    </AuthLayout>
  );
}

function Review({ user, code, welcome = false }) {
  const [invite, show] = useState(null);
  const [problem, fail] = useState("");
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [retry, refresh] = useState(0);
  useEffect(() => {
    let active = true;
    workspaceRequest({ action: "preview", code }).then((result) => {
      if (active) show(result);
    }).catch((err) => { if (active) fail(err.message); });
    return () => { active = false; };
  }, [code, retry]);
  async function accept(event) {
    event.preventDefault();
    if (!invite || busy) return;
    setBusy(true);
    try {
      if (auth.currentUser?.uid !== user.uid) throw Error("Account changed. Open the invitation again.");
      if (welcome) {
        await updatePassword(user, password);
        await updateProfile(user, { displayName: name.trim() });
        await user.getIdToken(true);
      }
      const result = await workspaceRequest({ action: "join", code });
      window.location.replace(result.platformTeacher ? "/teacher" : "/workspaces");
    } catch (err) {
      fail(err.message);
      setBusy(false);
    }
  }
  return (
    <AuthLayout signup loginTo={"/#" + code} title="Teacher invitation"
      subtitle={"Signed in as " + user.email}>
      {problem && <p role="alert">{problem}</p>}
      {!invite && !problem && <p role="status">Checking invitation…</p>}
      {invite && (
        <form onSubmit={accept}>
          <p>Join <strong>{invite.workspace}</strong> as a teacher?</p>
          {welcome && <>
            <Field label="Full name" autoComplete="name" value={name} onChange={setName} />
            <Field label="Choose a password" type="password" autoComplete="new-password"
              minLength={6} value={password} onChange={setPassword} />
          </>}
          <button className="cq-primary" disabled={busy}>{busy ? "Joining…" : "Accept invitation"}</button>
        </form>
      )}
      {!invite && problem && <button className="cq-outline" onClick={() => {
        fail("");
        if (!user.emailVerified) window.location.reload();
        else refresh((value) => value + 1);
      }}>Check again</button>}
      <button className="cq-outline" disabled={busy} onClick={async () => {
        await signOut(auth);
        window.location.replace("/signup#" + code);
      }}>Use another account</button>
    </AuthLayout>
  );
}
