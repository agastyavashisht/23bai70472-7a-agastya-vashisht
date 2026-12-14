import { useState, useEffect, useRef, useContext } from "react";
import {
  addDoc,
  collection,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  where,
} from "firebase/firestore";
import { FiSend, FiPlus, FiMessageSquare } from "react-icons/fi";
import { db } from "../../firebase/firebase";
import { getUserById } from "../../services/userService";
import { AuthContext } from "../../context/AuthContext";
import { ToastContext } from "../../context/ToastContext";

export default function Conversation({ contacts, group = false, create }) {
  const [chosen, select] = useState(null);
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const { error } = useContext(ToastContext);
  async function submit(e) {
    e.preventDefault();
    const name = e.currentTarget.elements.groupName.value.trim();
    if (!name || busy) return;
    setBusy(true);
    try {
      const entry = await create(name);
      select(entry);
      setCreating(false);
    } catch {
      error("Could not create this group. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="inbox">
      <section className="paper">
        <div className="spread">
          <h2>{group ? "My groups" : "Teachers"}</h2>
          {group && (
            <button onClick={() => setCreating(!creating)}>
              {creating ? (
                "Cancel"
              ) : (
                <>
                  <FiPlus />
                  New group
                </>
              )}
            </button>
          )}
        </div>
        {creating && (
          <form onSubmit={submit}>
            <input required name="groupName" placeholder="Group name" aria-label="Group name" />
            <button className="solid" disabled={busy}>
              Create group
            </button>
          </form>
        )}
        {!contacts.length && (
          <p className="empty">
            {group ? "Create a group to start studying together." : "No teachers are available."}
          </p>
        )}
        {contacts.map((item) => (
          <button
            key={item.id}
            className="person"
            aria-pressed={chosen?.id === item.id}
            onClick={() => select(item)}
          >
            <b className="initial">{(item.name || item.email || "?")[0].toUpperCase()}</b>
            <span>
              {item.name || item.email}
              {!group && item.name && <p>{item.email}</p>}
            </span>
          </button>
        ))}
      </section>
      {chosen ? (
        <Thread key={chosen.id} contact={chosen} group={group} />
      ) : (
        <section className="paper empty">
          <FiMessageSquare />
          <h2>{group ? "Choose a group" : "Choose a teacher"}</h2>
          <p>Your conversation will appear here.</p>
        </section>
      )}
    </div>
  );
}

function Thread({ contact, group }) {
  const {
    currentUser: { uid },
  } = useContext(AuthContext);
  const { error } = useContext(ToastContext);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [issue, setIssue] = useState("");
  const log = useRef(null);
  const id = contact.id;
  useEffect(() => {
    let revision = 0;
    const names = new Map();
    const source = group
      ? query(collection(db, "studyGroups", id, "messages"), orderBy("timestamp", "asc"))
      : query(
          collection(db, "messages"),
          where("participants", "array-contains", uid),
          orderBy("timestamp", "asc"),
        );
    const unsubscribe = onSnapshot(
      source,
      async (snap) => {
        const version = ++revision;
        let rows = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
        if (group) {
          rows = await Promise.all(
            rows.map(async (row) => {
              if (!names.has(row.userId))
                names.set(
                  row.userId,
                  getUserById(row.userId).catch(() => null),
                );
              const author = await names.get(row.userId);
              return { ...row, author: author?.name || author?.email || "Member" };
            }),
          );
        } else rows = rows.filter((row) => row.participants.includes(id));
        if (revision === version) setMessages(rows);
      },
      () => setIssue("Unable to load messages. Check your connection and reopen this conversation."),
    );
    return () => {
      revision++;
      unsubscribe();
    };
  }, [id, uid, group]);
  useEffect(() => {
    log.current.scrollTop = log.current.scrollHeight;
  }, [messages]);
  async function send(e) {
    e.preventDefault();
    if (!text.trim() || sending) return;
    setSending(true);
    const source = group ? collection(db, "studyGroups", id, "messages") : collection(db, "messages");
    const sender = group
      ? { userId: uid }
      : { senderId: uid, receiverId: id, participants: [uid, id], read: false };
    try {
      await addDoc(source, { text: text.trim(), ...sender, timestamp: serverTimestamp() });
      setText("");
    } catch {
      error("Unable to send. Please try again.");
    } finally {
      setSending(false);
    }
  }
  return (
    <section className="paper">
      <h2>{contact.name || contact.email}</h2>
      <div ref={log} className="conversation" role="log">
        {!messages.length && <p className="empty">{issue || "Send the first message."}</p>}
        {messages.map((m) => (
          <div key={m.id} className={(m.userId || m.senderId) === uid ? "mine" : "bubble"}>
            {group && <strong>{m.author}</strong>}
            <div>{m.text}</div>
            <time>
              {m.timestamp?.toDate?.()?.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
            </time>
          </div>
        ))}
      </div>
      <form className="compose" onSubmit={send}>
        <input
          aria-label="Message"
          placeholder="Write a message…"
          value={text}
          onChange={(e) => setText(e.target.value)}
          disabled={sending}
        />
        <button className="solid" disabled={sending || !text.trim()}>
          <FiSend /> Send
        </button>
      </form>
    </section>
  );
}
