import { createRoot } from "react-dom/client";
import { HashRouter, Routes, Route, Link, useLocation, Navigate } from "react-router-dom";
import { ToastProvider } from "../src/context/ToastContext";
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
function Practice() {
  const { pathname } = useLocation();
  const key = pathname.startsWith("/teacher") ? "teacher" : pathname === "/admin" ? "admin" : "student";
  const user = users.find((u) => u.id === key) || {
    name: key,
    role: key,
    id: key,
    email: key + "@example.edu",
  };
  auth.currentUser = { ...user, uid: key, displayName: user.name };
  return (
    <AuthContext.Provider
      value={{ currentUser: auth.currentUser, role: key, profile: user, approved: true }}
    >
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
        {["student", "teacher", "admin"].map((k) => (
          <Link
            key={k}
            to={"/" + k}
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
      </div>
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
        <Route path="*" element={<Navigate replace to="/teacher" />} />
      </Routes>
    </AuthContext.Provider>
  );
}
createRoot(document.getElementById("root")).render(
  <HashRouter>
    <ToastProvider>
      <Practice />
    </ToastProvider>
  </HashRouter>,
);
