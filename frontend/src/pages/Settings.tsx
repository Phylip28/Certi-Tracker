import { useEffect, useState } from "react";
import { api, type Domain } from "../api";
import { ErrorBox } from "../components/common";
import { useConfirm } from "../components/ConfirmDialog";
import { daysLabel, fmtDate, plural, todayISO } from "../format";
import { useAction, useLoad, useStore } from "../store";

function GoalCard() {
  const { cert, bump, notify } = useStore();
  const { busy, error, run } = useAction();
  const [examDate, setExamDate] = useState("");
  const [goal, setGoal] = useState(90);
  const [target, setTarget] = useState(80);

  useEffect(() => {
    if (!cert) return;
    setExamDate(cert.exam_date ?? "");
    setGoal(cert.daily_goal_minutes);
    setTarget(cert.target_score);
  }, [cert]);

  if (!cert) return null;
  return (
    <div className="card stack">
      <div className="card-head">
        <h2>Meta: {cert.code}</h2>
      </div>
      <div className="row">
        <label className="field">Fecha del examen<input type="date" value={examDate} onChange={(e) => setExamDate(e.target.value)} /></label>
        <label className="field">Meta diaria (minutos)<input type="number" min={0} value={goal} onChange={(e) => setGoal(Number(e.target.value))} /></label>
        <label className="field">Puntaje objetivo en simulacros (%)<input type="number" min={1} max={100} value={target} onChange={(e) => setTarget(Number(e.target.value))} /></label>
      </div>
      <ErrorBox error={error} />
      <div className="row">
        <button
          className="primary"
          disabled={busy}
          onClick={() =>
            run(async () => {
              await api.updateCertification({ exam_date: examDate || null, daily_goal_minutes: goal, target_score: target });
              bump();
              notify("Meta guardada");
            })
          }
        >
          {busy ? "Guardando…" : "Guardar meta"}
        </button>
      </div>
    </div>
  );
}

function DomainRow({ d }: { d: Domain }) {
  const { bump, notify } = useStore();
  const confirm = useConfirm();
  const [code, setCode] = useState(d.code);
  const [name, setName] = useState(d.name);
  const [weight, setWeight] = useState(String(Math.round(d.weight * 1000) / 10));
  const [error, setError] = useState<string | null>(null);
  const dirty = code !== d.code || name !== d.name || Number(weight) !== Math.round(d.weight * 1000) / 10;

  return (
    <>
      <div className="domain-row">
        <input aria-label="Código" value={code} onChange={(e) => setCode(e.target.value)} />
        <input aria-label="Nombre" value={name} onChange={(e) => setName(e.target.value)} />
        <span className="row" style={{ gap: 4, flexWrap: "nowrap" }}>
          <input aria-label="Peso en %" type="number" min={0} max={100} step="0.1" value={weight} onChange={(e) => setWeight(e.target.value)} />
          <span className="muted small">%</span>
        </span>
        <span className="row" style={{ gap: 2, flexWrap: "nowrap", justifyContent: "flex-end" }}>
          {dirty && (
            <button
              className="primary"
              disabled={!name.trim()}
              onClick={async () => {
                try {
                  await api.updateDomain(d.id, { name, code, weight: Number(weight) / 100 });
                  setError(null);
                  bump();
                } catch (e) {
                  setError((e as Error).message);
                }
              }}
            >
              Guardar
            </button>
          )}
          <button
            className="ghost danger"
            onClick={async () => {
              const ok = await confirm({
                title: `¿Borrar el dominio ${d.code}?`,
                body: (
                  <>
                    <p><strong>{d.name}</strong> se quita de los desgloses de examen.</p>
                    <p>Las sesiones y preguntas que lo usaban se conservan, pero quedan sin dominio.</p>
                  </>
                ),
                confirmLabel: "Borrar dominio",
                danger: true,
              });
              if (!ok) return;
              try {
                await api.deleteDomain(d.id);
                bump();
                notify("Dominio borrado");
              } catch (e) {
                setError((e as Error).message);
              }
            }}
          >
            Borrar
          </button>
        </span>
      </div>
      {error && <div className="error">{error}</div>}
    </>
  );
}

