import { useEffect, useState } from "react";
import { NavLink } from "react-router-dom";
import { api, type Domain, type ProjectKind } from "../api";
import { ErrorBox } from "../components/common";
import { useConfirm } from "../components/ConfirmDialog";
import { daysLabel, fmtDate, plural, todayISO } from "../format";
import { KIND_ORDER, PROJECT_KINDS } from "../projectKinds";
import { useAction, useLoad, useStore } from "../store";
import { Tools } from "./Tools";

/** Qué pasa al guardar un tipo distinto. Nada se borra: solo cambia lo que se ve. */
const KIND_CHANGE: Record<ProjectKind, string> = {
  curso: "Al guardar, Exámenes y Errores se ocultan y tus dominios pasan a ser los módulos del curso. No se borra nada: si vuelves a Certificación, todo sigue ahí.",
  certificacion: "Al guardar, Contenido y Prácticas se ocultan y tus módulos pasan a ser dominios; los que creaste en el curso quedan sin peso. No se borra nada: si vuelves a Curso, todo sigue ahí.",
};

function GoalCard() {
  const { cert, bump, notify } = useStore();
  const { busy, error, run } = useAction();
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [examDate, setExamDate] = useState("");
  const [goal, setGoal] = useState(90);
  const [target, setTarget] = useState(80);
  const [questions, setQuestions] = useState("");
  const [minutes, setMinutes] = useState("");
  const [kind, setKind] = useState<ProjectKind>("certificacion");

  useEffect(() => {
    if (!cert) return;
    setCode(cert.code);
    setName(cert.name);
    setKind(cert.kind);
    setExamDate(cert.exam_date ?? "");
    setGoal(cert.daily_goal_minutes);
    setTarget(cert.target_score);
    setQuestions(cert.exam_questions?.toString() ?? "");
    setMinutes(cert.exam_minutes?.toString() ?? "");
  }, [cert]);

  if (!cert) return null;
  const info = PROJECT_KINDS[kind];
  return (
    <div className="card stack">
      <div className="card-head">
        <h2>Proyecto y meta</h2>
      </div>
      <div className="row">
        <label className="field">Nombre del proyecto<input maxLength={60} value={code} onChange={(e) => setCode(e.target.value)} /></label>
        <label className="field">{info.nameLabel}<input maxLength={120} value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label className="field">
          Tipo de proyecto
          <select value={kind} onChange={(e) => setKind(e.target.value as ProjectKind)}>
            {KIND_ORDER.map((k) => <option key={k} value={k}>{PROJECT_KINDS[k].label}</option>)}
          </select>
        </label>
      </div>
      {kind !== cert.kind && <div className="note">{KIND_CHANGE[kind]}</div>}
      <div className="row">
        <label className="field">{info.dateLabel}<input type="date" value={examDate} onChange={(e) => setExamDate(e.target.value)} /></label>
        <label className="field">Meta diaria (minutos)<input type="number" min={0} value={goal} onChange={(e) => setGoal(Number(e.target.value))} /></label>
        {kind === "certificacion" && <label className="field">Puntaje objetivo en simulacros (%)<input type="number" min={1} max={100} value={target} onChange={(e) => setTarget(Number(e.target.value))} /></label>}
      </div>
      {kind === "certificacion" && <div className="row">
        <label className="field pair">Preguntas del examen real<input type="number" min={1} value={questions} onChange={(e) => setQuestions(e.target.value)} /></label>
        <label className="field pair">Minutos del examen real<input type="number" min={1} value={minutes} onChange={(e) => setMinutes(e.target.value)} /></label>
      </div>}
      <ErrorBox error={error} />
      <div className="row">
        <button
          className="primary"
          disabled={busy || !code.trim()}
          onClick={() =>
            run(async () => {
              await api.updateProject(cert.id, {
                code,
                name,
                kind,
                exam_date: examDate || null,
                daily_goal_minutes: goal,
                target_score: target,
                exam_questions: questions ? Number(questions) : null,
                exam_minutes: minutes ? Number(minutes) : null,
              });
              bump();
              notify("Cambios guardados");
            })
          }
        >
          {busy ? "Guardando…" : "Guardar cambios"}
        </button>
      </div>
    </div>
  );
}

