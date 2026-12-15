import { createRoot } from "react-dom/client";
import { useEffect, useMemo } from "react";
import { HashRouter, Routes, Route, Link, useLocation, Navigate } from "react-router-dom";
import { ToastProvider } from "../src/context/ToastProvider";
import "../src/styles/global.css";
import Admin from "../src/pages/Admin/AdminDashboard";
import Teacher from "../src/pages/Teacher/TeacherDashboard";
import Reports from "../src/pages/Teacher/AllReports";
import Editor from "../src/pages/Teacher/EditQuiz";
import Generator from "../src/pages/Teacher/AIQuizGenerator";
import Student from "../src/pages/Student/StudentDashboard";
import Subject from "../src/pages/Student/SubjectDetail";
import Exam from "../src/pages/Student/QuizAttempt";
import Result from "../src/pages/Student/Result";
import { auth, AuthContext, users } from "./store";
export function Practice() {
  const { pathname } = useLocation();
  const key = pathname.startsWith("/teacher") ? "teacher" : pathname === "/admin" ? "admin" : "student";
  const user = users.find((u) => u.id === key);
  const currentUser = useMemo(() => {
    const profile = user || { name: key, role: key, id: key, email: key + "@example.edu" };
    return { ...profile, uid: key, displayName: profile.name };
  }, [user, key]);
  useEffect(() => {
    auth.currentUser = currentUser;
  }, [currentUser]);
  return (
    <AuthContext.Provider value={{ currentUser, role: key, profile: currentUser, approved: true }}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flexWrap: "wrap",
          gap: "8px 17px",
          background: "#163f36",
          color: "white",
          font: "13px system-ui",
          padding: "11px",
        }}
      >
        <b>Practice workspace</b>
        <span>Sample data and AI responses · Reload to reset</span>
        <nav aria-label="Practice roles" style={{ display: "flex", gap: "17px", alignItems: "center" }}>
          {["student", "teacher", "admin"].map((k) => (
            <Link
              key={k}
              to={"/" + k}
              aria-current={k === key ? "true" : undefined}
              style={{
                color: "white",
                textTransform: "capitalize",
                fontWeight: k === key ? 700 : 400,
                textDecoration: k === key ? "underline" : "none",
              }}
            >
              {k}
            </Link>
          ))}
          {location.protocol !== "file:" && (
            <a style={{ color: "white" }} href="/">
              Exit demo
            </a>
          )}
        </nav>
      </div>
      <ToastProvider key={key}>
        <Routes>
          <Route path="/admin" element={<Admin />} />
          <Route path="/teacher" element={<Teacher />} />
          <Route path="/teacher/reports" element={<Reports />} />
          <Route path="/teacher/analytics/:quizId" element={<Reports />} />
          <Route path="/teacher/ai-generator" element={<Generator />} />
          <Route path="/teacher/edit/:quizId" element={<Editor />} />
          <Route path="/student" element={<Student />} />
          <Route path="/subject/:subjectId" element={<Subject />} />
          <Route path="/quiz/:quizId" element={<Exam />} />
          <Route path="/result" element={<Result />} />
          <Route path="*" element={<Navigate replace to="/student" />} />
        </Routes>
      </ToastProvider>
    </AuthContext.Provider>
  );
}
createRoot(document.getElementById("root")).render(
  <HashRouter>
    <Practice />
  </HashRouter>,
);
