import { useRef, useState, useEffect } from "react";
import { FiUploadCloud } from "react-icons/fi";
import {
  parseTextSyllabus,
  parseImageSyllabus,
  parseDocumentSyllabus,
  fileToBase64,
} from "../services/syllabusService";

export default function SyllabusUploader({
  subjectName,
  value,
  onChange,
  onParsed,
  onBusyChange,
  label = "Syllabus",
  required = false,
}) {
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      onBusyChange(false);
    };
  }, [onBusyChange]);
  const file = useRef(null);
  const [busy, set] = useState(false);
  const [error, warn] = useState("");
  const [drag, highlight] = useState(false);
  async function parse(f) {
    if (busy) return;
    set(true);
    onBusyChange(true);
    warn("");
    try {
      const name = subjectName || "Subject";
      const result = !f
        ? await parseTextSyllabus(value, name)
        : f.type.startsWith("image/")
          ? await parseImageSyllabus(await fileToBase64(f), f.type, name)
          : await parseDocumentSyllabus(f, name);
      const content =
        result.fullSyllabus ||
        result.extractedText ||
        result.rawText ||
        result.units?.map((u) => u.name + "\n" + u.content).join("\n");
      if (!content) throw Error("No text found. Try another file or paste the text.");
      if (!mounted.current) return;
      onChange(content);
      onParsed?.(result);
    } catch (e) {
      warn(e.message);
    } finally {
      if (mounted.current) {
        set(false);
        onBusyChange(false);
      }
    }
  }
  return (
    <div className="stack">
      <label className="field">
        {label}
        <textarea
          rows={6}
          placeholder="Paste notes or type the material you want to cover…"
          value={value || ""}
          disabled={busy}
          required={required}
          onChange={(e) => onChange(e.target.value)}
        />
      </label>
      <input
        ref={file}
        type="file"
        hidden
        accept="image/jpeg,image/png,image/webp,image/gif,.pdf,.doc,.docx,.txt"
        onChange={(e) => {
          if (e.target.files[0]) parse(e.target.files[0]);
          e.target.value = "";
        }}
      />
      <button
        className={"drop" + (drag ? " over" : "")}
        type="button"
        onDragOver={(e) => {
          e.preventDefault();
          highlight(true);
        }}
        onDragLeave={() => highlight(false)}
        onDrop={(e) => {
          e.preventDefault();
          highlight(false);
          if (e.dataTransfer.files[0]) parse(e.dataTransfer.files[0]);
        }}
        onClick={() => file.current.click()}
        disabled={busy}
      >
        <FiUploadCloud />
        Import PDF, Word, text or image
      </button>
      <div className="spread">
        <p role="status">
          {busy ? "Reading material…" : "AI processes imported files. Check the text before saving."}
        </p>
        <button type="button" disabled={busy || !value?.trim()} onClick={() => parse()}>
          Organize text with AI
        </button>
      </div>
      {error && (
        <p className="low" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
