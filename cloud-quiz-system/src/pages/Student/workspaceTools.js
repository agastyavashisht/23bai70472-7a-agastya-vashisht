import { useState, useEffect } from "react";
import {
  FiGrid,
  FiBookOpen,
  FiFileText,
  FiTarget,
  FiUsers,
  FiMessageSquare,
  FiBarChart2,
} from "react-icons/fi";
export const sections = {
  home: ["Overview", FiGrid],
  tests: ["Exams", FiFileText],
  subjects: ["Subjects", FiBookOpen],
  analytics: ["Progress", FiBarChart2],
  goals: ["Goals", FiTarget],
  groups: ["Study groups", FiUsers],
  messages: ["Ask a teacher", FiMessageSquare],
};

export function date(value, options = { day: "numeric", month: "short", year: "numeric" }) {
  const d = new Date(value?.toMillis?.() ?? value);
  return isNaN(d) ? "—" : d.toLocaleString("en-GB", options);
}

export function at(value) {
  return Number(value?.toMillis?.() ?? value) || Date.parse(value) || 0;
}

export function useStudentTheme() {
  const [dark, setDark] = useState(() => localStorage.getItem("cloudQuizAuthTheme") === "dark");
  function toggle() {
    localStorage.setItem("cloudQuizAuthTheme", dark ? "light" : "dark");
    setDark(!dark);
  }
  return [dark, toggle];
}

export function useClock() {
  const [now, set] = useState(Date.now);
  useEffect(() => {
    const tick = setInterval(() => set(Date.now()), 30000);
    return () => clearInterval(tick);
  }, []);
  return now;
}
