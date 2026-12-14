import { useRef, useState } from "react";
import { api, KIND_LABEL, type Kind } from "../api";
import { fmtClock, fmtDateTime, fmtMinutes } from "../format";
import { useAction, useElapsed, useStore } from "../store";
import { useProjectKind } from "../projectKinds";
import { DomainSelect, ErrorBox, KindBadge, KindSelect, ToolSelect, useNames } from "./common";
import { FinishSessionDialog, type SessionDraft } from "./FinishSessionDialog";

export function TimerPanel() {
  const { active, setActive, bump, tools, notify, cert, projects, switchProject } = useStore();
  const elapsed = useElapsed();
  const names = useNames();
  const { group } = useProjectKind();
  const [topic, setTopic] = useState("");
  const [toolId, setToolId] = useState<number | null>(null);
  const [domainId, setDomainId] = useState<number | null>(null);
  const [kind, setKind] = useState<Kind | "">("");
  const [notes, setNotes] = useState("");
  const { busy, error, run } = useAction();
  // Modal para completar los datos al terminar. `resume`: si al volver hay que reanudar el reloj.
  const [finishing, setFinishing] = useState<{ resume: boolean } | null>(null);
  // Lo escrito en el modal, si se volvió al temporizador sin guardar.
  const [draft, setDraft] = useState<(SessionDraft & { session: number }) | null>(null);
  const stopRef = useRef<HTMLButtonElement>(null);

  const autoKind = toolId != null ? tools.find((t) => t.id === toolId)?.default_kind : undefined;

  if (!active) {
    return (
      <div className="card stack">
        <div className="card-head">
          <h2>Iniciar sesión de estudio</h2>
          {autoKind && !kind && <span className="small muted">Se registrará como {KIND_LABEL[autoKind]}</span>}
        </div>
        <div className="row">
          <label className="field" style={{ flex: 2 }}>
            Tema
            <input placeholder="Qué vas a estudiar" value={topic} onChange={(e) => setTopic(e.target.value)} />
          </label>
          <label className="field">
            Herramienta
            <ToolSelect value={toolId} onChange={setToolId} />
          </label>
        </div>
        <div className="row">
          <label className="field" style={{ flex: 2 }}>
            {group.title}
            <DomainSelect value={domainId} onChange={setDomainId} />
          </label>
          <label className="field">
            Tipo
            <KindSelect value={kind} onChange={setKind} allowAuto />
          </label>
        </div>
        <ErrorBox error={error} />
        <div className="row">
          <button
            className="primary big"
            disabled={busy}
            onClick={() =>
              run(async () => {
                const s = await api.startSession({ topic, tool_id: toolId, domain_id: domainId, kind: kind || null });
                setActive(s);
                setNotes("");
              })
            }
          >
            ▶ Iniciar temporizador
          </button>
        </div>
      </div>
    );
  }

  // Hay un solo temporizador. Si es de otro proyecto, se maneja desde allá.
  if (active.certification_id !== cert?.id) {
    const code = projects.find((p) => p.id === active.certification_id)?.code ?? "otro proyecto";
    return (
      <div className="card row spread">
        <div>
          <div className="row">
            <span className={`dot ${active.is_paused ? "paused" : ""}`} />
            <strong>{active.is_paused ? "Sesión en pausa" : "Estudiando"} en {code}</strong>
            <span className="num">{fmtClock(elapsed)}</span>
          </div>
          <div className="small muted" style={{ marginTop: 4 }}>
            Termina esa sesión antes de iniciar una en {cert?.code}. También puedes registrar una sin temporizador.
          </div>
        </div>
        <button className="soft" onClick={() => switchProject(active.certification_id)}>Ir a {code}</button>
      </div>
    );
  }

  return (
    <div className="card stack">
      <div className="row spread">
        <div className="row">
          <span className={`dot ${active.is_paused ? "paused" : ""}`} />
          <strong>{active.is_paused ? "En pausa" : "Estudiando"}</strong>
          <KindBadge kind={active.kind} />
        </div>
        <span className="small muted">Desde {fmtDateTime(active.started_at)}</span>
      </div>
      <div className="timer">{fmtClock(elapsed)}</div>
      <div className="muted">
        {[active.topic || "Sin tema", names.tool(active.tool_id), names.domain(active.domain_id)].filter((x) => x !== "—").join(" · ")}
      </div>
      <label className="field">
        ¿Qué aprendiste? (se guarda al terminar)
        <textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Una o dos líneas con tus palabras." />
      </label>
      <ErrorBox error={error} />
      <div className="row">
        {active.is_paused ? (
          <button disabled={busy} onClick={() => run(async () => setActive(await api.resumeSession(active.id)))}>
            ▶ Reanudar
          </button>
        ) : (
          <button disabled={busy} onClick={() => run(async () => setActive(await api.pauseSession(active.id)))}>
            ❚❚ Pausar
          </button>
        )}
        <button
          ref={stopRef}
          className="primary"
          disabled={busy}
          onClick={() =>
            run(async () => {
              // En pausa: el rato de llenar los datos no cuenta, y si se cierra la pestaña no se pierde nada.
              if (!active.is_paused) setActive(await api.pauseSession(active.id));
              setFinishing({ resume: !active.is_paused });
            })
          }
        >
          ■ Terminar y guardar
        </button>
      </div>
      {finishing && (
        <FinishSessionDialog
          session={active}
          initial={{ ...(draft?.session === active.id ? draft : active), notes }}
          onSaved={(saved) => {
            setFinishing(null);
            setDraft(null);
            setActive(null);
            setNotes("");
            setTopic("");
            bump();
            notify(`Sesión guardada: ${fmtMinutes(saved.elapsed_seconds / 60)}`);
          }}
          onCancel={async (d) => {
            setFinishing(null);
            setDraft({ ...d, session: active.id });
            setNotes(d.notes);
            if (finishing.resume) await run(async () => setActive(await api.resumeSession(active.id)));
            requestAnimationFrame(() => stopRef.current?.focus());
          }}
        />
      )}
    </div>
  );
}
