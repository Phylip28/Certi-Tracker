import { useState } from "react";
import { api, type Kind, type StudySession } from "../api";
import { DomainSelect, ErrorBox, KindBadge, KindSelect, ToolSelect, useNames } from "../components/common";
import { TimerPanel } from "../components/TimerPanel";
import { fmtDate, fmtMinutes, localDateTimeInput } from "../format";
import { useLoad, useStore } from "../store";

function ManualForm({ onDone }: { onDone: () => void }) {
  const { bump } = useStore();
  const [startedAt, setStartedAt] = useState(localDateTimeInput(new Date(Date.now() - 60 * 60 * 1000)));
  const [minutes, setMinutes] = useState(60);
  const [topic, setTopic] = useState("");
  const [notes, setNotes] = useState("");
  const [toolId, setToolId] = useState<number | null>(null);
  const [domainId, setDomainId] = useState<number | null>(null);
  const [kind, setKind] = useState<Kind | "">("");
  const [error, setError] = useState<string | null>(null);

  async function save() {
    try {
      await api.createSession({
        started_at: new Date(startedAt).toISOString(),
        minutes,
        topic,
        notes,
        tool_id: toolId,
        domain_id: domainId,
        kind: kind || null,
      });
      bump();
      onDone();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <div className="card stack">
      <h2>Registrar sesión sin temporizador</h2>
      <div className="row">
        <label className="field">
          Inicio
          <input type="datetime-local" value={startedAt} onChange={(e) => setStartedAt(e.target.value)} />
        </label>
        <label className="field">
          Minutos
          <input type="number" min={1} value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} />
        </label>
        <label className="field">
          Tipo
          <KindSelect value={kind} onChange={setKind} allowAuto />
        </label>
      </div>
      <div className="row">
        <label className="field" style={{ flex: 2 }}>
          Tema
          <input value={topic} onChange={(e) => setTopic(e.target.value)} />
        </label>
        <label className="field">
          Herramienta
          <ToolSelect value={toolId} onChange={setToolId} />
        </label>
        <label className="field">
          Dominio
          <DomainSelect value={domainId} onChange={setDomainId} />
        </label>
      </div>
      <label className="field">
        Notas
        <textarea value={notes} onChange={(e) => setNotes(e.target.value)} />
      </label>
      <ErrorBox error={error} />
      <div className="row">
        <button className="primary" onClick={save} disabled={minutes <= 0}>Guardar</button>
        <button onClick={onDone}>Cancelar</button>
      </div>
    </div>
  );
}

function EditRow({ s, onClose }: { s: StudySession; onClose: () => void }) {
  const { bump } = useStore();
  const [kind, setKind] = useState<Kind | "">(s.kind);
  const [minutes, setMinutes] = useState(Math.round(s.elapsed_seconds / 60));
  const [topic, setTopic] = useState(s.topic);
  const [notes, setNotes] = useState(s.notes);
  const [toolId, setToolId] = useState(s.tool_id);
  const [domainId, setDomainId] = useState(s.domain_id);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    try {
      await api.updateSession(s.id, {
        kind: (kind || s.kind) as Kind,
        topic,
        notes,
        tool_id: toolId,
        domain_id: domainId,
        ...(s.is_running ? {} : { minutes }),
      });
      bump();
      onClose();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <tr>
      <td colSpan={7}>
        <div className="stack" style={{ padding: "6px 0" }}>
          <div className="row">
            <label className="field">Tipo<KindSelect value={kind} onChange={setKind} /></label>
            {!s.is_running && (
              <label className="field">Minutos<input type="number" min={1} value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} /></label>
            )}
            <label className="field">Herramienta<ToolSelect value={toolId} onChange={setToolId} /></label>
            <label className="field">Dominio<DomainSelect value={domainId} onChange={setDomainId} /></label>
          </div>
          <div className="row">
            <label className="field">Tema<input value={topic} onChange={(e) => setTopic(e.target.value)} /></label>
            <label className="field" style={{ flex: 2 }}>Notas<input value={notes} onChange={(e) => setNotes(e.target.value)} /></label>
          </div>
          <ErrorBox error={error} />
          <div className="row">
            <button className="primary" onClick={save}>Guardar cambios</button>
            <button onClick={onClose}>Cancelar</button>
          </div>
        </div>
      </td>
    </tr>
  );
}

export function Sessions() {
  const { bump } = useStore();
  const names = useNames();
  const { data: sessions, error } = useLoad(() => api.sessions({ limit: 300 }));
  const [manual, setManual] = useState(false);
  const [editing, setEditing] = useState<number | null>(null);

  const done = (sessions ?? []).filter((s) => !s.is_running);

  return (
    <div className="stack" style={{ gap: 16 }}>
      <div className="page-head">
        <div>
          <h1>Sesiones</h1>
          <p className="muted">Cronometra lo que estudias. El tipo se toma de la herramienta, pero lo puedes cambiar.</p>
        </div>
        {!manual && <button onClick={() => setManual(true)}>+ Registrar sin temporizador</button>}
      </div>

      <TimerPanel />
      {manual && <ManualForm onDone={() => setManual(false)} />}

      <div className="card">
        <div className="card-head">
          <h2>Historial</h2>
          <span className="small muted">{done.length} sesiones</span>
        </div>
        <ErrorBox error={error} />
        {done.length === 0 ? (
          <div className="empty">Todavía no hay sesiones terminadas.</div>
        ) : (
          <div className="table-wrap">
            <table className="rtable">
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th className="right">Duración</th>
                  <th>Tipo</th>
                  <th>Tema</th>
                  <th>Herramienta · Dominio</th>
                  <th>Notas</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {done.map((s) =>
                  editing === s.id ? (
                    <EditRow key={s.id} s={s} onClose={() => setEditing(null)} />
                  ) : (
                    <tr key={s.id}>
                      <td className="rt-inline" style={{ whiteSpace: "nowrap" }}>
                        {fmtDate(new Date(s.started_at).toLocaleDateString("en-CA"))}
                        <div className="small muted">
                          {new Date(s.started_at).toLocaleTimeString("es-CO", { hour: "numeric", minute: "2-digit" })}
                        </div>
                      </td>
                      <td className="right num rt-inline"><strong>{fmtMinutes(s.elapsed_seconds / 60)}</strong></td>
                      <td className="rt-inline"><KindBadge kind={s.kind} /></td>
                      <td className={s.topic ? "" : "rt-empty"}>{s.topic || <span className="muted">—</span>}</td>
                      <td className="small">
                        {names.tool(s.tool_id)}
                        <span className="muted"> · {names.domainCode(s.domain_id)}</span>
                      </td>
                      <td className="small pre" style={{ maxWidth: 280 }} data-label={s.notes ? "Notas" : ""}>{s.notes}</td>
                      <td className="right" style={{ whiteSpace: "nowrap" }}>
                        <button className="ghost" onClick={() => setEditing(s.id)}>Editar</button>
                        <button
                          className="ghost danger"
                          onClick={async () => {
                            if (confirm("¿Borrar esta sesión?")) {
                              await api.deleteSession(s.id);
                              bump();
                            }
                          }}
                        >
                          Borrar
                        </button>
                      </td>
                    </tr>
                  ),
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
