import { useState } from "react";
import { api, type Kind, type StudySession } from "../api";
import { DomainSelect, ErrorBox, KindBadge, KindSelect, ToolSelect, useNames } from "../components/common";
import { TimerPanel } from "../components/TimerPanel";
import { useConfirm, useDirty, useDiscardGuard } from "../components/ConfirmDialog";
import { fmtDate, fmtMinutes, localDateTimeInput } from "../format";
import { useProjectKind } from "../projectKinds";
import { useAction, useLoad, useStore } from "../store";

function ManualForm({ onDone }: { onDone: () => void }) {
  const { group } = useProjectKind();
  const { bump, notify } = useStore();
  const { busy, error, setError, run } = useAction();
  const [startedAt, setStartedAt] = useState(localDateTimeInput(new Date(Date.now() - 60 * 60 * 1000)));
  const [minutes, setMinutes] = useState(60);
  const [topic, setTopic] = useState("");
  const [notes, setNotes] = useState("");
  const [toolId, setToolId] = useState<number | null>(null);
  const [domainId, setDomainId] = useState<number | null>(null);
  const [kind, setKind] = useState<Kind | "">("");
  const discard = useDiscardGuard();
  const dirty = useDirty({ startedAt, minutes, topic, notes, toolId, domainId, kind });

  async function save() {
    const start = new Date(startedAt);
    if (!startedAt || Number.isNaN(start.getTime())) {
      setError("Escribe la fecha y la hora en que empezaste.");
      return;
    }
    if (start.getTime() > Date.now()) {
      setError("El inicio no puede ser una hora que todavía no llega.");
      return;
    }
    await run(async () => {
      await api.createSession({
        started_at: start.toISOString(),
        minutes,
        topic,
        notes,
        tool_id: toolId,
        domain_id: domainId,
        kind: kind || null,
      });
      bump();
      notify("Sesión guardada");
      onDone();
    });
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
          {group.title}
          <DomainSelect value={domainId} onChange={setDomainId} />
        </label>
      </div>
      <label className="field">
        Notas
        <textarea value={notes} onChange={(e) => setNotes(e.target.value)} />
      </label>
      <ErrorBox error={error} />
      <div className="row">
        <button className="primary" onClick={save} disabled={busy || !(minutes > 0)}>{busy ? "Guardando…" : "Guardar sesión"}</button>
        <button onClick={() => discard(dirty, onDone)}>Cancelar</button>
      </div>
    </div>
  );
}

function EditRow({ s, onClose }: { s: StudySession; onClose: () => void }) {
  const { group } = useProjectKind();
  const { bump, notify } = useStore();
  const { busy, error, run } = useAction();
  const [kind, setKind] = useState<Kind | "">(s.kind);
  const [minutes, setMinutes] = useState(Math.round(s.elapsed_seconds / 60));
  const [topic, setTopic] = useState(s.topic);
  const [notes, setNotes] = useState(s.notes);
  const [toolId, setToolId] = useState(s.tool_id);
  const [domainId, setDomainId] = useState(s.domain_id);
  const discard = useDiscardGuard();
  const dirty = useDirty({ kind, minutes, topic, notes, toolId, domainId });

  async function save() {
    await run(async () => {
      await api.updateSession(s.id, {
        kind: (kind || s.kind) as Kind,
        topic,
        notes,
        tool_id: toolId,
        domain_id: domainId,
        ...(s.is_running ? {} : { minutes }),
      });
      bump();
      notify("Cambios guardados");
      onClose();
    });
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
            <label className="field">{group.title}<DomainSelect value={domainId} onChange={setDomainId} /></label>
          </div>
          <div className="row">
            <label className="field">Tema<input value={topic} onChange={(e) => setTopic(e.target.value)} /></label>
            <label className="field" style={{ flex: 2 }}>Notas<input value={notes} onChange={(e) => setNotes(e.target.value)} /></label>
          </div>
          <ErrorBox error={error} />
          <div className="row">
            <button className="primary" onClick={save} disabled={busy}>{busy ? "Guardando…" : "Guardar cambios"}</button>
            <button onClick={() => discard(dirty, onClose)}>Cancelar</button>
          </div>
        </div>
      </td>
    </tr>
  );
}

export function Sessions() {
  const { group } = useProjectKind();
  const { bump, notify } = useStore();
  const del = useAction();
  const confirm = useConfirm();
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
          <span className="small muted">{done.length} {done.length === 1 ? "sesión" : "sesiones"}</span>
        </div>
        <ErrorBox error={error ?? del.error} />
        {sessions == null ? (
          !error && <div className="empty">Cargando…</div>
        ) : done.length === 0 ? (
          <div className="empty">Aún no hay sesiones. Inicia el temporizador arriba o registra una que ya hiciste.</div>
        ) : (
          <div className="table-wrap">
            <table className="rtable">
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th className="right">Duración</th>
                  <th>Tipo</th>
                  <th>Tema</th>
                  <th>Herramienta · {group.title}</th>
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
                      <td className="small" data-label="">
                        {s.tool_id == null && s.domain_id == null ? (
                          <span className="muted">—</span>
                        ) : (
                          <>
                            {s.tool_id != null && names.tool(s.tool_id)}
                            {s.tool_id != null && s.domain_id != null && " · "}
                            {s.domain_id != null && <span className="muted">{names.domainCode(s.domain_id)}</span>}
                          </>
                        )}
                      </td>
                      <td className="small pre" style={{ maxWidth: 280 }} data-label={s.notes ? "Notas" : ""}>{s.notes}</td>
                      <td className="right" style={{ whiteSpace: "nowrap" }}>
                        <button className="ghost" onClick={() => setEditing(s.id)}>Editar</button>
                        <button
                          className="ghost danger"
                          onClick={async () => {
                            const ok = await confirm({
                              title: "¿Borrar esta sesión?",
                              body: (
                                <p>
                                  <strong>{fmtMinutes(s.elapsed_seconds / 60)}</strong>
                                  {s.topic ? <> de «{s.topic}»</> : null}, del {fmtDate(new Date(s.started_at).toLocaleDateString("en-CA"))}.
                                  Se restan de tus horas y de la racha.
                                </p>
                              ),
                              confirmLabel: "Borrar sesión",
                              danger: true,
                            });
                            if (!ok) return;
                            if (await del.run(() => api.deleteSession(s.id))) {
                              bump();
                              notify("Sesión borrada");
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
