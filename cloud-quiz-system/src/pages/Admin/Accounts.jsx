import { useState, useContext } from "react";
import { Link } from "react-router-dom";
import { FiUserPlus, FiCheck, FiChevronDown, FiTrash2 } from "react-icons/fi";
import { getApp, initializeApp, deleteApp } from "firebase/app";
import {
  initializeAuth,
  sendEmailVerification,
  inMemoryPersistence,
  createUserWithEmailAndPassword,
  deleteUser,
} from "firebase/auth";
import { doc, setDoc } from "firebase/firestore";
import { db } from "../../firebase/firebase";
import { AuthContext } from "../../context/AuthContext";
import { Field, Filter, Identity, Search } from "./Elements";
import { matches, stamp, plural } from "./metrics";

import { changeProfiles } from "./changeProfiles";
export function Directory({ users, params, busy, ask }) {
  const { currentUser } = useContext(AuthContext);
  const [term, search] = useState("");
  const [role, setRole] = useState(
    ["student", "teacher"].includes(params.get("role")) ? params.get("role") : "all",
  );
  const [status, setStatus] = useState(params.get("status") === "pending" ? "pending" : "all");
  const [order, sort] = useState("newest");
  const [selected, select] = useState([]);
  const [expanded, open] = useState(null);
  const [page, go] = useState(0);
  const editable = (u) => u.role !== "admin" && u.id !== currentUser.uid;
  const approved = (u) => u.approved || u.role === "admin";
  const result = users.filter(
    (u) =>
      matches(term, u.email, u.name, u.displayName) &&
      (role === "all" || role === u.role) &&
      (status === "all" || Boolean(approved(u)) === (status === "approved")),
  );
  if (order === "oldest") result.reverse();
  if (order === "email") result.sort((a, b) => (a.email || "").localeCompare(b.email || ""));
  const pages = Math.max(1, Math.ceil(result.length / 20)),
    index = Math.min(page, pages - 1);
  const visible = result.slice(index * 20, index * 20 + 20);
  const eligible = visible.filter(editable);
  const chosen = eligible.filter((u) => selected.includes(u.id));
  const pending = chosen.filter((u) => !approved(u));
  const all = eligible.length > 0 && chosen.length === eligible.length;
  function clear() {
    select([]);
    open(null);
  }
  const reset = (fn) => (v) => {
    clear();
    go(0);
    fn(v);
  };
  const change = (items, kind) => ask(changeProfiles(items, kind, clear));
  return (
    <>
      <div className="spread">
        <div className="row filters">
          <Search label="Search name or email" value={term} change={reset(search)} />
          <Filter
            label="Role"
            items={{ all: "All roles", student: "Students", teacher: "Teachers", admin: "Admins" }}
            value={role}
            change={reset(setRole)}
          />
          <Filter
            label="Approval"
            items={{ all: "All statuses", pending: "Pending", approved: "Approved" }}
            value={status}
            change={reset(setStatus)}
          />
          <Filter
            label="Sort"
            items={{ newest: "Newest first", oldest: "Oldest first", email: "By email" }}
            value={order}
            change={reset(sort)}
          />
        </div>
        <Link className="solid" to="/admin?tab=create">
          <FiUserPlus />
          Add teacher
        </Link>
      </div>
      <section className="paper directory">
        <div className="spread">
          <label className="row">
            <input
              type="checkbox"
              checked={all}
              disabled={!eligible.length || busy}
              onChange={() => select(all ? [] : eligible.map((u) => u.id))}
            />
            Select page
          </label>
          {chosen.length ? (
            <div className="row">
              <strong>{chosen.length} selected</strong>
              <button
                disabled={busy || !pending.length}
                className="solid"
                onClick={() => change(pending, "approve")}
              >
                Approve ({pending.length})
              </button>
              <button disabled={busy} className="low" onClick={() => change(chosen, "remove")}>
                Delete ({chosen.length})
              </button>
            </div>
          ) : (
            <p>{plural(result.length, "account")}</p>
          )}
        </div>
        <div className="userRow tablehead">
          <span />
          <span>Account</span>
          <span>Role</span>
          <span>Approval</span>
          <span>Joined</span>
          <span>Actions</span>
        </div>
        {visible.map((u) => (
          <div key={u.id} className="userBlock">
            <div className="userRow">
              <input
                type="checkbox"
                aria-label={"Select " + u.email}
                disabled={!editable(u) || busy}
                checked={chosen.includes(u)}
                onChange={() =>
                  select(
                    selected.includes(u.id) ? selected.filter((x) => x !== u.id) : [...selected, u.id],
                  )
                }
              />
              <Identity user={u} detail={u.name || u.displayName ? u.email : ""} />
              <span className="role">{u.role}</span>
              <span className={approved(u) ? "status" : "status attention"}>
                {approved(u) ? "Approved" : "Pending"}
              </span>
              <p className="joined">{stamp(u.createdAt)}</p>
              <div className="actions">
                {editable(u) ? (
                  <>
                    {!approved(u) && (
                      <button
                        className="outline"
                        disabled={busy}
                        onClick={() => change([u], "approve")}
                      >
                        <FiCheck />
                        Approve
                      </button>
                    )}
                    <button
                      aria-label={"Manage " + u.email}
                      aria-expanded={expanded === u.id}
                      onClick={() => open(expanded === u.id ? null : u.id)}
                    >
                      {approved(u) && "Manage"}
                      <FiChevronDown />
                    </button>
                  </>
                ) : (
                  <p>{u.id === currentUser.uid ? "Your account" : "Admin"}</p>
                )}
              </div>
            </div>
            {expanded === u.id && editable(u) && (
              <div className="row manage">
                <button
                  disabled={busy}
                  onClick={() => change([u], u.role === "teacher" ? "demote" : "promote")}
                >
                  {u.role === "teacher" ? "Move to students" : "Make teacher"}
                </button>
                {approved(u) && (
                  <button disabled={busy} onClick={() => change([u], "revoke")}>
                    Revoke approval
                  </button>
                )}
                <button disabled={busy} className="low" onClick={() => change([u], "remove")}>
                  <FiTrash2 />
                  Delete profile
                </button>
              </div>
            )}
          </div>
        ))}
        {!result.length && <p className="empty">No matching accounts.</p>}
        {pages > 1 && (
          <div className="spread pager">
            <button disabled={!index} onClick={() => reset(go)(index - 1)}>
              Previous
            </button>
            <p>
              Page {index + 1} of {pages}
            </p>
            <button disabled={index + 1 === pages} onClick={() => reset(go)(index + 1)}>
              Next
            </button>
          </div>
        )}
      </section>
    </>
  );
}

