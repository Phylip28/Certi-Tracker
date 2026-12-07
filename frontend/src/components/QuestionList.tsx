import { useState } from "react";
import { api, STATUS_LABEL, type Exam, type Mistake } from "../api";
import { fmtDate } from "../format";
import { useAction, useStore } from "../store";
import { ErrorBox, useNames } from "./common";
import { QuestionForm } from "./QuestionForm";
import { useConfirm } from "./ConfirmDialog";

export function Boxes({ box }: { box: number }) {
  return (
    <span className="boxes" title={`Repaso: caja ${box} de 5`}>
      {[1, 2, 3, 4, 5].map((b) => (
        <span key={b} className={b <= box ? "on" : ""} />
      ))}
    </span>
  );
}

export function StatusIcon({ status }: { status: Mistake["status"] }) {
  return (
    <span className={`status ${status}`} title={STATUS_LABEL[status]} aria-label={STATUS_LABEL[status]}>
      {status === "fallada" ? "✗" : "?"}
    </span>
  );
}

/** Lista compacta: una línea por pregunta; al hacer clic se despliega el detalle. */
export function QuestionList({
  items,
  exams,
  showSource = true,
}: {
  items: Mistake[];
  exams?: Exam[];
  showSource?: boolean;
}) {
  const { bump, notify } = useStore();
  const del = useAction();
  const confirm = useConfirm();
  const names = useNames();
  const [open, setOpen] = useState<number | null>(null);
  const [editing, setEditing] = useState<number | null>(null);

  const sourceOf = (m: Mistake) => {
    const exam = exams?.find((e) => e.id === m.exam_id);
    if (exam) return `${names.tool(exam.tool_id)}${exam.name ? ` · ${exam.name}` : ""} · ${fmtDate(exam.taken_on, { day: "numeric", month: "short" })}`;
    return [m.tool_id != null ? names.tool(m.tool_id) : "", m.source].filter(Boolean).join(" · ") || "Sin fuente";
  };

  return (
    <div className="qlist">
      {items.map((m) => (
        <div className="qitem" key={m.id}>
          <button className="qrow" onClick={() => { setOpen(open === m.id ? null : m.id); setEditing(null); }} aria-expanded={open === m.id}>
            <StatusIcon status={m.status} />
            <span className="qnum">{m.question_number != null ? `#${m.question_number}` : ""}</span>
            <span className="qtext">{m.question}</span>
            <span className="qmeta">
              {m.service && <span className="badge">{m.service}</span>}
              {m.domain_id != null && <span>{names.domainCode(m.domain_id)}</span>}
              <Boxes box={m.box} />
            </span>
          </button>
          {open === m.id && (
            <div className="qdetail">
              {editing === m.id ? (
                <QuestionForm initial={m} onDone={() => setEditing(null)} compact />
              ) : (
                <>
                  {/* El texto completo solo si la línea de arriba lo recorta. */}
                  {m.question.length > 70 && <div className="pre">{m.question}</div>}
                  <div className="grid cols-2" style={{ gap: 10 }}>
                    <div>
                      <div className="lbl">Mi respuesta</div>
                      <div className="pre">{m.my_answer || "—"}</div>
                    </div>
                    <div>
                      <div className="lbl">Respuesta correcta</div>
                      <div className="pre">{m.correct_answer || "—"}</div>
                    </div>
                  </div>
                  {m.pattern && (
                    <div>
                      <div className="lbl">Por qué / patrón</div>
                      <div className="pre">{m.pattern}</div>
                    </div>
                  )}
                  <div className="row spread small">
                    <span className="muted">
                      {showSource && <>{sourceOf(m)} · </>}
                      {m.domain_id != null && <>{names.domain(m.domain_id)} · </>}próximo repaso {fmtDate(m.next_review_on, { day: "numeric", month: "short" })}
                    </span>
                    <span>
                      <button className="ghost" onClick={() => setEditing(m.id)}>Editar</button>
                      <button
                        className="ghost danger"
                        onClick={async () => {
                          const ok = await confirm({
                            title: "¿Borrar esta pregunta?",
                            body: <p>«{m.question.length > 90 ? `${m.question.slice(0, 90)}…` : m.question}». También sale del repaso.</p>,
                            confirmLabel: "Borrar pregunta",
                            danger: true,
                          });
                          if (!ok) return;
                          if (await del.run(() => api.deleteMistake(m.id))) {
                            setOpen(null);
                            bump();
                            notify("Pregunta borrada");
                          }
                        }}
                      >
                        Borrar
                      </button>
                    </span>
                  </div>
                  <ErrorBox error={del.error} />
                </>
              )}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
