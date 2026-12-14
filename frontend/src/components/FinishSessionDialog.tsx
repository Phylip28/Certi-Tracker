import { useRef, useState, type RefObject } from "react";
import { api, type Kind, type StudySession } from "../api";
import { fmtMinutes } from "../format";
import { useProjectKind } from "../projectKinds";
import { useAction, useStore } from "../store";
import { DomainSelect, ErrorBox, KindSelect, ToolSelect } from "./common";
import { useModalDialog } from "./useModalDialog";

export interface SessionDraft {
  topic: string;
  tool_id: number | null;
  domain_id: number | null;
  kind: Kind;
  notes: string;
}

/**
 * Al terminar el temporizador, pide los datos de la sesión antes de guardarla. Llega con lo que
 * ya se sabía, y nada es obligatorio. El reloj está en pausa mientras se llena.
 */
export function FinishSessionDialog({ session, initial, onSaved, onCancel }: {
  session: StudySession;
  initial: SessionDraft;
  onSaved: (s: StudySession) => void;
  /** Volver al temporizador. Recibe lo escrito, para no perderlo. */
  onCancel: (draft: SessionDraft) => void;
}) {
  const { tools } = useStore();
  const { group } = useProjectKind();
  const { busy, error, run } = useAction();
  const [f, setF] = useState(initial);
  const set = (patch: Partial<SessionDraft>) => setF((x) => ({ ...x, ...patch }));
  const topicRef = useRef<HTMLInputElement>(null);
  const notesRef = useRef<HTMLTextAreaElement>(null);
  // El foco empieza en lo primero que falta.
  const first: RefObject<HTMLElement | null> = initial.topic.trim() ? notesRef : topicRef;
  const ref = useModalDialog(first);

  const defaultKind = (id: number | null): Kind => tools.find((t) => t.id === id)?.default_kind ?? "teoria";

  return (
    <dialog
      ref={ref}
      className="modal modal-form"
      aria-labelledby="finish-title"
      aria-describedby="finish-summary"
      onCancel={(e) => {
        // Esc vuelve al temporizador. Un clic fuera no cierra: aquí se está escribiendo.
        e.preventDefault();
        if (!busy) onCancel(f);
      }}
    >
      <form
        className="modal-box stack"
        onSubmit={(e) => {
          e.preventDefault();
          run(async () => onSaved(await api.stopSession(session.id, { ...f, topic: f.topic.trim() })));
        }}
      >
        <div>
          <h2 id="finish-title">¿Qué estudiaste?</h2>
          <p id="finish-summary" className="small muted" style={{ margin: "4px 0 0" }}>
            <strong className="num">{fmtMinutes(session.elapsed_seconds / 60)}</strong> de estudio. El reloj está en pausa mientras completas esto.
          </p>
        </div>
        <label className="field">
          Tema
          <input ref={topicRef} maxLength={200} placeholder="Qué estudiaste" value={f.topic} onChange={(e) => set({ topic: e.target.value })} />
        </label>
        <div className="row">
          <label className="field">
            Herramienta
            <ToolSelect
              value={f.tool_id}
              // El tipo sigue a la herramienta, salvo que se haya elegido uno distinto a propósito.
              onChange={(id) => set({ tool_id: id, kind: f.kind === defaultKind(f.tool_id) ? defaultKind(id) : f.kind })}
            />
          </label>
          <label className="field">
            Tipo
            <KindSelect value={f.kind} onChange={(k) => k && set({ kind: k })} />
          </label>
        </div>
        <label className="field">
          {group.title}
          <DomainSelect value={f.domain_id} onChange={(domain_id) => set({ domain_id })} />
        </label>
        <label className="field">
          ¿Qué aprendiste?
          <textarea ref={notesRef} value={f.notes} onChange={(e) => set({ notes: e.target.value })} placeholder="Una o dos líneas con tus palabras." />
        </label>
        <ErrorBox error={error} />
        <div className="modal-actions" style={{ marginTop: 4 }}>
          <button type="button" disabled={busy} onClick={() => onCancel(f)}>Seguir estudiando</button>
          <button type="submit" className="primary" disabled={busy}>{busy ? "Guardando…" : "Guardar sesión"}</button>
        </div>
      </form>
    </dialog>
  );
}
