import { useState } from "react";
import { api, KIND_LABEL, type Kind } from "../api";
import { fmtClock, fmtDateTime } from "../format";
import { useElapsed, useStore } from "../store";
import { DomainSelect, ErrorBox, KindBadge, KindSelect, ToolSelect, useNames } from "./common";

export function TimerPanel() {
  const { active, setActive, bump, tools } = useStore();
  const elapsed = useElapsed();
  const names = useNames();
  const [topic, setTopic] = useState("");
  const [toolId, setToolId] = useState<number | null>(null);
  const [domainId, setDomainId] = useState<number | null>(null);
  const [kind, setKind] = useState<Kind | "">("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const autoKind = toolId != null ? tools.find((t) => t.id === toolId)?.default_kind : undefined;

  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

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
            <input placeholder="Ej.: VPC, subredes y NAT Gateway" value={topic} onChange={(e) => setTopic(e.target.value)} />
          </label>
          <label className="field">
            Herramienta
            <ToolSelect value={toolId} onChange={setToolId} />
          </label>
        </div>
        <div className="row">
          <label className="field" style={{ flex: 2 }}>
            Dominio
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
        {active.topic || "Sin tema"} · {names.tool(active.tool_id)} · {names.domain(active.domain_id)}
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
          className="primary"
          disabled={busy}
          onClick={() =>
            run(async () => {
              await api.stopSession(active.id, { notes });
              setActive(null);
              setNotes("");
              setTopic("");
              bump();
            })
          }
        >
          ■ Terminar y guardar
        </button>
      </div>
    </div>
  );
}
