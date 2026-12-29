import { doc, getFirestore } from "firebase/firestore";
import { app } from "./identity";
import { classId } from "./classPath";

export { auth, googleProvider } from "./identity";
export { classId };
const root = getFirestore(app);
export const db = classId ? doc(root, "classrooms", classId) : root;
