// Import Firebase core
import { initializeApp } from "firebase/app";

// Import Auth + Google
import { getAuth, GoogleAuthProvider } from "firebase/auth";

// Import Firestore
import { doc, getFirestore } from "firebase/firestore";

// Your Firebase config
const firebaseConfig = import.meta.env.VITE_FIREBASE_CONFIG ? JSON.parse(import.meta.env.VITE_FIREBASE_CONFIG) : {
  apiKey: "AIzaSyBa-SshMkcn8jlUJ_Fj9aUQz94YzDnnJl4",
  authDomain: "cloudquizsystem-74f42.firebaseapp.com",
  projectId: "cloudquizsystem-74f42",
  storageBucket: "cloudquizsystem-74f42.firebasestorage.app",
  messagingSenderId: "1056811212048",
  appId: "1:1056811212048:web:1b70877eabfa7204bb9995",
};

// Initialize app
const app = initializeApp(firebaseConfig);

// ✅ EXPORT THESE (IMPORTANT)
export const auth = getAuth(app);
// Each class has a stable URL. Switching classes reloads the app, clearing live listeners.
export const classId =
  window.location.pathname.match(/^\/c\/([a-zA-Z0-9_-]{1,128})(?:\/|$)/)?.[1] ||
  "";
const root = getFirestore(app);
export const db = classId ? doc(root, "classrooms", classId) : root;
export const googleProvider = new GoogleAuthProvider();
