import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { api, type Mistake, type MistakeInput } from "../api";
import { DomainSelect, ErrorBox, ToolSelect, useNames } from "../components/common";
import { fmtDate } from "../format";
import { useLoad, useStore } from "../store";

function Boxes({ box }: { box: number }) {
  return (
    <span className="boxes" title={`Caja ${box} de 5`}>
      {[1, 2, 3, 4, 5].map((b) => (
        <span key={b} className={b <= box ? "on" : ""} />
      ))}
    </span>
  );
}

function Review() {
  const { bump } = useStore();
  const names = useNames();
  const { data: due } = useLoad(() => api.mistakes(true));
  const [shown, setShown] = useState(false);
  const [done, setDone] = useState(0);

  if (!due) return null;
  const card = due[0];

  return (
    <div className="card stack">
      <div className="card-head">
        <h2>Repaso de hoy</h2>
        <span className="small muted">
          {due.length} pendiente{due.length === 1 ? "" : "s"}
          {done > 0 && ` · ${done} repasada${done === 1 ? "" : "s"} en esta sesión`}
        </span>
      </div>
      {!card ? (
        <div className="empty">No te toca repasar nada hoy. Las tarjetas nuevas salen al día siguiente de registrarlas.</div>
      ) : (
        <div className="flash">
          <div className="row spread small muted" style={{ marginBottom: 10 }}>
            <span>{names.domain(card.domain_id)}{card.service && ` · ${card.service}`}</span>
            <Boxes box={card.box} />
          </div>
          <div className="q pre">{card.question}</div>
          {shown ? (
            <>
              <div className="a">
                {card.my_answer && (
                  <div className="small muted" style={{ marginBottom: 8 }}>Respondiste: {card.my_answer}</div>
                )}
                <strong>Patrón correcto:</strong> {card.pattern}
              </div>
              <div className="row" style={{ marginTop: 16 }}>
                <button
                  onClick={async () => {
                    await api.reviewMistake(card.id, false);
                    setShown(false);
                    setDone((n) => n + 1);
                    bump();
                  }}
                >
                  ✗ No lo sabía
                </button>
                <button
                  className="primary"
                  onClick={async () => {
                    await api.reviewMistake(card.id, true);
                    setShown(false);
                    setDone((n) => n + 1);
                    bump();
                  }}
                >
                  ✓ Lo sabía
                </button>
              </div>
            </>
          ) : (
            <div className="row" style={{ marginTop: 16 }}>
              <span className="small muted">Piensa la respuesta antes de mirar.</span>
              <button className="primary" onClick={() => setShown(true)}>Mostrar respuesta</button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

const EMPTY: MistakeInput = {
  source: "",
  exam_id: null,
  tool_id: null,
  domain_id: null,
  service: "",
  question: "",
  my_answer: "",
  pattern: "",
};

function MistakeForm({ initial, preset, onDone }: { initial?: Mistake; preset?: Partial<MistakeInput>; onDone: () => void }) {
  const { bump } = useStore();
  const [m, setM] = useState<MistakeInput>(initial ? { ...initial } : { ...EMPTY, ...preset });
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(0);
  const set = (patch: Partial<MistakeInput>) => setM((x) => ({ ...x, ...patch }));

  async function save(another: boolean) {
    try {
      if (initial) await api.updateMistake(initial.id, m);
      else await api.createMistake(m);
      bump();
      setError(null);
      if (another) {
        // Conserva origen, herramienta y examen para registrar varias seguidas.
        setM((x) => ({ ...EMPTY, source: x.source, tool_id: x.tool_id, exam_id: x.exam_id, domain_id: x.domain_id }));
        setSaved((n) => n + 1);
      } else onDone();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <div className="card stack">
      <div className="card-head">
        <h2>{initial ? "Editar error" : "Registrar pregunta fallada"}</h2>
        {saved > 0 && <span className="badge good">✓ {saved} guardada{saved === 1 ? "" : "s"}</span>}
      </div>
      <p className="small muted" style={{ margin: 0 }}>
        Escríbelo con tus palabras: qué preguntaban, qué respondiste y cuál es el patrón para reconocerlo la próxima vez.
      </p>
      <div className="row">
        <label className="field">Origen<input placeholder="Ej.: Udemy sección 7 / Simulacro TD 2" value={m.source} onChange={(e) => set({ source: e.target.value })} /></label>
        <label className="field">Herramienta<ToolSelect value={m.tool_id} onChange={(v) => set({ tool_id: v })} /></label>
        <label className="field">Dominio<DomainSelect value={m.domain_id} onChange={(v) => set({ domain_id: v })} /></label>
        <label className="field" style={{ maxWidth: 180 }}>Servicio<input placeholder="RDS, SQS, VPC…" value={m.service} onChange={(e) => set({ service: e.target.value })} /></label>
      </div>
      <label className="field">¿Qué preguntaban?<textarea value={m.question} onChange={(e) => set({ question: e.target.value })} placeholder="Ej.: Cifrar en reposo una RDS que ya existe sin cifrar." /></label>
      <div className="row" style={{ alignItems: "stretch" }}>
        <label className="field">¿Qué respondiste?<textarea value={m.my_answer} onChange={(e) => set({ my_answer: e.target.value })} placeholder="Ej.: Activar Multi-AZ con réplica cifrada." /></label>
        <label className="field">Patrón correcto<textarea value={m.pattern} onChange={(e) => set({ pattern: e.target.value })} placeholder="Ej.: Snapshot → copia cifrada con KMS → restaurar instancia nueva." /></label>
      </div>
      <ErrorBox error={error} />
      <div className="row">
        <button className="primary" disabled={!m.question || !m.pattern} onClick={() => save(false)}>Guardar</button>
        {!initial && <button disabled={!m.question || !m.pattern} onClick={() => save(true)}>Guardar y registrar otra</button>}
        <button onClick={onDone}>Cerrar</button>
      </div>
    </div>
  );
}

export function Mistakes() {
  const { bump } = useStore();
  const names = useNames();
  const [params, setParams] = useSearchParams();
  const examParam = params.get("exam");
  const { data: mistakes, error } = useLoad(() => api.mistakes());
  const { data: exams } = useLoad(api.exams);
  const [form, setForm] = useState<"new" | Mistake | null>(examParam ? "new" : null);
  const [domainFilter, setDomainFilter] = useState<number | null>(null);
  const [q, setQ] = useState("");

  const preset = useMemo(() => {
    const exam = exams?.find((e) => String(e.id) === examParam);
    return exam ? { exam_id: exam.id, source: exam.name, tool_id: exam.tool_id } : undefined;
  }, [exams, examParam]);

  const filtered = (mistakes ?? []).filter(
    (m) =>
      (domainFilter == null || m.domain_id === domainFilter) &&
      (!q || `${m.question} ${m.pattern} ${m.service} ${m.source}`.toLowerCase().includes(q.toLowerCase())),
  );

  const closeForm = () => {
    setForm(null);
    if (examParam) setParams({});
  };

  return (
    <div className="stack" style={{ gap: 16 }}>
      <div className="page-head">
        <div>
          <h1>Errores y repaso</h1>
          <p className="muted">Cada pregunta fallada es una tarjeta. Si la aciertas vuelve más tarde (1 → 3 → 7 → 14 → 30 días); si la fallas, mañana.</p>
        </div>
        {!form && <button className="primary" onClick={() => setForm("new")}>+ Registrar error</button>}
      </div>

      {/* Con ?exam=…, espera a tener los exámenes para no reiniciar el formulario al llegar el preset. */}
      {form && (!examParam || exams) && (
        <MistakeForm
          key={form === "new" ? `new-${preset?.exam_id ?? ""}` : form.id}
          initial={form === "new" ? undefined : form}
          preset={form === "new" ? preset : undefined}
          onDone={closeForm}
        />
      )}

      <Review />

      <div className="card">
        <div className="card-head">
          <h2>Registro de errores</h2>
          <span className="small muted">{filtered.length} de {mistakes?.length ?? 0}</span>
        </div>
        <div className="row" style={{ marginBottom: 12 }}>
          <label className="field" style={{ flex: 2 }}>
            Buscar
            <input placeholder="Texto, servicio u origen" value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
          <label className="field">
            Dominio
            <DomainSelect value={domainFilter} onChange={setDomainFilter} emptyLabel="Todos" />
          </label>
        </div>
        <ErrorBox error={error} />
        {filtered.length === 0 ? (
          <div className="empty">Sin errores registrados todavía.</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Pregunta</th>
                  <th>Patrón correcto</th>
                  <th>Dominio · Servicio</th>
                  <th>Repaso</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {filtered.map((m) => (
                  <tr key={m.id}>
                    <td className="pre" style={{ maxWidth: 300 }}>
                      {m.question}
                      {m.source && <div className="small muted">{m.source}</div>}
                    </td>
                    <td className="pre small" style={{ maxWidth: 300 }}>{m.pattern}</td>
                    <td className="small">
                      {names.domainCode(m.domain_id)}
                      <div className="muted">{m.service || "—"}</div>
                    </td>
                    <td className="small" style={{ whiteSpace: "nowrap" }}>
                      <Boxes box={m.box} />
                      <div className="muted" style={{ marginTop: 4 }}>{fmtDate(m.next_review_on, { day: "numeric", month: "short" })}</div>
                    </td>
                    <td className="right" style={{ whiteSpace: "nowrap" }}>
                      <button className="ghost" onClick={() => setForm(m)}>Editar</button>
                      <button
                        className="ghost danger"
                        onClick={async () => {
                          if (confirm("¿Borrar este error?")) {
                            await api.deleteMistake(m.id);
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
