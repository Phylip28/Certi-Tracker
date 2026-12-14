import { SYLLABUS_EXAMPLE, syllabusHint } from "../syllabus";

/** Cuadro para pegar el temario; dice qué entendió mientras se escribe. */
export function SyllabusField({ label, value, onChange, autoFocus }: { label: string; value: string; onChange: (v: string) => void; autoFocus?: boolean }) {
  return (
    <>
      <label className="field">
        {label}
        <textarea
          autoFocus={autoFocus}
          rows={Math.min(16, Math.max(6, value.split("\n").length + 1))}
          placeholder={SYLLABUS_EXAMPLE}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      </label>
      <p className="small muted" style={{ margin: 0 }} role="status">{syllabusHint(value)}</p>
    </>
  );
}
