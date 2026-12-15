import { date, at } from "../Student/workspaceTools";
import { percent, summarizeScores } from "../../utils/assessment";
export { percent };
export const stamp = (v) =>
  at(v) ? date(v, { day: "numeric", month: "short", year: "numeric" }) : "Date unavailable";
export const when = (v) =>
  at(v) ? date(v, { dateStyle: "medium", timeStyle: "short" }) : "Date unavailable";
export const plural = (n, word, many = word + "s") => n + " " + (n === 1 ? word : many);
export function stats(items) {
  const { scores, average, passRate } = summarizeScores(items);
  return { scores, average: percent(average), pass: percent(passRate) };
}
export const matches = (term, ...values) =>
  values.join(" ").toLowerCase().includes(term.trim().toLowerCase());