function DomainsCard() {
  const { cert, bump } = useStore();
  const [name, setName] = useState("");
  const [weight, setWeight] = useState("0");
  const [error, setError] = useState<string | null>(null);
  if (!cert) return null;
  const sum = Math.round(cert.domains.reduce((a, d) => a + d.weight, 0) * 1000) / 10;

  return (
    <div className="card stack">
      <div className="card-head">
        <h2>Dominios</h2>
        <span className={`badge ${Math.abs(sum - 100) < 0.05 ? "good" : "warn"}`}>
          {Math.abs(sum - 100) < 0.05 ? "✓" : "▲"} Los pesos suman {sum} %
        </span>
      </div>
      <p className="small muted" style={{ margin: 0 }}>
        Vienen con los dominios oficiales de la {cert.code}. Son los que salen en el desglose de los exámenes y al registrar
        sesiones y preguntas. El peso se usa para la confianza ponderada.
      </p>
      <div className="stack" style={{ gap: 8 }}>
        <div className="domain-row domain-head small muted">
          <span>Código</span>
          <span>Nombre</span>
          <span>Peso</span>
          <span />
        </div>
        {cert.domains.map((d) => (
          <DomainRow key={`${d.id}-${d.code}-${d.name}-${d.weight}`} d={d} />
        ))}
      </div>
      <div className="row" style={{ alignItems: "flex-end" }}>
        <label className="field" style={{ flex: 3 }}>Nuevo dominio<input placeholder="Nombre" value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label className="field" style={{ maxWidth: 120 }}>Peso (%)<input type="number" min={0} max={100} value={weight} onChange={(e) => setWeight(e.target.value)} /></label>
        <button
          disabled={!name.trim()}
          onClick={async () => {
            try {
              await api.createDomain({ name, weight: Number(weight) / 100 });
              setName("");
              setWeight("0");
              setError(null);
              bump();
            } catch (e) {
              setError((e as Error).message);
            }
          }}
        >
          Agregar
        </button>
      </div>
      <ErrorBox error={error} />
    </div>
  );
}

