import { useEffect, useMemo, useState } from "react";
import { api, type Mistake, type QuestionStatus } from "../api";
import { ErrorBox, useNames } from "../components/common";
import { fmtDate } from "../format";
import { QuestionForm } from "../components/QuestionForm";
import { Boxes, QuestionList, StatusIcon } from "../components/QuestionList";
import { useAction, useLoad, useStore } from "../store";

function Review({ onClose }: { onClose: () => void }) {
  const { bump } = useStore();
  const names = useNames();
  const { data: due } = useLoad(() => api.mistakes({ due: true }));
  const { busy, error, run } = useAction();
  const [shown, setShown] = useState(false);
  const [done, setDone] = useState(0);
  const card = due?.[0];

  async function answer(correct: boolean) {
    if (!card) return;
    await run(async () => {
      await api.reviewMistake(card.id, correct);
      setShown(false);
      setDone((n) => n + 1);
      bump();
    });
  }

  // Atajos: Espacio muestra la respuesta; 1 = no la sabía, 2 = la sabía.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const t = e.target as HTMLElement;
      if (!card || busy || e.metaKey || e.ctrlKey || e.altKey || t.closest("input, textarea, select, [contenteditable]")) return;
      if (!shown && (e.key === " " || e.key === "Enter") && t.tagName !== "BUTTON") {
        e.preventDefault();
        setShown(true);
      } else if (shown && (e.key === "1" || e.key === "2")) {
        e.preventDefault();
        answer(e.key === "2");
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (!due) return null;

  return (
    <div className="card stack">
      <div className="card-head">
        <h2>Repaso de hoy</h2>
        <span className="row small muted">
          {due.length} {due.length === 1 ? "pendiente" : "pendientes"}
          {done > 0 && ` · ${done} hecha${done === 1 ? "" : "s"}`}
          <button className="ghost" onClick={onClose}>Cerrar</button>
        </span>
      </div>
      {!card ? (
        <div className="empty">
          {done > 0 ? `Repasaste ${done} ${done === 1 ? "pregunta" : "preguntas"}. ` : ""}No queda nada por hoy. Las preguntas
          nuevas salen al día siguiente de anotarlas.
        </div>
      ) : (
        <div className="flash">
          <div className="row spread small muted" style={{ marginBottom: 10 }}>
            <span className="row" style={{ gap: 8 }}>
              <StatusIcon status={card.status} />
              {card.domain_id != null && names.domainCode(card.domain_id)}
              {card.service && <span className="badge">{card.service}</span>}
            </span>
            <Boxes box={card.box} />
          </div>
          <div className="q pre">{card.question}</div>
          {shown ? (
            <>
              <div className="a">
                {card.my_answer && <div className="small muted" style={{ marginBottom: 6 }}>Respondiste: {card.my_answer}</div>}
                <div><strong>Correcta:</strong> {card.correct_answer || "—"}</div>
                {card.pattern && <div className="small" style={{ marginTop: 6 }}>{card.pattern}</div>}
              </div>
              <div className="row" style={{ marginTop: 16 }}>
                <button disabled={busy} onClick={() => answer(false)}>✗ No la sabía</button>
                <button className="primary" disabled={busy} onClick={() => answer(true)} autoFocus>✓ La sabía</button>
              </div>
              <ErrorBox error={error} />
              <div className="keys" aria-hidden>
                <span><kbd>1</kbd> No la sabía: vuelve a la caja 1</span>
                <span><kbd>2</kbd> La sabía: sube de caja</span>
              </div>
            </>
          ) : (
            <>
              <div className="row" style={{ marginTop: 16 }}>
                <button className="primary" onClick={() => setShown(true)} autoFocus>Mostrar respuesta</button>
                <span className="small muted">Piensa la respuesta antes de mirar.</span>
              </div>
              <div className="keys" aria-hidden>
                <span><kbd>Espacio</kbd> Mostrar respuesta</span>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function countBy<T>(items: T[], key: (x: T) => string | null) {
  const map = new Map<string, number>();
  for (const it of items) {
    const k = key(it);
    if (k) map.set(k, (map.get(k) ?? 0) + 1);
  }
  return [...map.entries()].sort((a, b) => b[1] - a[1]);
}

export function Mistakes() {
  const { cert } = useStore();
  const names = useNames();
  const { data: all, error } = useLoad(() => api.mistakes());
  const { data: exams } = useLoad(api.exams);
  const { data: due } = useLoad(() => api.mistakes({ due: true }));
  const [adding, setAdding] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [status, setStatus] = useState<QuestionStatus | null>(null);
  const [domain, setDomain] = useState<number | null>(null);
  const [service, setService] = useState<string | null>(null);
  const [examId, setExamId] = useState<number | null>(null);
  const [q, setQ] = useState("");

  const items = all ?? [];
  const services = useMemo(() => countBy(items, (m) => m.service.trim() || null).slice(0, 8), [items]);
  const byDomain = useMemo(() => countBy(items, (m) => (m.domain_id != null ? String(m.domain_id) : null)), [items]);
  const examsWith = useMemo(() => (exams ?? []).filter((e) => e.wrong_logged + e.unsure_logged > 0), [exams]);

  const filtered = items.filter(
    (m: Mistake) =>
      (status == null || m.status === status) &&
      (domain == null || m.domain_id === domain) &&
      (service == null || m.service.trim() === service) &&
      (examId == null || m.exam_id === examId) &&
      (!q || `${m.question} ${m.correct_answer} ${m.pattern} ${m.service}`.toLowerCase().includes(q.toLowerCase())),
  );
  const wrong = items.filter((m) => m.status === "fallada").length;
  const unsure = items.length - wrong;
  const anyFilter = status || domain != null || service || examId != null || q;

  return (
    <div className="stack" style={{ gap: 16 }}>
      <div className="page-head">
        <div>
          <h1>Errores</h1>
          <p className="muted">Todas las preguntas que fallaste o dudaste, de exámenes y de otras fuentes.</p>
        </div>
        <div className="row">
          {!reviewing && (
            <button className="soft" onClick={() => setReviewing(true)} disabled={!due?.length}>
              Repasar hoy{due?.length ? ` (${due.length})` : ""}
            </button>
          )}
          {!adding && <button className="primary" onClick={() => setAdding(true)}>+ Anotar pregunta</button>}
        </div>
      </div>

      {adding && (
        <div className="card">
          <QuestionForm onDone={() => setAdding(false)} />
        </div>
      )}

      {reviewing && <Review onClose={() => setReviewing(false)} />}

      <div className="grid cols-3">
        <div className="card">
          <div className="stat-label">Anotadas</div>
          <div className="row" style={{ gap: 14, marginTop: 6 }}>
            <span className="row" style={{ gap: 6 }}><StatusIcon status="fallada" /><strong className="num" style={{ fontSize: "1.5rem" }}>{wrong}</strong> <span className="muted small">falladas</span></span>
            <span className="row" style={{ gap: 6 }}><StatusIcon status="dudosa" /><strong className="num" style={{ fontSize: "1.5rem" }}>{unsure}</strong> <span className="muted small">dudosas</span></span>
          </div>
        </div>
        <div className="card span-2">
          <div className="stat-label">Servicios con más preguntas</div>
          <div className="row" style={{ gap: 6, marginTop: 8 }}>
            {services.length === 0 && <span className="small muted">Aparecen cuando anotas el servicio de cada pregunta.</span>}
            {services.map(([s, n]) => (
              <button key={s} className={`chip ${service === s ? "on" : ""}`} aria-pressed={service === s} onClick={() => setService(service === s ? null : s)}>
                {s} <span className="n">{n}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="card">
        <div className="row" style={{ marginBottom: 12, gap: 8 }}>
          <input
            type="search"
            aria-label="Buscar en preguntas, respuestas, patrones y servicios"
            style={{ flex: 2, minWidth: 180 }}
            placeholder="Buscar en preguntas, respuestas o servicios"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <select aria-label="Filtrar por examen" style={{ flex: 1, minWidth: 160 }} value={examId ?? ""} onChange={(e) => setExamId(e.target.value ? Number(e.target.value) : null)}>
            <option value="">Todas las fuentes</option>
            {examsWith.map((e) => (
              <option key={e.id} value={e.id}>
                {fmtDate(e.taken_on, { day: "numeric", month: "short" })} · {e.tool_id != null ? names.tool(e.tool_id) : "Examen"}
                {e.name ? ` ${e.name}` : ""} ({e.wrong_logged + e.unsure_logged})
              </option>
            ))}
          </select>
        </div>
        <div className="row" style={{ gap: 6, marginBottom: 8 }}>
          {(["fallada", "dudosa"] as QuestionStatus[]).map((s) => (
            <button key={s} className={`chip ${status === s ? "on" : ""}`} aria-pressed={status === s} onClick={() => setStatus(status === s ? null : s)}>
              {s === "fallada" ? "✗ Falladas" : "? Dudosas"} <span className="n">{s === "fallada" ? wrong : unsure}</span>
            </button>
          ))}
          <span style={{ width: 8 }} />
          {byDomain.map(([id, n]) => {
            const d = cert?.domains.find((x) => String(x.id) === id);
            return (
              <button key={id} className={`chip ${domain === Number(id) ? "on" : ""}`} aria-pressed={domain === Number(id)} title={d?.name} onClick={() => setDomain(domain === Number(id) ? null : Number(id))}>
                {d?.code} <span className="n">{n}</span>
              </button>
            );
          })}
          {anyFilter && (
            <button className="ghost small" onClick={() => { setStatus(null); setDomain(null); setService(null); setExamId(null); setQ(""); }}>
              Limpiar filtros
            </button>
          )}
          <span className="small muted" style={{ marginLeft: "auto" }}>{filtered.length} de {items.length}</span>
        </div>
        <ErrorBox error={error} />
        {all == null ? (
          !error && <div className="empty">Cargando…</div>
        ) : filtered.length === 0 ? (
          <div className="empty">{items.length ? "Nada coincide con los filtros." : "Aún no anotas preguntas. Hazlo desde Exámenes o con «+ Anotar pregunta»."}</div>
        ) : (
          <QuestionList items={filtered} exams={exams ?? []} />
        )}
      </div>
    </div>
  );
}
