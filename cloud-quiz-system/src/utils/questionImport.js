import { readWorkbook } from "./workbook.js";

export const template = [
  ["Question","A","B","C","D","Answer","Explanation"],
  ["What is 8 × 7?", "48", "54", "56", "64", "C", "Seven groups of eight make 56."],
];

export function csv(text) {
  const rows = [];
  let field = "", row = [], quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      if (quoted && text[i+1] === '"') { field += '"'; i++; }
      else if (quoted || !field) quoted = !quoted;
      else throw Error("Check the quotation marks in your CSV.");
    } else if (!quoted && [",","\n","\r"].includes(c)) {
      row.push(field);
      field = "";
      if (c !== ",") {
        if (row.some(Boolean)) rows.push(row);
        row = [];
        if (c === "\r" && text[i+1] === "\n") i++;
      }
    } else field += c;
    if (row.length > 7 || rows.length > 101) throw Error("Use the template with up to 100 questions.");
  }
  if (quoted) throw Error("An opening quote is missing its closing quote.");
  row.push(field);
  if (row.some(Boolean)) rows.push(row);
  return rows;
}

export function questionsFromRows(rows) {
  const clean = value => String(value ?? "").trim();
  if (rows.length < 2 || rows.length > 101) throw Error("Provide a header and 1–100 questions.");
  if (template[0].slice(0,6).some((name,i) => clean(rows[0][i]).toLowerCase() !== name.toLowerCase()) ||
      (clean(rows[0][6]) && clean(rows[0][6]).toLowerCase() !== "explanation"))
    throw Error("Use the template headers: Question, A, B, C, D, Answer, Explanation.");
  return rows.slice(1).map((row,i) => {
    const [questionText,a,b,c,d,key,explanation] = Array.from({length:7},(_,j)=>clean(row[j]));
    const options = [a,b,c,d];
    while (options.length && !options.at(-1)) options.pop();
    const correctIndex = /^[1-4]$/.test(key) ? Number(key)-1 : ["A","B","C","D"].indexOf(key.toUpperCase());
    if (!questionText || options.length < 2 || options.includes("") ||
        new Set(options).size !== options.length || correctIndex < 0 || correctIndex >= options.length ||
        row.slice(7).some(clean) || [questionText,...options,explanation].some(s => s.length > 2000))
      throw Error("Check row " + (i+2) + ". Use 2–4 distinct choices, an answer letter or number, and up to 2,000 characters per field.");
    return {questionText,options,correctIndex,explanation};
  });
}

export async function readQuestions(file) {
  if (file.size > 2000000) throw Error("Choose a file smaller than 2 MB.");
  if (/\.csv$/i.test(file.name)) return questionsFromRows(csv(await file.text()));
  if (/\.xlsx$/i.test(file.name)) return questionsFromRows(await readWorkbook(await file.arrayBuffer()));
  throw Error("Choose a .csv or .xlsx file.");
}