function DeadlinesCard() {
  const { bump, notify } = useStore();
  const { data: deadlines } = useLoad(api.deadlines);
  const [label, setLabel] = useState("");
  const [dueOn, setDueOn] = useState(todayISO());
  const { busy, error, run } = useAction();
  const confirm = useConfirm();
  const today = todayISO();

  return (
    <div className="card stack">
      <h2>Fechas límite</h2>
      <p className="small muted" style={{ margin: 0 }}>
        Las fechas que te cambian el plan: fin del acceso a Udemy, vencimiento del voucher, fin de la práctica…
        Las herramientas con fecha de vencimiento también aparecen en el inicio.
      </p>
      {deadlines?.length ? (
        <table>
          <tbody>
            {deadlines.map((d) => {
              const [y, m, dd] = d.due_on.split("-").map(Number);
              const [ty, tm, td] = today.split("-").map(Number);
              const left = Math.round((Date.UTC(y, m - 1, dd) - Date.UTC(ty, tm - 1, td)) / 86400000);
              return (
                <tr key={d.id}>
                  <td>{d.label}</td>
                  <td className="num">{fmtDate(d.due_on, { day: "numeric", month: "short", year: "numeric" })}</td>
                  <td className="small muted">{left < 0 ? "pasó" : daysLabel(left)}</td>
                  <td className="right">
                    <button
                      className="ghost danger"
                      aria-label={`Borrar ${d.label}`}
                      onClick={async () => {
                        const ok = await confirm({
                          title: "¿Borrar esta fecha?",
                          body: <p><strong>{d.label}</strong>, el {fmtDate(d.due_on, { day: "numeric", month: "long", year: "numeric" })}. Deja de salir en el inicio.</p>,
                          confirmLabel: "Borrar fecha",
                          danger: true,
                        });
                        if (!ok) return;
                        if (await run(() => api.deleteDeadline(d.id))) {
                          bump();
                          notify("Fecha borrada");
                        }
                      }}
                    >
                      Borrar
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : (
        <div className="empty">Sin fechas todavía.</div>
      )}
      <div className="row" style={{ alignItems: "flex-end" }}>
        <label className="field" style={{ flex: 2 }}>Qué pasa<input placeholder="Ej.: Termina el acceso a Udemy" value={label} onChange={(e) => setLabel(e.target.value)} /></label>
        <label className="field">Fecha<input type="date" value={dueOn} onChange={(e) => setDueOn(e.target.value)} /></label>
        <button
          disabled={!label.trim() || !dueOn || busy}
          onClick={() =>
            run(async () => {
              await api.createDeadline({ label, due_on: dueOn, notes: "" });
              setLabel("");
              bump();
              notify("Fecha agregada");
            })
          }
        >
          Agregar
        </button>
      </div>
      <ErrorBox error={error} />
    </div>
  );
}

type Backup = { exported_at?: string; study_sessions?: unknown[]; exams?: unknown[]; mistakes?: unknown[] };

function BackupCard() {
  const { bump } = useStore();
  const confirm = useConfirm();
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="card stack">
      <h2>Respaldo</h2>
      <p className="small muted" style={{ margin: 0 }}>
        Descarga todo en un JSON. Sirve como copia de seguridad y para pasar tus datos a la versión en la nube.
      </p>
      <div className="row">
        <button className="primary" onClick={() => (window.location.href = "/api/data/export")}>
          Descargar respaldo
        </button>
        <label>
          <span className="small muted" style={{ marginRight: 8 }}>Restaurar:</span>
          <input
            type="file"
            accept="application/json"
            style={{ width: "auto" }}
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              try {
                // Primero se lee el archivo: así el modal dice qué trae, y un archivo roto
                // se rechaza sin pedir confirmación.
                let payload: Backup;
                try {
                  payload = JSON.parse(await file.text());
                } catch {
                  throw new Error(`«${file.name}» no es un respaldo válido: no se pudo leer como JSON. No se cambió nada.`);
                }
                const count = (x?: unknown[]) => (Array.isArray(x) ? x.length : 0);
                const ok = await confirm({
                  title: "¿Reemplazar todos tus datos?",
                  body: (
                    <>
                      <p>
                        <strong>{file.name}</strong>
                        {payload.exported_at ? <>, exportado el {fmtDate(payload.exported_at, { day: "numeric", month: "long", year: "numeric" })}</> : null}, trae{" "}
                        {plural(count(payload.study_sessions), "sesión", "sesiones")}, {plural(count(payload.exams), "examen", "exámenes")} y{" "}
                        {plural(count(payload.mistakes), "pregunta", "preguntas")}.
                      </p>
                      <p>Todo lo que tienes ahora se borra y se cambia por eso. Si no tienes un respaldo reciente, descárgalo antes.</p>
                    </>
                  ),
                  confirmLabel: "Reemplazar datos",
                  danger: true,
                });
                if (!ok) return;
                const res = await api.importData(payload);
                setError(null);
                setMsg(
                  `Restaurado: ${plural(res.imported.study_sessions, "sesión", "sesiones")}, ${plural(res.imported.exams, "examen", "exámenes")} y ${plural(res.imported.mistakes, "pregunta", "preguntas")}.`,
                );
                bump();
              } catch (err) {
                setMsg(null);
                setError((err as Error).message);
              }
            }}
          />
        </label>
      </div>
      {msg && <div className="note">{msg}</div>}
      <ErrorBox error={error} />
    </div>
  );
}

export function Settings() {
  return (
    <div className="stack" style={{ gap: 16 }}>
      <div className="page-head">
        <div>
          <h1>Ajustes</h1>
          <p className="muted">Meta, dominios, fechas y respaldo.</p>
        </div>
      </div>
      <GoalCard />
      <DomainsCard />
      <DeadlinesCard />
      <BackupCard />
    </div>
  );
}
