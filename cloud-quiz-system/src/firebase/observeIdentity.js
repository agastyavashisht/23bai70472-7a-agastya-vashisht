import { onAuthStateChanged } from "firebase/auth";
import { auth } from "./identity";

export const observeIdentity = (next, fail) => onAuthStateChanged(auth, next, fail);
