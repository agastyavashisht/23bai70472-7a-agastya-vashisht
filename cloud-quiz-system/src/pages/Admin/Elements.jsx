import { Link } from "react-router-dom";
import { FiArrowUpRight } from "react-icons/fi";
import { date, at } from "../Student/Workspace";
export const stamp = (v) =>
  at(v) ? date(v, { day: "numeric", month: "short", year: "numeric" }) : "Date unavailable";
export const when = (v) =>
  at(v) ? date(v, { dateStyle: "medium", timeStyle: "short" }) : "Date unavailable";
export const plural = (n, word, many = word + "s") => n + " " + (n === 1 ? word : many);
export const percent = (v) => (Number.isFinite(v) ? Number(v.toFixed(1)) + "%" : "—");
export function stats(items) {
  const scores = items
    .filter((a) => a.total > 0 && a.score != null && Number.isFinite(Number(a.score)))
    .map((a) => (100 * a.score) / a.total);
  return {
    scores,
    average: percent(scores.reduce((sum, v) => sum + v, 0) / scores.length),
    pass: percent((100 * scores.filter((s) => s >= 50).length) / scores.length),
  };
}
export const matches = (term, ...values) =>
  values.join(" ").toLowerCase().includes(term.trim().toLowerCase());
export function Field({ label, as: Tag = "input", value, change, ...props }) {
  return (
    <label className="field">
      {label}
      <Tag {...props} value={value} onChange={(e) => change(e.target.value)} />
    </label>
  );
}
export function Identity({ user, detail }) {
  const name = user?.name || user?.displayName || user?.email || "Unknown user";
  return (
    <div className="identity grow">
      <span className="initial">{name[0]}</span>
      <div className="grow">
        <h3>{name}</h3>
        <p>{detail ?? user?.email}</p>
      </div>
    </div>
  );
}
export function Metrics({ items }) {
  return (
    <div className="paper totals">
      {items.map(([title, value, tab]) => {
        const body = (
          <>
            <p>
              {title} {tab && <FiArrowUpRight />}
            </p>
            <div className="score">{value}</div>
          </>
        );
        return tab ? (
          <Link key={title} to={"/admin?tab=" + tab}>
            {body}
          </Link>
        ) : (
          <div key={title}>{body}</div>
        );
      })}
    </div>
  );
}
export function Search({ label, value, change }) {
  return (
    <input
      aria-label={label}
      type="search"
      placeholder={label}
      value={value}
      onChange={(e) => change(e.target.value)}
    />
  );
}
export function Filter({ label, value, change, items }) {
  return (
    <select aria-label={label} value={value} onChange={(e) => change(e.target.value)}>
      {Object.entries(items).map(([k, v]) => (
        <option key={k} value={k}>
          {v}
        </option>
      ))}
    </select>
  );
}
