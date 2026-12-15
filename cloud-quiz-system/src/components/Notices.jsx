import { useEffect, useState } from "react";
import { collection, onSnapshot, orderBy, query, limit } from "firebase/firestore";
import { db } from "../firebase/firebase";
import { FiRadio } from "react-icons/fi";
export default function Notices() {
  const [items, set] = useState([]);
  useEffect(
    () =>
      onSnapshot(
        query(collection(db, "announcements"), orderBy("createdAt", "desc"), limit(5)),
        (snap) => set(snap.docs.map((d) => ({ ...d.data(), id: d.id }))),
        () => set(null),
      ),
    [],
  );
  if (!items) return <p>Announcements unavailable.</p>;
  if (!items.length) return null;
  return (
    <section className="paper notices">
      <details>
        <summary>
          <FiRadio /> Announcements ({items.length}) · {items[0].title}
        </summary>
        {items.map((a) => (
          <article key={a.id} className="target">
            <small className={a.type === "danger" ? "low" : ""}>
              {a.type} ·{" "}
              {a.createdAt
                ? new Date(a.createdAt?.toMillis?.() ?? a.createdAt).toLocaleDateString()
                : "Posting…"}
            </small>
            <h3>{a.title}</h3>
            <p style={{ whiteSpace: "pre-wrap" }}>{a.body}</p>
          </article>
        ))}
      </details>
    </section>
  );
}
