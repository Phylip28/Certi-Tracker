import { useState } from "react";
import { api, type Exam, type ExamInput } from "../api";
import { ConfidenceBars, TargetBadge } from "../components/ConfidenceBars";
import { ErrorBox, ToolSelect, useNames } from "../components/common";
import { QuestionForm } from "../components/QuestionForm";
import { QuestionList } from "../components/QuestionList";
import { ScoreTrend } from "../components/ScoreTrend";
import { fmtDate, fmtMinutes, fmtPct, todayISO } from "../format";
import { useLoad, useStore } from "../store";

// Ritmo del examen real SAA-C03: 130 minutos para 65 preguntas.
const REAL_PACE = 130 / 65;

function ExamForm({ initial, onDone }: { initial?: Exam; onDone: (saved?: Exam) => void }) {
  const { cert, tools, bump } = useStore();
  const domains = cert?.domains ?? [];
  const [f, setF] = useState({
    taken_on: initial?.taken_on ?? todayISO(),
    tool_id: initial?.tool_id ?? tools.find((t) => t.default_kind === "evaluacion" && t.is_active)?.id ?? null,
    name: initial?.name ?? "",
    questions_total: initial?.questions_total?.toString() ?? "65",
    duration_minutes: initial?.duration_minutes?.toString() ?? "",
    score_pct: initial?.score_pct != null ? String(Math.round(initial.score_pct * 10) / 10) : "",
    is_retake: initial?.is_retake ?? false,
    notes: initial?.notes ?? "",
  });
  // Por id de dominio, para no depender de que la certificación ya haya cargado.
  const [rows, setRows] = useState<Record<number, { correct: string; total: string }>>(() =>
    Object.fromEntries((initial?.results ?? []).map((r) => [r.domain_id, { correct: String(r.correct), total: String(r.total) }])),
  );
  const rowOf = (id: number) => rows[id] ?? { correct: "", total: "" };
  const [error, setError] = useState<string | null>(null);
  const set = (patch: Partial<typeof f>) => setF((x) => ({ ...x, ...patch }));

  async function save() {
    const body: ExamInput = {
      taken_on: f.taken_on,
      tool_id: f.tool_id,
      name: f.name,
      questions_total: Number(f.questions_total),
      duration_minutes: f.duration_minutes ? Number(f.duration_minutes) : null,
      score_pct: Number(f.score_pct),
      is_retake: f.is_retake,
      notes: f.notes,
      results: domains
        .map((d) => ({ domain_id: d.id, ...rowOf(d.id) }))
        .filter((r) => r.correct !== "" && r.total !== "")
        .map((r) => ({ domain_id: r.domain_id, correct: Number(r.correct), total: Number(r.total) })),
    };
    try {
      const saved = initial ? await api.updateExam(initial.id, body) : await api.createExam(body);
      bump();
      onDone(saved);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const valid = f.score_pct !== "" && Number(f.questions_total) > 0;

  return (
    <div className="card stack">
      <h2>{initial ? "Editar registro" : "Registrar un examen que presentaste"}</h2>
      <div className="row">
        <label className="field">Fecha<input type="date" value={f.taken_on} onChange={(e) => set({ taken_on: e.target.value })} /></label>
        <label className="field" style={{ flex: 1.4 }}>
          Fuente
          <ToolSelect value={f.tool_id} onChange={(v) => set({ tool_id: v })} emptyLabel="Otra fuente" />
        </label>
        <label className="field" style={{ flex: 1.4 }}>
          Detalle (opcional)
          <input placeholder="Set 3, modo examen…" value={f.name} onChange={(e) => set({ name: e.target.value })} />
        </label>
      </div>
      <div className="row">
        <label className="field">Preguntas<input type="number" min={1} value={f.questions_total} onChange={(e) => set({ questions_total: e.target.value })} /></label>
        <label className="field">Tiempo (min)<input type="number" min={0} value={f.duration_minutes} onChange={(e) => set({ duration_minutes: e.target.value })} /></label>
        <label className="field">Puntaje final (%)<input type="number" min={0} max={100} step="0.1" value={f.score_pct} onChange={(e) => set({ score_pct: e.target.value })} /></label>
      </div>
      <label className="check">
        <input type="checkbox" checked={f.is_retake} onChange={(e) => set({ is_retake: e.target.checked })} />
        Ya había hecho este simulacro (se guarda, pero no cuenta para la confianza)
      </label>
      <label className="field">Notas<input value={f.notes} onChange={(e) => set({ notes: e.target.value })} placeholder="Me faltó tiempo, dudé mucho en redes…" /></label>
      <details open={initial ? initial.results.length > 0 : false}>
        <summary>Desglose por dominio (opcional, si el simulacro lo da)</summary>
        <table style={{ marginTop: 8 }}>
          <thead>
            <tr><th>Dominio</th><th className="right">Correctas</th><th className="right">De</th></tr>
          </thead>
          <tbody>
            {domains.map((d) => (
              <tr key={d.id}>
                <td>{d.code} · {d.name}</td>
                {(["correct", "total"] as const).map((k) => (
                  <td key={k} className="right" style={{ width: 100 }}>
                    <input
                      type="number"
                      min={0}
                      value={rowOf(d.id)[k]}
                      onChange={(e) => setRows((rs) => ({ ...rs, [d.id]: { ...rowOf(d.id), [k]: e.target.value } }))}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </details>
      <ErrorBox error={error} />
      <div className="row">
        <button className="primary" onClick={save} disabled={!valid}>{initial ? "Guardar cambios" : "Guardar y anotar preguntas"}</button>
        <button className="ghost" onClick={() => onDone()}>Cancelar</button>
      </div>
    </div>
  );
}

function ExamQuestions({ exam }: { exam: Exam }) {
  const { data: qs } = useLoad(() => api.mistakes({ exam_id: exam.id }), [exam.id]);
  const [adding, setAdding] = useState(exam.wrong_logged + exam.unsure_logged === 0);
  return (
    <div className="exam-panel stack" style={{ gap: 10 }}>
      <div className="row spread">
        <h3>Preguntas falladas o dudosas</h3>
        {!adding && <button className="soft" onClick={() => setAdding(true)}>+ Anotar pregunta</button>}
      </div>
      {adding && (
        <div className="card">
          <QuestionForm examId={exam.id} onDone={() => setAdding(false)} compact />
        </div>
      )}
      {qs && qs.length > 0 ? (
        <div className="card" style={{ padding: "4px 12px" }}>
          <QuestionList items={qs} showSource={false} />
        </div>
      ) : (
        !adding && <div className="empty">Todavía no anotas preguntas de este examen.</div>
      )}
    </div>
  );
}

export function Exams() {
  const { bump } = useStore();
  const names = useNames();
  const { data: conf } = useLoad(api.confidence);
  const { data: exams, error } = useLoad(api.exams);
  const [form, setForm] = useState<"new" | Exam | null>(null);
  const [open, setOpen] = useState<number | null>(null);

  const sourceName = (e: Exam) => `${e.tool_id != null ? names.tool(e.tool_id) : "Otra fuente"}${e.name ? ` · ${e.name}` : ""}`;
  const counted = (exams ?? []).filter((e) => !e.is_retake);
  const best = counted.length ? Math.max(...counted.map((e) => e.score_pct)) : null;
  const timed = counted.filter((e) => e.duration_minutes && e.questions_total);
  const pace = timed.length
    ? timed.reduce((a, e) => a + e.duration_minutes! / e.questions_total, 0) / timed.length
    : null;
  const hasDomains = conf?.domains.some((d) => d.attempts > 0);

  return (
    <div className="stack" style={{ gap: 16 }}>
      <div className="page-head">
        <div>
          <h1>Exámenes</h1>
          <p className="muted">Registro de los simulacros que presentas y de las preguntas que fallaste o dudaste.</p>
        </div>
        {!form && <button className="primary" onClick={() => setForm("new")}>+ Registrar examen</button>}
      </div>

      {form && (
        <ExamForm
          key={form === "new" ? "new" : form.id}
          initial={form === "new" ? undefined : form}
          onDone={(saved) => {
            setForm(null);
            if (saved && form === "new") setOpen(saved.id);
          }}
        />
      )}

      {conf && (
        <div className="grid cols-4">
          <div className="card">
            <div className="stat-label">Puntaje reciente</div>
            <div className="stat-value num">{fmtPct(conf.overall.recent)}</div>
            <div className="row" style={{ marginTop: 6 }}><TargetBadge value={conf.overall.recent} target={conf.target} /></div>
          </div>
          <div className="card">
            <div className="stat-label">Mejor puntaje</div>
            <div className="stat-value num">{best != null ? `${best.toFixed(0)} %` : "—"}</div>
            <div className="stat-sub">meta {fmtPct(conf.target)}</div>
          </div>
          <div className="card">
            <div className="stat-label">Ritmo</div>
            <div className="stat-value num">{pace != null ? `${pace.toFixed(1)} min` : "—"}</div>
            <div className="stat-sub">por pregunta · el real da {REAL_PACE.toFixed(1)}</div>
          </div>
          <div className="card">
            <div className="stat-label">Exámenes</div>
            <div className="stat-value num">{exams?.length ?? 0}</div>
            <div className="stat-sub">{(exams?.length ?? 0) - counted.length} repeticiones</div>
          </div>
        </div>
      )}

      {conf && counted.length > 0 && (
        <div className="card">
          <div className="card-head">
            <h2>Evolución del puntaje</h2>
            <span className="small muted">Reciente = últimos 3 simulacros, pesos 3-2-1</span>
          </div>
          <ScoreTrend exams={exams ?? []} target={conf.target} sourceName={sourceName} />
        </div>
      )}

      <div className="card">
        <div className="card-head"><h2>Registro</h2></div>
        <ErrorBox error={error} />
        {!exams?.length ? (
          <div className="empty">Aún no registras exámenes. Cuando presentes un simulacro, anótalo aquí con su puntaje.</div>
        ) : (
          <div>
            {exams.map((e) => (
              <div className="exam-item" key={e.id}>
                <div className="exam-row">
                  <div className="small">
                    <div>{fmtDate(e.taken_on, { day: "numeric", month: "short" })}</div>
                    <div className="muted">{fmtDate(e.taken_on, { weekday: "long" })}</div>
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 600 }}>
                      {sourceName(e)} {e.is_retake && <span className="badge">Repetición</span>}
                    </div>
                    {e.notes && <div className="small muted" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{e.notes}</div>}
                  </div>
                  <div className="small">
                    <div className="num">{e.questions_total} preguntas</div>
                    <div className="muted num">{e.duration_minutes != null ? fmtMinutes(e.duration_minutes) : "sin tiempo"}</div>
                  </div>
                  <div className="small">
                    <div><span className="status fallada" style={{ width: 18, height: 18 }}>✗</span> <span className="num">{e.wrong_logged}</span></div>
                    <div style={{ marginTop: 2 }}><span className="status dudosa" style={{ width: 18, height: 18 }}>?</span> <span className="num">{e.unsure_logged}</span></div>
                  </div>
                  <div className="score" style={{ color: conf && e.score_pct / 100 >= conf.target ? "var(--good)" : undefined }}>
                    {e.score_pct.toFixed(0)} %
                  </div>
                  <div className="row" style={{ gap: 4, justifyContent: "flex-end" }}>
                    <button className={open === e.id ? "primary" : "soft"} onClick={() => setOpen(open === e.id ? null : e.id)}>
                      Preguntas
                    </button>
                    <button className="ghost" onClick={() => setForm(e)}>Editar</button>
                    <button
                      className="ghost danger"
                      onClick={async () => {
                        const n = e.wrong_logged + e.unsure_logged;
                        if (!confirm(`¿Borrar el registro de ${sourceName(e)}?`)) return;
                        const alsoQuestions = n > 0 && confirm(`¿Borrar también sus ${n} preguntas anotadas? (Cancelar = conservarlas en Errores)`);
                        await api.deleteExam(e.id, alsoQuestions);
                        bump();
                      }}
                    >
                      Borrar
                    </button>
                  </div>
                </div>
                {open === e.id && <ExamQuestions exam={e} />}
              </div>
            ))}
          </div>
        )}
      </div>

      {conf && hasDomains && (
        <div className="card">
          <div className="card-head">
            <h2>Confianza por dominio</h2>
            <span className="small muted">Solo con los exámenes que tienen desglose</span>
          </div>
          <ConfidenceBars conf={conf} />
        </div>
      )}
    </div>
  );
}
