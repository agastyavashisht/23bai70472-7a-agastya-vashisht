import { createRoot } from "react-dom/client";
import "../src/edcueIcon";
import EdCue from "../src/components/EdCue";
import { useEffect, useMemo, useState } from "react";
import {
  HashRouter,
  MemoryRouter,
  Routes,
  Route,
  Link,
  useLocation,
  useNavigate,
  Navigate,
} from "react-router-dom";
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
import { auth, AuthContext, signOut, users } from "./store";
import WorkspacePreview from "./WorkspacePreview";
import PreviewLogin from "./PreviewLogin";
import { demoEntry, hostedStart, routeMatches } from "./entry";
import { returnToHub, getOpenRoom, prepareCollege } from "./previewData";

const offline = location.protocol === "file:";

export function Practice() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  // Hosted demo links already came from a role button on the live sign-in page.
  const [account, select] = useState(() =>
    !offline && /^\/(student|teacher|admin)$/.test(pathname)
      ? pathname.slice(1)
      : null,
  );
  function enter(id) {
    select(id);
    navigate("/workspaces", { replace: true });
  }
  const entry = demoEntry(pathname, account, offline);
  useEffect(() => {
    if (entry === "exit") signOut();
  }, [entry]);
  if (entry === "exit") return null;
  if (entry === "tour") return <CollegeEntry enter={enter} leave={signOut} />;
  if (entry === "login" || entry === "signup")
    return (
      <PreviewLogin
        key={pathname}
        signup={pathname === "/signup"}
        enter={enter}
        onTry={() => navigate("/tour")}
      />
    );
  if (entry === "redirect") return <Navigate replace to="/" />;
  if (entry === "workspaces")
    return <WorkspacePreview who={account} select={select} leave={signOut} />;
  if (!routeMatches(pathname, account, getOpenRoom()))
    return <Navigate replace to="/workspaces" />;
  return <Dashboard account={account} select={select} leave={signOut} />;
}
function CollegeEntry({ enter, leave }) {
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    prepareCollege()
      .then(() => {
        if (active) enter("owner");
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, [enter]);
  return (
    <main className="tourLoading">
      <EdCue />
      <p role="status">
        {error
          ? "Unable to open the sample college. Reload to retry."
          : "Opening Westbridge College…"}
      </p>
      {error && <button onClick={leave}>Back to sign in</button>}
    </main>
  );
}
function Dashboard({ account, select, leave }) {
  const navigate = useNavigate();
  const room = getOpenRoom();
  const key = room?.role || account;
  const currentUser = useMemo(() => {
    if (room) return room.profile;
    const profile = users.find((p) => p.id === account);
    return { ...profile, uid: account, displayName: profile.name };
  }, [room, account]);
  useEffect(() => {
    auth.currentUser = currentUser;
  }, [currentUser]);
  return (
    <AuthContext.Provider
      value={{ currentUser, role: key, profile: currentUser, approved: true }}
    >
      <div className="ws-demo">
        <b>{getOpenRoom()?.name || "Sample dashboard"}</b>
        <span>
          {currentUser.name} ·{" "}
          {account === "owner" && room?.role === "teacher"
            ? "Teaching as institute owner"
            : key}
        </span>
        {["teacher", "admin"].includes(key) && (
          <Link to="/workspaces" state={{ students: room?.id || "choose" }} onClick={returnToHub}>Add students</Link>
        )}
        <Link to="/workspaces" onClick={returnToHub}>
          {account === "owner" && room ? "Back to institution" : "Workspaces"}
        </Link>
        {!getOpenRoom() && (
          <select
            aria-label="View dashboard as"
            value={key}
            onChange={(e) => {
              select(e.target.value);
              navigate("/" + e.target.value);
            }}
          >
            <option value="student">Student</option>
            <option value="teacher">Teacher</option>
            <option value="admin">Platform admin</option>
          </select>
        )}
        <button onClick={leave}>Exit preview</button>
      </div>
      <ToastProvider key={account + ":" + (room?.id || key)}>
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
const root = createRoot(document.getElementById("root"));
if (offline) {
  root.render(
    <HashRouter>
      <Practice />
    </HashRouter>,
  );
} else {
  const start = hostedStart(
    location.hash,
    performance.getEntriesByType?.("navigation")[0]?.type,
  );
  if (start) {
    // Internal navigation must not leave class or exam URLs in browser history.
    root.render(
      <MemoryRouter initialEntries={[start]}>
        <Practice />
      </MemoryRouter>,
    );
  } else {
    location.replace("/");
  }
}
