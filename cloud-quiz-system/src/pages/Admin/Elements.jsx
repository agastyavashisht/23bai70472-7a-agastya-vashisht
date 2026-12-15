import { createElement } from "react";
import { Link } from "react-router-dom";
import { FiArrowUpRight } from "react-icons/fi";
export function Field({ label, as: Tag = "input", value, change, ...props }) {
  return (
    <label className="field">
      {label}
      {createElement(Tag, { ...props, value, onChange: (e) => change(e.target.value) })}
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