function DomainRow({ d }: { d: Domain }) {
  const { cert, bump, notify } = useStore();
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
                    {Boolean(cert?.lessons_total) && <p>Si tenía lecciones de cuando el proyecto era un curso, se borran con él.</p>}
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
        {cert.domains.length > 0 && <span className={`badge ${Math.abs(sum - 100) < 0.05 ? "good" : "warn"}`}>
          {Math.abs(sum - 100) < 0.05 ? "✓" : "▲"} Los pesos suman {sum} %
        </span>}
      </div>
      <p className="small muted" style={{ margin: 0 }}>
        Las áreas que evalúa {cert.code}, con su peso en la nota. Son las que salen en el desglose de los exámenes y al registrar
        sesiones y preguntas. El peso se usa para la confianza ponderada.
      </p>
      <div className="stack" style={{ gap: 8 }}>
        {cert.domains.length === 0 ? (
          <div className="empty">Este proyecto aún no tiene dominios. Copia los de la guía oficial del examen y agrégalos abajo.</div>
        ) : (
          <div className="domain-row domain-head small muted">
            <span>Código</span>
            <span>Nombre</span>
            <span>Peso</span>
            <span />
          </div>
        )}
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
        Las fechas que te cambian el plan: fin del acceso a un curso, vencimiento de un voucher, fin de la práctica…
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
        <label className="field" style={{ flex: 2 }}>Qué pasa<input placeholder="Ej.: Termina el acceso al curso" value={label} onChange={(e) => setLabel(e.target.value)} /></label>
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

type Backup = { exported_at?: string; certifications?: unknown[]; study_sessions?: unknown[]; exams?: unknown[]; mistakes?: unknown[]; lessons?: unknown[] };

function BackupCard() {
  const { bump, notify } = useStore();
  const confirm = useConfirm();
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="card stack">
      <h2>Respaldo</h2>
      <p className="small muted" style={{ margin: 0 }}>
        Descarga todos tus proyectos en un JSON. Sirve como copia de seguridad y para pasar tus datos a la versión en la nube.
      </p>
      <div className="row">
        <button className="primary" onClick={() => (window.location.href = "/api/data/export")}>
          Descargar respaldo
        </button>
        <label style={{ maxWidth: "100%" }}>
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
                        {plural(count(payload.certifications), "proyecto", "proyectos")}:{" "}
                        {plural(count(payload.study_sessions), "sesión", "sesiones")}, {plural(count(payload.exams), "examen", "exámenes")},{" "}
                        {plural(count(payload.mistakes), "pregunta", "preguntas")} y {plural(count(payload.lessons), "lección", "lecciones")}.
                      </p>
                      <p>Todo lo que tienes ahora, en todos los proyectos, se borra y se cambia por eso. Si no tienes un respaldo reciente, descárgalo antes.</p>
                    </>
                  ),
                  confirmLabel: "Reemplazar datos",
                  danger: true,
                });
                if (!ok) return;
                const res = await api.importData(payload);
                setError(null);
                setMsg(
                  `Restaurado: ${plural(res.imported.study_sessions, "sesión", "sesiones")}, ${plural(res.imported.exams, "examen", "exámenes")}, ${plural(res.imported.mistakes, "pregunta", "preguntas")} y ${plural(res.imported.lessons, "lección", "lecciones")}.`,
                );
                notify("Respaldo restaurado");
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

export function Settings({ tab = "general" }: { tab?: "general" | "herramientas" }) {
  const { cert } = useStore();
  return (
    <div className="stack" style={{ gap: 16 }}>
      <div className="page-head settings-head">
        <div>
          <h1>Ajustes</h1>
          <p className="muted">Lo que configuras de {cert?.code}. El respaldo incluye todos los proyectos.</p>
        </div>
      </div>
      <nav className="tabs" aria-label="Ajustes">
        <NavLink to="/ajustes" end>General</NavLink>
        <NavLink to="/ajustes/herramientas">Herramientas</NavLink>
      </nav>
      {tab === "herramientas" ? (
        <Tools />
      ) : (
        <>
          <GoalCard />
          {cert?.kind === "certificacion" && <DomainsCard />}
          <DeadlinesCard />
          <BackupCard />
        </>
      )}
    </div>
  );
}
