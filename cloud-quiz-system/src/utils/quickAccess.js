export function classCode(value) {
  const code = value.trim().replace(/[\s-]/g, "").toUpperCase();
  return /^[A-Z2-9]{8}$/.test(code) ? code : "";
}

export function classActions(role) {
  if (role === "teacher") return [
    ["Create quiz", "teacher?tab=create"],
    ["Reports", "teacher/reports"],
  ];
  if (role === "student") return [
    ["Exams", "student?tab=tests"],
    ["Progress", "student?tab=analytics"],
  ];
  return [];
}

export function quizGroups(quizzes, uid) {
  const ids = [...new Set(quizzes.filter(q => q.createdBy === uid && q.id).map(q => q.id))];
  const groups = [];
  for (let start = 0; start < ids.length; start += 10) groups.push(ids.slice(start, start + 10));
  return groups;
}
