import { useState } from "react";
import { FiRadio, FiTrash2 } from "react-icons/fi";
import { collection, doc, addDoc, deleteDoc, serverTimestamp } from "firebase/firestore";
import { auth, db } from "../../firebase/firebase";
import { Field, Filter } from "./Elements";
import { when } from "./metrics";
const types = { info: "Information", warning: "Warning", success: "Success", danger: "Urgent" };
export function Notice({ items, remove, busy }) {
  if (items === false)
    return (
      <p role="alert">
        Announcements are unavailable. Check your connection and Firestore permissions.
      </p>
    );
  if (!items) return <p>Loading announcements…</p>;
  if (!items.length) return <p>No announcements yet.</p>;
  return items.map((a) => (
    <article className="notice" key={a.id}>
      <div className="spread">
        <div className="row">
          <small className={a.type === "danger" ? "low" : ""}>{types[a.type] || "Information"}</small>
          <time>{when(a.createdAt)}</time>
        </div>
        {remove && (
          <button
            className="low"
            aria-label={"Delete " + a.title}
            disabled={busy}
            onClick={() => remove(a)}
          >
            <FiTrash2 />
          </button>
        )}
      </div>
      <h3>{a.title}</h3>
      <p>{a.body}</p>
    </article>
  ));
}
export function Announcements({ notices, ask, busy }) {
  const [title, setTitle] = useState(""),
    [body, setBody] = useState(""),
    [type, setType] = useState("info");
  function post(e) {
    e.preventDefault();
    ask({
      title: "Post announcement?",
      detail: types[type] + " · " + title.trim() + "\n\n" + body.trim(),
      label: "Post announcement",
      message: "Announcement posted.",
      reload: false,
      action: async () => {
        await addDoc(collection(db, "announcements"), {
          title: title.trim(),
          body: body.trim(),
          type,
          createdBy: auth.currentUser.uid,
          createdAt: serverTimestamp(),
        });
        setTitle("");
        setBody("");
        setType("info");
      },
    });
  }
  function remove(a) {
    ask({
      title: "Delete announcement?",
      detail: "“" + a.title + "” will be permanently removed.",
      danger: true,
      label: "Delete announcement",
      message: "Announcement removed.",
      reload: false,
      action: () => deleteDoc(doc(db, "announcements", a.id)),
    });
  }
  return (
    <div className="columns board">
      <form className="paper stack" onSubmit={post}>
        <div className="spread">
          <h2>New announcement</h2>
          <Filter label="Announcement type" items={types} value={type} change={setType} />
        </div>
        <Field
          label="Title"
          placeholder="Exam schedule update"
          required
          value={title}
          change={setTitle}
        />
        <Field
          label="Message"
          as="textarea"
          rows={7}
          required
          placeholder="What should people know?"
          value={body}
          change={setBody}
        />
        <button className="solid" disabled={busy || !notices || !body.trim() || !title.trim()}>
          <FiRadio />
          Review announcement
        </button>
      </form>
      <section className="paper">
        <h2>Posted announcements</h2>
        <Notice items={notices} remove={remove} busy={busy} />
      </section>
    </div>
  );
}
