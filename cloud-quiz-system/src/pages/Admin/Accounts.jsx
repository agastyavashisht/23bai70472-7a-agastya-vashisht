import { useState, useContext, useEffect } from "react";
import { Link } from "react-router-dom";
import { FiUserPlus, FiCheck, FiChevronDown, FiTrash2 } from "react-icons/fi";
import { workspaceRequest } from "../../services/api";
import { invitationMessage } from "../../utils/teacherInvitation";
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
          Invite teacher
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

export function TeacherForm({ teachers, ask, busy }) {
  const [email, setEmail] = useState("");
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState([]);
  const [rev, refresh] = useState(0);
  const preview = import.meta.env.MODE === "demo";
  useEffect(() => {
    let live = true;
    workspaceRequest({ action: "teacherInvites" })
      .then(({ invitations }) => { if (live) setPending(invitations); })
      .catch(() => { if (live) setPending(null); });
    return () => { live = false; };
  }, [rev]);
  function send(address) {
    ask({
      title: "Invite a teacher?",
      detail: address + " can accept access to the EdCue teacher dashboard. This replaces your previous invitation to this address.",
      label: preview ? "Create sample" : "Send invitation",
      message: "Invitation saved.",
      reload: false,
      action: async () => {
        const result = await workspaceRequest({ action: "inviteTeacher", email: address });
        setNotice(invitationMessage(result));
        setEmail("");
        refresh((v) => v + 1);
      },
    });
  }
  function cancel(item) {
    ask({
      title: "Cancel invitation?",
      detail: "The link for " + item.email + " will stop working.",
      label: "Cancel invitation",
      message: "Invitation cancelled.",
      reload: false,
      action: async () => {
        await workspaceRequest({ action: "cancelTeacherInvite", code: item.id });
        setNotice("");
        refresh((v) => v + 1);
      },
    });
  }
  return (
    <div className="columns">
      <section className="paper stack">
        <form className="stack" onSubmit={(event) => {
          event.preventDefault();
          send(email.trim());
        }}>
          <h2>Invite a teacher</h2>
          <p>For a specific institute, ask its owner to invite the teacher from the institute’s Teachers tab.</p>
          <p>{preview ? "Preview only. No email will be sent." :
            "We’ll email a one-time link to create an account or sign in. It expires in seven days."}</p>
          <Field label="Teacher email" required type="email" value={email} change={setEmail} />
          <button className="solid" disabled={busy}>
            <FiUserPlus /> {preview ? "Create sample invitation" : "Send invitation"}
          </button>
        </form>
        {notice && <p role="status">{notice}</p>}
        <h2>Your pending invitations</h2>
        {pending === null && <p role="alert">Couldn’t load invitations.
          <button onClick={() => refresh((v) => v + 1)}>Retry</button></p>}
        {pending?.length === 0 && <p>No pending invitations.</p>}
        {pending?.map((item) => (
          <div className="stack" key={item.id}>
            <strong>{item.email}</strong>
            <p>Expires {new Date(item.expires).toLocaleDateString()}</p>
            {!preview && <input aria-label={"Invitation link for " + item.email} readOnly
              value={location.origin + "/invite#" + item.id} onFocus={(event) => event.target.select()} />}
            <div className="row">
              {!preview && <button disabled={busy} onClick={async () => {
                try {
                  await navigator.clipboard.writeText(location.origin + "/invite#" + item.id);
                  setNotice("Link copied.");
                } catch {
                  setNotice("Select the link and copy it manually.");
                }
              }}>Copy link</button>}
              {!preview && <button disabled={busy} onClick={() => send(item.email)}>Resend</button>}
              <button disabled={busy} onClick={() => cancel(item)}>Cancel</button>
            </div>
          </div>
        ))}
      </section>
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
