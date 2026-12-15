import { useEffect, useState } from "react";
import { getAllUsers } from "../../services/userService";
import Conversation from "./Conversation";

export default function AskTeacher() {
  const [teachers, setTeachers] = useState(null);
  useEffect(() => {
    getAllUsers("teacher")
      .then((users) => setTeachers(users.filter((u) => u.role === "teacher")))
      .catch(() => setTeachers(false));
  }, []);
  return teachers ? (
    <Conversation contacts={teachers} />
  ) : (
    <p>{teachers === false ? "Could not load teachers." : "Loading teachers…"}</p>
  );
}