// Isolate the new teacher's sign-in so profile writes still use the admin session.
async function provision(name, email, password) {
  const app = initializeApp(getApp().options, "teacher-" + crypto.randomUUID());
  try {
    const secondary = initializeAuth(app, { persistence: inMemoryPersistence });
    const { user } = await createUserWithEmailAndPassword(secondary, email, password);
    try {
      await setDoc(doc(db, "users", user.uid), {
        name,
        email,
        role: "teacher",
        approved: true,
        createdAt: Date.now(),
      });
    } catch (e) {
      try {
        await deleteUser(user);
      } catch {
        throw Error(
          "Teacher sign-in created, but profile setup failed. Check Firebase Authentication before retrying.",
        );
      }
      throw e;
    }
    try {
      await sendEmailVerification(user);
    } catch {
      return false;
    }
    return true;
  } finally {
    await deleteApp(app);
  }
}
export function TeacherForm({ teachers, ask, busy }) {
  const [notice, setNotice] = useState("");
  const [name, setName] = useState(""),
    [email, setEmail] = useState(""),
    [password, setPassword] = useState("");
  function submit(e) {
    e.preventDefault();
    ask({
      title: "Create teacher account?",
      detail:
        email.trim() +
        " will receive an approved teacher profile. They must verify their email before signing in.",
      label: "Create account",
      message: "Teacher account created.",
      action: async () => {
        const sent = await provision(name.trim(), email.trim(), password);
        setNotice(
          sent
            ? "Verification email sent."
            : "Account created. Ask the teacher to request another verification email from sign-in.",
        );
        setName("");
        setEmail("");
        setPassword("");
      },
    });
  }
  return (
    <div className="columns">
      <form className="paper stack" onSubmit={submit}>
        <h2>Teacher details</h2>
        <p>Teachers must verify their email. Share the temporary password privately.</p>
        {notice && <p role="status">{notice}</p>}
        <Field
          label="Full name (optional)"
          autoComplete="off"
          placeholder="Teacher name"
          value={name}
          change={setName}
        />
        <Field
          label="Email address"
          required
          type="email"
          autoComplete="off"
          placeholder="teacher@school.edu"
          value={email}
          change={setEmail}
        />
        <Field
          label="Temporary password"
          autoComplete="new-password"
          placeholder="At least 6 characters"
          required
          type="password"
          minLength={6}
          value={password}
          change={setPassword}
        />
        <button className="solid" disabled={busy}>
          <FiUserPlus />
          Create teacher
        </button>
      </form>
      <section className="paper">
        <div className="spread">
          <h2>Teachers · {teachers.length}</h2>
          <Link to="/admin?tab=users">Manage users</Link>
        </div>
        {teachers.slice(0, 8).map((t) => (
          <div className="line" key={t.id}>
            <Identity user={t} />
            <p>{t.approved ? "Approved" : "Pending"}</p>
          </div>
        ))}
        {!teachers.length && <p>No teachers yet.</p>}
      </section>
    </div>
  );
}
