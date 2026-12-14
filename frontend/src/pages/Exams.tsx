import { useEffect, useState } from "react";
import { api, type Exam, type ExamInput } from "../api";
import { ConfidenceBars, TargetBadge } from "../components/ConfidenceBars";
import { ErrorBox, ToolSelect, useNames } from "../components/common";
import { DomainBreakdown, type BreakdownRow } from "../components/DomainBreakdown";
import { QuestionForm } from "../components/QuestionForm";
import { QuestionList } from "../components/QuestionList";
import { useConfirm, useDirty, useDiscardGuard } from "../components/ConfirmDialog";
import { ScoreTrend } from "../components/ScoreTrend";
import { fmtDate, fmtMinutes, fmtNum, fmtPct, todayISO } from "../format";
import { useAction, useLoad, useStore } from "../store";

function ExamForm({ initial, onDone }: { initial?: Exam; onDone: (saved?: Exam) => void }) {
  const { cert, tools, bump, notify } = useStore();
  const { busy, error, run } = useAction();
  const domains = cert?.domains ?? [];
  const [f, setF] = useState({
    taken_on: initial?.taken_on ?? todayISO(),
    tool_id: initial?.tool_id ?? tools.find((t) => t.default_kind === "evaluacion" && t.is_active)?.id ?? null,
    name: initial?.name ?? "",
    questions_total: (initial?.questions_total ?? cert?.exam_questions)?.toString() ?? "",
    duration_minutes: initial?.duration_minutes?.toString() ?? "",
    score_pct: initial?.score_pct != null ? String(Math.round(initial.score_pct * 10) / 10) : "",
    is_retake: initial?.is_retake ?? false,
    notes: initial?.notes ?? "",
  });
  // Empieza con los dominios de la certificación (cuando ya cargó) o con el desglose guardado.
  const [rows, setRows] = useState<BreakdownRow[] | null>(() =>
    initial?.results.length
      ? initial.results.map((r) => ({ domain_id: r.domain_id, correct: String(r.correct), total: String(r.total) }))
      : null,
  );
  useEffect(() => {
    if (rows === null && cert) setRows(domains.map((d) => ({ domain_id: d.id, correct: "", total: "" })));
  }, [rows, cert, domains]);
  const set = (patch: Partial<typeof f>) => setF((x) => ({ ...x, ...patch }));
  const discard = useDiscardGuard();
  // En el desglose solo cuentan las filas con números (las vacías aparecen al cargar los dominios).
  const filled = (rs: BreakdownRow[]) => JSON.stringify(rs.filter((r) => r.correct !== "" || r.total !== ""));
  const [pristineRows] = useState(() =>
    filled((initial?.results ?? []).map((r) => ({ domain_id: r.domain_id, correct: String(r.correct), total: String(r.total) }))),
  );
  const dirty = useDirty(f) || filled(rows ?? []) !== pristineRows;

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
      results: (rows ?? [])
        .filter((r) => domains.some((d) => d.id === r.domain_id))
        .filter((r) => r.correct !== "" && r.total !== "")
        .map((r) => ({ domain_id: r.domain_id, correct: Number(r.correct), total: Number(r.total) })),
    };
    await run(async () => {
      const saved = initial ? await api.updateExam(initial.id, body) : await api.createExam(body);
      bump();
      notify(initial ? "Examen actualizado" : "Examen guardado. Anota abajo sus preguntas falladas o dudosas.");
      onDone(saved);
    });
  }

  const valid = f.score_pct !== "" && Number(f.questions_total) > 0;

  return (
    <div className="card stack">
      <h2>{initial ? "Editar registro" : "Registrar un examen que presentaste"}</h2>
      <div className="row">
        <label className="field pair">Fecha<input type="date" value={f.taken_on} onChange={(e) => set({ taken_on: e.target.value })} /></label>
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
        <label className="field pair">Preguntas<input type="number" min={1} value={f.questions_total} onChange={(e) => set({ questions_total: e.target.value })} /></label>
        <label className="field pair">Tiempo (min)<input type="number" min={0} value={f.duration_minutes} onChange={(e) => set({ duration_minutes: e.target.value })} /></label>
        <label className="field">Puntaje final (%)<input type="number" min={0} max={100} step="0.1" value={f.score_pct} onChange={(e) => set({ score_pct: e.target.value })} /></label>
      </div>
      <label className="check">
        <input type="checkbox" checked={f.is_retake} onChange={(e) => set({ is_retake: e.target.checked })} />
        Ya había hecho este simulacro (se guarda, pero no cuenta para la confianza)
      </label>
      <label className="field">Notas<input value={f.notes} onChange={(e) => set({ notes: e.target.value })} placeholder="Me faltó tiempo, dudé mucho en redes…" /></label>
      <details open={initial ? initial.results.length > 0 : false}>
        <summary>Desglose por dominio (opcional, si el simulacro lo da)</summary>
        {rows && <DomainBreakdown rows={rows} onChange={setRows} />}
      </details>
      <ErrorBox error={error} />
      <div className="row">
        <button className="primary" onClick={save} disabled={!valid || busy}>
          {busy ? "Guardando…" : initial ? "Guardar cambios" : "Guardar y anotar preguntas"}
        </button>
        <button className="ghost" onClick={() => discard(dirty, () => onDone())}>Cancelar</button>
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
  const { cert, bump, notify } = useStore();
  const del = useAction();
  const confirm = useConfirm();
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
  // Ritmo del examen real, si el proyecto dice cuántas preguntas y minutos tiene.
  const realPace = cert?.exam_questions && cert.exam_minutes ? cert.exam_minutes / cert.exam_questions : null;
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
        <div className="card stat-strip">
          <div>
            <div className="stat-label">Puntaje reciente</div>
            <div className="stat-value num">{fmtPct(conf.overall.recent)}</div>
            <div className="row" style={{ marginTop: 6 }}><TargetBadge value={conf.overall.recent} target={conf.target} /></div>
          </div>
          <div>
            <div className="stat-label">Mejor puntaje</div>
            <div className="stat-value num">{best != null ? `${fmtNum(best, 0)} %` : "—"}</div>
            <div className="stat-sub">meta {fmtPct(conf.target)}</div>
          </div>
          <div>
            <div className="stat-label">Ritmo</div>
            <div className="stat-value num">{pace != null ? `${fmtNum(pace)} min` : "—"}</div>
            <div className="stat-sub">por pregunta{realPace != null && `; en el real tienes ${fmtNum(realPace)}`}</div>
          </div>
          <div>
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
        <ErrorBox error={error ?? del.error} />
        {exams == null ? (
          !error && <div className="empty">Cargando…</div>
        ) : !exams.length ? (
          <div className="empty">Aún no registras exámenes. Cuando presentes un simulacro, anótalo aquí con su puntaje.</div>
        ) : (
          <div>
            {exams.map((e) => (
              <div className="exam-item" key={e.id}>
                <div className="exam-row">
                  <div className="small er-date">
                    <div>{fmtDate(e.taken_on, { day: "numeric", month: "short" })}</div>
                    <div className="muted">{fmtDate(e.taken_on, { weekday: "long" })}</div>
                  </div>
                  <div className="er-source">
                    <div style={{ fontWeight: 600 }}>
                      {sourceName(e)} {e.is_retake && <span className="badge">Repetición</span>}
                    </div>
                    {e.notes && <div className="small muted" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{e.notes}</div>}
                  </div>
                  <div className="small er-q">
                    <div className="num">{e.questions_total} preguntas</div>
                    <div className="muted num">{e.duration_minutes != null ? fmtMinutes(e.duration_minutes) : "sin tiempo"}</div>
                  </div>
                  <div className="small er-c">
                    <div><span className="status fallada" style={{ width: 18, height: 18 }}>✗</span> <span className="num">{e.wrong_logged}</span></div>
                    <div style={{ marginTop: 2 }}><span className="status dudosa" style={{ width: 18, height: 18 }}>?</span> <span className="num">{e.unsure_logged}</span></div>
                  </div>
                  <div className="score er-score" style={{ color: conf && e.score_pct / 100 >= conf.target ? "var(--good)" : undefined }}>
                    {fmtNum(e.score_pct, 0)} %
                  </div>
                  <div className="row er-actions" style={{ gap: 4, justifyContent: "flex-end" }}>
                    <button className={open === e.id ? "primary" : "soft"} onClick={() => setOpen(open === e.id ? null : e.id)}>
                      Preguntas
                    </button>
                    <button className="ghost" onClick={() => setForm(e)}>Editar</button>
                    <button
                      className="ghost danger"
                      onClick={async () => {
                        const n = e.wrong_logged + e.unsure_logged;
                        // Antes eran dos ventanas seguidas, y en la segunda «Cancelar» significaba
                        // «conservar las preguntas». Ahora es una sola decisión, con la casilla a la vista.
                        const res = await confirm({
                          title: "¿Borrar este examen?",
                          body: (
                            <p>
                              <strong>{sourceName(e)}</strong>, del {fmtDate(e.taken_on, { day: "numeric", month: "long" })}, con{" "}
                              {fmtNum(e.score_pct, 0)} %. Deja de contar para el puntaje reciente y la preparación.
                            </p>
                          ),
                          checkbox:
                            n > 0
                              ? { label: `${n === 1 ? "Borrar también su pregunta anotada" : `Borrar también sus ${n} preguntas anotadas`} (si no, se quedan en Errores)` }
                              : undefined,
                          confirmLabel: "Borrar examen",
                          danger: true,
                        });
                        if (!res) return;
                        if (await del.run(() => api.deleteExam(e.id, res.checked))) {
                          if (open === e.id) setOpen(null);
                          bump();
                          notify("Examen borrado");
                        }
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
