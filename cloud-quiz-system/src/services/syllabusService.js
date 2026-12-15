import { apiFetch } from "./api";
export async function parseTextSyllabus(text, subjectName) {
  return apiFetch("/api/syllabus/parse-text", {
    method: "POST",
    body: JSON.stringify({ text, subjectName }),
  });
}

/* ─────────────────────────────────────────────
   Parse image syllabus (base64)
───────────────────────────────────────────── */
export async function parseImageSyllabus(imageBase64, mimeType, subjectName) {
  return apiFetch("/api/syllabus/parse-image", {
    method: "POST",
    body: JSON.stringify({ imageBase64, mimeType, subjectName }),
  });
}

/* ─────────────────────────────────────────────
   Parse document (PDF/DOCX/TXT)
───────────────────────────────────────────── */
export async function parseDocumentSyllabus(file, subjectName) {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("subjectName", subjectName);

  return apiFetch("/api/syllabus/parse-document", { method: "POST", body: formData });
}

/* ─────────────────────────────────────────────
   Convert file to base64 (for images)
───────────────────────────────────────────── */
export function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const base64 = reader.result.split(",")[1]; // Remove data:image/...;base64, prefix
      resolve(base64);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}
