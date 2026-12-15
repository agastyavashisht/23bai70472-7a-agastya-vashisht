import {
  FiGrid,
  FiFolder,
  FiFileText,
  FiPlusCircle,
  FiBarChart2,
  FiMessageSquare,
  FiCpu,
  FiPlus,
  FiArrowUpRight,
} from "react-icons/fi";
import { Link } from "react-router-dom";
import Workspace from "../Student/Workspace";
import "../../styles/teacher.css";

const menu = {
  home: ["Overview", FiGrid],
  quizzes: ["My quizzes", FiFileText],
  subjects: ["Subjects", FiFolder],
  reports: ["Reports", FiBarChart2, "/teacher/reports"],
  messages: ["Messages", FiMessageSquare],
  create: ["Create quiz", FiPlusCircle],
  ai: ["AI generator", FiCpu, "/teacher/ai-generator"],
};
export default function Desk(props) {
  return (
    <Workspace
      {...props}
      menu={menu}
      role="Teacher"
      home="/teacher"
      groupLabels={{ create: "Authoring" }}
    />
  );
}
export function Actions() {
  return (
    <div className="row">
      <Link className="solid" to="/teacher?tab=create">
        <FiPlus />
        Create quiz
      </Link>
      <Link className="outline" to="/teacher/ai-generator">
        <FiCpu />
        Generate with AI
      </Link>
    </div>
  );
}
export function Metrics({ items }) {
  return (
    <div className="paper metrics">
      {items.map(([label, value, to]) => {
        const Tag = to ? Link : "div";
        return (
          <Tag key={label} to={to}>
            <p>
              {label} {to && <FiArrowUpRight />}
            </p>
            <div className="score">{value}</div>
          </Tag>
        );
      })}
    </div>
  );
}
export function Switches({ items, value, onChange }) {
  return (
    <div className="switches">
      {items.map(([key, label]) => (
        <button type="button" key={key} aria-pressed={key === value} onClick={() => onChange(key)}>
          {label}
        </button>
      ))}
    </div>
  );
}
export function Field({ label, value, change, as = "input", ...props }) {
  const Tag = as;
  return (
    <label className="field">
      {label}
      <Tag {...props} value={value ?? ""} onChange={(e) => change(e.target.value)} />
    </label>
  );
}
