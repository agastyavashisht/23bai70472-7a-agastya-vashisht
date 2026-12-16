// Accept a single column of emails or a CSV with an Email header.
export function parseRoster(text) {
  const { emails, invalid, duplicates } = inspectRoster(text);
  return { emails, invalid, duplicates };
}
export function inspectRoster(text) {
  const lines = text
    .replace(/^\uFEFF/, "")
    .split(/\r\n?|\n/)
    .map((line, i) => ({ line, number: i + 1 }))
    .filter(({ line }) => line.trim());
  const fields = (line) =>
    (line.match(/("(?:[^"]|"")*"|[^,\t]*)(?:[,\t]|$)/g) || []).map((v) =>
      v
        .replace(/[,\t]$/, "")
        .trim()
        .replace(/^"|"$/g, "")
        .toLowerCase(),
    );
  const header = fields(lines[0]?.line || "").findIndex((v) =>
    ["email", "email address", "e-mail"].includes(v),
  );
  const unique = new Set(),
    invalidRows = [];
  let duplicates = 0;
  for (const { line, number } of lines.slice(header < 0 ? 0 : 1)) {
    const email = fields(line)[Math.max(header, 0)] || "";
    if (!/^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/.test(email) || email.length > 254)
      invalidRows.push(number);
    else if (unique.has(email)) duplicates++;
    else unique.add(email);
  }
  return {
    emails: [...unique],
    invalid: invalidRows.length,
    invalidRows,
    duplicates,
  };
}
export function rosterView(room, search = "", status = "") {
  const students = room.people.filter((p) => p.role === "student");
  const enrolled = new Set(students.map((p) => p.email));
  const pending = room.roster.filter((email) => !enrolled.has(email));
  const term = search.trim().toLowerCase();
  const visible = students.filter(
    (p) =>
      (!status || status === (p.eligible ? "exam" : "practice")) &&
      (p.name + " " + p.email).toLowerCase().includes(term),
  );
  const waiting =
    !status || status === "pending"
      ? pending.filter((email) => email.toLowerCase().includes(term))
      : [];
  const eligible = students.filter((p) => p.eligible).length;
  return { students, pending, eligible, visible, waiting };
}
export function rosterExport(visible, waiting) {
  return [
    ["Student", "Email", "Access"],
    ...visible.map((p) => [
      p.name,
      p.email,
      p.eligible ? "Exam roster" : "Practice only",
    ]),
    ...waiting.map((email) => ["", email, "Waiting to join"]),
  ];
}
export function exportCSV(name, rows) {
  const csv = rows
    .map((row) =>
      row
        .map((value) => {
          const text = String(value ?? "");
          return (
            '"' +
            (/^[=+@\-\t\r]/.test(text) ? "'" : "") +
            text.replaceAll('"', '""') +
            '"'
          );
        })
        .join(","),
    )
    .join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([csv], { type: "text/csv;charset=utf-8" }),
  );
  a.download = name + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
