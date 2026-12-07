import { useState } from "react";
import { api, STATUS_LABEL, type Mistake, type MistakeInput, type QuestionStatus } from "../api";
import { useAction, useStore } from "../store";
import { DomainSelect, ErrorBox, ToolSelect } from "./common";
import { useDirty, useDiscardGuard } from "./ConfirmDialog";

const EMPTY: MistakeInput = {
  status: "fallada",
  source: "",
  exam_id: null,
  question_number: null,
  tool_id: null,
  domain_id: null,
  service: "",
  question: "",
  my_answer: "",
  correct_answer: "",
  pattern: "",
};

export function StatusToggle({ value, onChange }: { value: QuestionStatus; onChange: (v: QuestionStatus) => void }) {
  return (
    <div className="segmented" role="radiogroup" aria-label="Estado">
      {(["fallada", "dudosa"] as QuestionStatus[]).map((s) => (
        <button key={s} type="button" className={value === s ? "on" : ""} onClick={() => onChange(s)} aria-checked={value === s} role="radio">
          {s === "fallada" ? "✗ " : "? "}
          {STATUS_LABEL[s]}
        </button>
      ))}
    </div>
  );
}

/**
 * Formulario para anotar una pregunta fallada o dudosa.
 * Con `examId`, la pregunta queda ligada a ese examen (y hereda su fuente).
 */
export function QuestionForm({
  initial,
  examId,
  onDone,
  compact = false,
}: {
  initial?: Mistake;
  examId?: number;
  onDone: () => void;
  compact?: boolean;
}) {
  const { bump, notify } = useStore();
  const { busy, error, setError, run } = useAction();
  const [m, setM] = useState<MistakeInput>(initial ? { ...initial } : { ...EMPTY, exam_id: examId ?? null });
  const [saved, setSaved] = useState(0);
  const set = (patch: Partial<MistakeInput>) => setM((x) => ({ ...x, ...patch }));
  const discard = useDiscardGuard();
  // Al editar: cualquier cambio. Al anotar: si hay algo escrito (tras «Guardar y anotar otra»
  // el formulario queda vacío otra vez y se puede cerrar sin preguntar).
  const editedDirty = useDirty(m);
  const dirty = initial ? editedDirty : [m.question, m.my_answer, m.correct_answer, m.pattern, m.service].some((x) => x.trim());
  const linked = m.exam_id != null;

  async function save(another: boolean) {
    if (!m.question.trim()) {
      setError("Escribe la pregunta, aunque sea en una línea.");
      return;
    }
    await run(async () => {
      if (initial) await api.updateMistake(initial.id, m);
      else await api.createMistake(m);
      bump();
      if (another) {
        setM((x) => ({
          ...EMPTY,
          exam_id: x.exam_id,
          source: x.source,
          tool_id: x.tool_id,
          question_number: x.question_number != null ? x.question_number + 1 : null,
        }));
        setSaved((n) => n + 1);
      } else {
        notify(initial ? "Pregunta actualizada" : "Pregunta guardada");
        onDone();
      }
    });
  }

  return (
    <div className="stack" style={{ gap: 10 }}>
      <div className="row spread">
        <div className="row">
          <StatusToggle value={m.status} onChange={(status) => set({ status })} />
          {saved > 0 && <span className="badge good">✓ {saved} guardada{saved === 1 ? "" : "s"}</span>}
        </div>
        {!compact && <span className="small muted">Escríbelo con tus palabras.</span>}
      </div>
      <div className="row">
        <label className="field pair" style={{ maxWidth: 90, minWidth: 70 }}>
          Nº
          <input
            type="number"
            min={1}
            value={m.question_number ?? ""}
            onChange={(e) => set({ question_number: e.target.value ? Number(e.target.value) : null })}
          />
        </label>
        <label className="field pair">Dominio<DomainSelect value={m.domain_id} onChange={(v) => set({ domain_id: v })} /></label>
        <label className="field" style={{ maxWidth: 200 }}>
          Servicio
          <input placeholder="RDS, SQS, VPC…" value={m.service} onChange={(e) => set({ service: e.target.value })} />
        </label>
        {!linked && (
          <>
            <label className="field">Fuente<ToolSelect value={m.tool_id} onChange={(v) => set({ tool_id: v })} /></label>
            <label className="field">
              Detalle
              <input placeholder="Udemy sección 7, quiz…" value={m.source} onChange={(e) => set({ source: e.target.value })} />
            </label>
          </>
        )}
      </div>
      <label className="field">
        Pregunta
        <textarea
          style={{ minHeight: 56 }}
          value={m.question}
          onChange={(e) => set({ question: e.target.value })}
          placeholder="Qué preguntaban, en una o dos líneas."
        />
      </label>
      <div className="row" style={{ alignItems: "stretch" }}>
        <label className="field">
          Mi respuesta
          <input value={m.my_answer} onChange={(e) => set({ my_answer: e.target.value })} placeholder="Lo que marcaste" />
        </label>
        <label className="field">
          Respuesta correcta
          <input value={m.correct_answer} onChange={(e) => set({ correct_answer: e.target.value })} placeholder="La que era" />
        </label>
      </div>
      <label className="field">
        Por qué / patrón (opcional)
        <input
          value={m.pattern}
          onChange={(e) => set({ pattern: e.target.value })}
          placeholder="Ej.: «cifrar RDS existente» = snapshot → copia cifrada → restaurar"
        />
      </label>
      <ErrorBox error={error} />
      <div className="row">
        <button className="primary" disabled={!m.question.trim() || busy} onClick={() => save(false)}>
          {busy ? "Guardando…" : "Guardar"}
        </button>
        {!initial && (
          <button className="soft" disabled={!m.question.trim() || busy} onClick={() => save(true)}>
            Guardar y anotar otra
          </button>
        )}
        <button className="ghost" onClick={() => discard(dirty, onDone)}>Cerrar</button>
      </div>
    </div>
  );
}
