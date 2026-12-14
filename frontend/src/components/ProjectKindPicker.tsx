import type { ProjectKind } from "../api";
import { KIND_ORDER, PROJECT_KINDS } from "../projectKinds";

/** Elige entre certificación y curso, diciendo qué trae cada uno. */
export function ProjectKindPicker({ value, onChange }: { value: ProjectKind; onChange: (k: ProjectKind) => void }) {
  return (
    <fieldset className="kind-picker">
      <legend>Tipo de proyecto</legend>
      {KIND_ORDER.map((k) => (
        <label key={k} className={k === value ? "on" : ""}>
          <input type="radio" name="project-kind" checked={k === value} onChange={() => onChange(k)} />
          <span>
            <strong>{PROJECT_KINDS[k].label}</strong>
            <span className="small muted">{PROJECT_KINDS[k].hint}</span>
          </span>
        </label>
      ))}
    </fieldset>
  );
}
