import { date, at } from "../Student/workspaceTools";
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
