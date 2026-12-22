// Accept pasted addresses or read only the Email column of a CSV.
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
  const needsHeader = header < 0 && lines.some(({ line }) => fields(line).filter(Boolean).length > 1);
  const unique = new Set(),
    invalidRows = [];
  let duplicates = 0;
  for (const { line, number } of lines.slice(header < 0 ? 0 : 1)) {
    const cells = fields(line);
    const addresses = header < 0 ? cells.filter(Boolean) : [cells[header] || ""];
    let invalid = !addresses.length;
    for (const email of addresses) {
      if (!/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(email) || email.length > 254)
        invalid = true;
      else if (unique.has(email)) duplicates++;
      else unique.add(email);
    }
    if (invalid) invalidRows.push(number);
  }
  return {
    needsHeader,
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
      p.eligible ? "Approved for exams" : "Practice only",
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
