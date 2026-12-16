import { classAccess, scopedStore } from "../classAccess.js";
import admin from "../firebase-admin.js";
import { db } from "../firebase-admin.js";

/**
 * Verify Firebase ID token from Authorization header
 * Attaches decoded user + Firestore role to req.user
 */
export async function identity(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader?.startsWith("Bearer ")) {
    return res.status(401).json({ error: "No token provided" });
  }

  const token = authHeader.split("Bearer ")[1];

  try {
    const decoded = await admin.auth().verifyIdToken(token);

    // Fetch role from Firestore
    const userDoc = await db.collection("users").doc(decoded.uid).get();
    const userData = userDoc.data();

    const email = decoded.email?.trim().toLowerCase();
    if (
      !decoded.email_verified ||
      !email ||
      userData?.suspended === true ||
      ["admin@quiz.com", "teacher@quiz.com", "student@quiz.com"].includes(email)
    )
      return res.status(403).json({ error: "Sign in with a verified email." });
    const legacy =
      userData?.approved === true &&
      ["admin", "teacher", "student"].includes(userData.role)
        ? userData.role
        : null;
    req.user = {
      uid: decoded.uid,
      email,
      name: decoded.name || userData?.name || "",
      legacy,
      platform: legacy === "admin",
    };
    next();
  } catch (err) {
    return res.status(401).json({ error: "Invalid token" });
  }
}

/**
 * Require teacher or admin role
 */
export function requireTeacher(req, res, next) {
  if (req.user?.role !== "teacher" && req.user?.role !== "admin") {
    return res.status(403).json({ error: "Teacher access required" });
  }
  next();
}

/**
 * Require approved student
 */
export function requireStudent(req, res, next) {
  if (req.user?.role !== "student") {
    return res.status(403).json({ error: "Student access required" });
  }
  if (!req.user?.approved) {
    return res.status(403).json({ error: "Account not approved yet" });
  }
  next();
}

export function verifyToken(req, res, next) {
  if (
    Object.values(req.params).some(
      (id) => !id || id.includes("/") || id === ".." || id === ".",
    )
  )
    return res.status(400).json({ error: "Invalid identifier." });
  return identity(req, res, async () => {
    try {
      const cid = req.get("X-Classroom");
      req.db = db;
      if (cid) {
        const a = await classAccess(db, cid, req.user);
        req.db = scopedStore(db, a.room);
        req.user = { ...req.user, role: a.role, approved: true, cid };
      } else {
        if (!req.user.legacy)
          return res.status(403).json({ error: "Choose a classroom first." });
        req.user = { ...req.user, role: req.user.legacy, approved: true };
      }
      next();
    } catch (err) {
      res.status(err.status || 503).json({
        error: err.status ? err.message : "Cannot check class membership.",
      });
    }
  });
}
