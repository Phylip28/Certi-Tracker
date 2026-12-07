import { useEffect, useState } from "react";
import { api } from "../api";
import { ErrorBox } from "../components/common";
import { daysLabel, fmtDate, todayISO } from "../format";
import { useLoad, useStore } from "../store";

function GoalCard() {
  const { cert, bump } = useStore();
  const [examDate, setExamDate] = useState("");
  const [goal, setGoal] = useState(90);
  const [target, setTarget] = useState(80);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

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
        {msg && <span className="badge good">✓ {msg}</span>}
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
          onClick={async () => {
            try {
              await api.updateCertification({ exam_date: examDate || null, daily_goal_minutes: goal, target_score: target });
              bump();
              setError(null);
              setMsg("Guardado");
              setTimeout(() => setMsg(null), 2000);
            } catch (e) {
              setError((e as Error).message);
            }
          }}
        >
          Guardar
        </button>
      </div>
    </div>
  );
}

function DeadlinesCard() {
  const { bump } = useStore();
  const { data: deadlines } = useLoad(api.deadlines);
  const [label, setLabel] = useState("");
  const [dueOn, setDueOn] = useState(todayISO());
  const [error, setError] = useState<string | null>(null);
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
                    <button className="ghost danger" onClick={async () => { await api.deleteDeadline(d.id); bump(); }}>Borrar</button>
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
          disabled={!label}
          onClick={async () => {
            try {
              await api.createDeadline({ label, due_on: dueOn, notes: "" });
              setLabel("");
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

function BackupCard() {
  const { bump } = useStore();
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
              if (!confirm("Esto REEMPLAZA todos los datos actuales por los del archivo. ¿Continuar?")) return;
              try {
                const res = await api.importData(JSON.parse(await file.text()));
                setError(null);
                setMsg(`Restaurado: ${res.imported.study_sessions} sesiones, ${res.imported.exams} exámenes, ${res.imported.mistakes} errores.`);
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
          <p className="muted">Meta, fechas y respaldo.</p>
        </div>
      </div>
      <GoalCard />
      <DeadlinesCard />
      <BackupCard />
    </div>
  );
}
