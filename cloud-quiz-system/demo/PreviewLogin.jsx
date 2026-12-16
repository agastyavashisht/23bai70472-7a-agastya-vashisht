import { useState, useRef, useEffect } from "react";
import { Link } from "react-router-dom";
import { FiArrowRight } from "react-icons/fi";
import AuthLayout, { Field } from "../src/components/CloudGuide";
import { identities, user } from "./previewData";

const samplePassword = "Sample-only";
export default function PreviewLogin({ signup, enter, onTry }) {
  const account = "teacher";
  const [name, rename] = useState("Alex Morgan");
  const [password, edit] = useState(samplePassword);
  const [confirm, repeat] = useState(samplePassword);
  const [issue, say] = useState("");
  const [busy, wait] = useState(false);
  const timer = useRef();

  const nextId = "sample" + Object.keys(identities).length;
  useEffect(() => () => clearTimeout(timer.current), []);
  function submit(e) {
    e.preventDefault();
    if (busy) return;
    if (signup) {
      if (!name.trim()) return say("Enter a sample name.");
      if (password !== confirm) return say("The passwords don’t match.");
      identities[nextId] = name.trim();
      enter(nextId);
      return;
    }
    wait(true);
    timer.current = setTimeout(
      () => enter(account),
      matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 1050,
    );
  }
  return (
    <AuthLayout
      signup={signup}
      busy={busy}
      onTry={onTry}
      title={signup ? "Create your account" : "Sign in to EdCue"}
      subtitle="Offline preview · Use the sample details only"
    >
      <form onSubmit={submit} autoComplete="off">
        {signup && (
          <Field
            label="Full name"
            value={name}
            onChange={rename}
            autoComplete="off"
            maxLength={60}
          />
        )}
        <Field
          label="Email address"
          type="email"
          value={user(signup ? nextId : account).email}
          readOnly
          autoComplete="off"
        />
        <Field
          label="Password"
          type="password"
          autoComplete="off"
          value={password}
          onChange={edit}
          placeholder="Sample text only"
        />
        {signup ? (
          <Field
            label="Confirm password"
            type="password"
            autoComplete="off"
            value={confirm}
            onChange={repeat}
          />
        ) : (
          <button
            type="button"
            className="cq-forgot"
            onClick={() => {
              edit(samplePassword);
              say("Sample password restored. No email was sent.");
            }}
          >
            Forgot password?
          </button>
        )}
        {issue && (
          <p className="cq-note" role="status">
            {issue}
          </p>
        )}
        <button className="cq-primary" disabled={busy}>
          {busy ? "Signing in…" : signup ? "Create account" : "Sign in"}{" "}
          <FiArrowRight />
        </button>
      </form>
      {signup ? (
        <p className="cq-note">
          This sample lasts until reload. No password is saved.
        </p>
      ) : (
        <>
          <p className="cq-note">
            New to EdCue? <Link to="/signup">Create account</Link>
          </p>
        </>
      )}
    </AuthLayout>
  );
}
