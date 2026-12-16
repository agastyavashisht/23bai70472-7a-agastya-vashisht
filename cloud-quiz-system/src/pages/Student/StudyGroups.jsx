import { useContext, useState, useEffect } from "react";
import { collection, addDoc, getDocs } from "firebase/firestore";
import { db } from "../../firebase/firebase";
import { AuthContext } from "../../context/AuthContext";
import Conversation from "./Conversation";

export default function StudyGroups() {
  const {
    currentUser: { uid },
  } = useContext(AuthContext);
  const [groups, setGroups] = useState(null);
  useEffect(() => {
    getDocs(collection(db, "studyGroups"))
      .then((snapshot) => setGroups(snapshot.docs.map((d) => ({ ...d.data(), id: d.id }))))
      .catch(() => setGroups(false));
  }, []);
  async function create(name) {
    const group = { name, createdBy: uid, createdAt: Date.now(), members: [uid] };
    const ref = await addDoc(collection(db, "studyGroups"), group);
    const next = { ...group, id: ref.id };
    setGroups((previous) => [next, ...previous]);
    return next;
  }
  return groups ? (
    <>
      <p>Study groups and their messages are shared with students in this learning space.</p>
      <Conversation contacts={groups} group create={create} />
    </>
  ) : (
    <p>{groups === false ? "Could not load groups." : "Loading groups…"}</p>
  );
}
