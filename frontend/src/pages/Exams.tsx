import { useState } from "react";
import { Link } from "react-router-dom";
import { api, type Exam } from "../api";
import { ConfidenceBars, TargetBadge } from "../components/ConfidenceBars";
import { ErrorBox, ToolSelect, useNames } from "../components/common";
import { fmtDate, fmtPct, todayISO } from "../format";
import { useLoad, useStore } from "../store";

type Row = { domain_id: number; correct: string; total: string };

function ExamForm({ initial, onDone }: { initial?: Exam; onDone: () => void }) {
  const { cert, bump } = useStore();
  const domains = cert?.domains ?? [];
  const [takenOn, setTakenOn] = useState(initial?.taken_on ?? todayISO());
  const [name, setName] = useState(initial?.name ?? "");
  const [toolId, setToolId] = useState<number | null>(initial?.tool_id ?? null);
  const [retake, setRetake] = useState(initial?.is_retake ?? false);
  const [duration, setDuration] = useState(initial?.duration_minutes?.toString() ?? "");
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [pctMode, setPctMode] = useState(false);
  const [rows, setRows] = useState<Row[]>(
    domains.map((d) => {
      const r = initial?.results.find((x) => x.domain_id === d.id);
      return { domain_id: d.id, correct: r ? String(r.correct) : "", total: r ? String(r.total) : "" };
    }),
  );
  const [error, setError] = useState<string | null>(null);

  const setRow = (i: number, patch: Partial<Row>) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  async function save() {
    const results = rows
      .filter((r) => r.correct !== "" && (pctMode || r.total !== ""))
      .map((r) => ({
        domain_id: r.domain_id,
        correct: Number(r.correct),
        total: pctMode ? 100 : Number(r.total),
      }));
    if (!results.length) return setError("Llena al menos un dominio.");
    const body = {
      taken_on: takenOn,
      name,
      tool_id: toolId,
      is_retake: retake,
      duration_minutes: duration ? Number(duration) : null,
      notes,
      results,
    };
    try {
      if (initial) await api.updateExam(initial.id, body);
      else await api.createExam(body);
      bump();
      onDone();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <div className="card stack">
      <h2>{initial ? "Editar examen" : "Registrar examen o simulacro"}</h2>
      <div className="row">
        <label className="field">Fecha<input type="date" value={takenOn} onChange={(e) => setTakenOn(e.target.value)} /></label>
        <label className="field" style={{ flex: 2 }}>
          Nombre
          <input placeholder="Ej.: Tutorials Dojo – Set 1 (modo examen)" value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="field">Herramienta<ToolSelect value={toolId} onChange={setToolId} /></label>
        <label className="field" style={{ maxWidth: 140 }}>
          Minutos
          <input type="number" min={0} value={duration} onChange={(e) => setDuration(e.target.value)} />
        </label>
      </div>
      <div className="row spread">
        <label className="check">
          <input type="checkbox" checked={retake} onChange={(e) => setRetake(e.target.checked)} />
          Ya había hecho este simulacro (repetición: se guarda, pero no cuenta para la confianza)
        </label>
        <label className="check">
          <input type="checkbox" checked={pctMode} onChange={(e) => setPctMode(e.target.checked)} />
          El simulacro solo da porcentajes por dominio
        </label>
      </div>
      <table>
        <thead>
          <tr>
            <th>Dominio</th>
            <th className="right">{pctMode ? "%" : "Correctas"}</th>
            {!pctMode && <th className="right">Total</th>}
            <th className="right">Resultado</th>
          </tr>
        </thead>
        <tbody>
          {domains.map((d, i) => {
            const r = rows[i];
            const pct = pctMode
              ? r.correct !== "" ? Number(r.correct) / 100 : null
              : r.correct !== "" && Number(r.total) > 0 ? Number(r.correct) / Number(r.total) : null;
            return (
              <tr key={d.id}>
                <td>{d.code} · {d.name} <span className="muted small">({Math.round(d.weight * 100)} %)</span></td>
                <td className="right" style={{ width: 110 }}>
                  <input type="number" min={0} max={pctMode ? 100 : undefined} value={r.correct} onChange={(e) => setRow(i, { correct: e.target.value })} />
                </td>
                {!pctMode && (
                  <td className="right" style={{ width: 110 }}>
                    <input type="number" min={1} value={r.total} onChange={(e) => setRow(i, { total: e.target.value })} />
                  </td>
                )}
                <td className="right num" style={{ width: 90 }}>{fmtPct(pct)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <label className="field">Notas<textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Qué te costó, si te faltó tiempo, etc." /></label>
      <ErrorBox error={error} />
      <div className="row">
        <button className="primary" onClick={save} disabled={!name}>Guardar</button>
        <button onClick={onDone}>Cancelar</button>
      </div>
    </div>
  );
}

export function Exams() {
  const { cert, bump } = useStore();
  const names = useNames();
  const { data: conf } = useLoad(api.confidence);
  const { data: exams, error } = useLoad(api.exams);
  const [form, setForm] = useState<"new" | Exam | null>(null);

  const domains = cert?.domains ?? [];

  return (
    <div className="stack" style={{ gap: 16 }}>
      <div className="page-head">
        <div>
          <h1>Exámenes y confianza</h1>
          <p className="muted">Cada simulacro alimenta la confianza por dominio. Presenta cuando estés en meta de forma constante.</p>
        </div>
        {!form && <button className="primary" onClick={() => setForm("new")}>+ Registrar examen</button>}
      </div>

      {form && <ExamForm key={form === "new" ? "new" : form.id} initial={form === "new" ? undefined : form} onDone={() => setForm(null)} />}

      {conf && (
        <div className="card">
          <div className="card-head">
            <h2>Confianza por dominio</h2>
            <div className="row">
              <span className="muted small">Preparación ponderada</span>
              <strong className="num">{fmtPct(conf.readiness)}</strong>
              <TargetBadge value={conf.readiness} target={conf.target} />
            </div>
          </div>
          {conf.domains.every((d) => d.attempts === 0) ? (
            <div className="empty">Registra tu primer simulacro para ver la confianza por dominio.</div>
          ) : (
            <ConfidenceBars conf={conf} />
          )}
        </div>
      )}

      <div className="card">
        <div className="card-head"><h2>Historial de exámenes</h2></div>
        <ErrorBox error={error} />
        {!exams?.length ? (
          <div className="empty">Aún no hay exámenes.</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Examen</th>
                  {domains.map((d) => (
                    <th key={d.id} className="right" title={d.name}>{d.code}</th>
                  ))}
                  <th className="right">Total</th>
                  <th className="right" title="Ponderado por el peso oficial de cada dominio">Ponderado</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {exams.map((e) => (
                  <tr key={e.id}>
                    <td style={{ whiteSpace: "nowrap" }}>{fmtDate(e.taken_on)}</td>
                    <td>
                      {e.name} {e.is_retake && <span className="badge">Repetición</span>}
                      <div className="small muted">{names.tool(e.tool_id)}</div>
                    </td>
                    {domains.map((d) => {
                      const r = e.results.find((x) => x.domain_id === d.id);
                      return (
                        <td key={d.id} className="right num">{r ? fmtPct(r.correct / r.total) : "—"}</td>
                      );
                    })}
                    <td className="right num">{fmtPct(e.pct)}</td>
                    <td className="right num"><strong>{fmtPct(e.weighted_pct)}</strong></td>
                    <td className="right" style={{ whiteSpace: "nowrap" }}>
                      <Link className="small" to={`/errores?exam=${e.id}`}>+ Errores</Link>
                      <button className="ghost" onClick={() => setForm(e)}>Editar</button>
                      <button
                        className="ghost danger"
                        onClick={async () => {
                          if (confirm(`¿Borrar «${e.name}»?`)) {
                            await api.deleteExam(e.id);
                            bump();
                          }
                        }}
                      >
                        Borrar
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
