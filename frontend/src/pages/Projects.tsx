import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { api, type DomainInput, type Project, type ProjectKind, type ProjectTemplate } from "../api";
import { ErrorBox } from "../components/common";
import { useConfirm, useDirty, useDiscardGuard } from "../components/ConfirmDialog";
import { ProjectKindPicker } from "../components/ProjectKindPicker";
import { SyllabusField } from "../components/SyllabusField";
import { daysLabel, fmtDate, fmtHours, fmtPct, plural } from "../format";
import { PROJECT_KINDS } from "../projectKinds";
import { useAction, useLoad, useStore } from "../store";
import { parseSyllabus } from "../syllabus";

/** «Redes 20 %», «Redes: 20%» o solo «Redes»: un tema por línea, con su peso si se sabe. */
function parseDomains(text: string): DomainInput[] {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const m = line.match(/^(.*\S)[\s:(–-]+(\d+(?:[.,]\d+)?)\s*%\s*\)?$/);
      if (!m) return { name: line, weight: 0 };
      return { name: m[1].replace(/[\s:(–-]+$/, ""), weight: Number(m[2].replace(",", ".")) / 100 };
    });
}

const domainsText = (ds: DomainInput[]) =>
  ds.map((d) => `${d.name} ${(d.weight * 100).toLocaleString("es-CO", { maximumFractionDigits: 1 })} %`).join("\n");

function domainsHint(ds: DomainInput[]): string {
  if (!ds.length) return "Uno por línea. Si sabes cuánto pesa cada uno en el examen, agrega el porcentaje. También los puedes agregar después, en Ajustes.";
  const sum = Math.round(ds.reduce((a, d) => a + d.weight, 0) * 1000) / 10;
  return `${plural(ds.length, "tema", "temas")}${sum ? `; los pesos suman ${sum.toLocaleString("es-CO")} %` : ", sin pesos"}.`;
}

function CreateForm({ onClose }: { onClose: () => void }) {
  const { projects, switchProject, notify } = useStore();
  const { data: templates } = useLoad(api.projectTemplates);
  const { busy, error, setError, run } = useAction();
  const navigate = useNavigate();
  const discard = useDiscardGuard();
  const [f, setF] = useState({ code: "", name: "", exam_date: "", domains: "", syllabus: "", copy_tools_from: "" });
  const [kind, setKind] = useState<ProjectKind>("certificacion");
  const info = PROJECT_KINDS[kind];
  const course = kind === "curso";
  const [template, setTemplate] = useState<ProjectTemplate | null>(null);
  const set = (patch: Partial<typeof f>) => setF((x) => ({ ...x, ...patch }));
  const domains = parseDomains(f.domains);
  const dirty = Boolean(f.code.trim() || f.name.trim() || f.exam_date || f.domains.trim() || f.syllabus.trim());

  /** Rellena lo que esté vacío o venga de la plantilla anterior; lo que escribió el usuario se respeta. */
  function pickTemplate(next: ProjectTemplate | null) {
    const fill = (current: string, from: (t: ProjectTemplate) => string) =>
      !current.trim() || (template && current === from(template)) ? (next ? from(next) : "") : current;
    set({
      code: fill(f.code, (t) => t.code),
      name: fill(f.name, (t) => t.name),
      domains: fill(f.domains, (t) => domainsText(t.domains)),
    });
    setTemplate(next);
  }

  return (
    <form
      className="card stack"
      onSubmit={(e) => {
        e.preventDefault();
        // Solo cuenta lo del tipo elegido: lo escrito en el otro se queda ahí por si se vuelve.
        const syllabus = parseSyllabus(f.syllabus);
        if (course && syllabus.error) return setError(syllabus.error);
        const heavy = !course && domains.find((d) => d.weight > 1);
        if (heavy) return setError(`El peso de «${heavy.name}» no puede pasar de 100 %.`);
        run(async () => {
          const p = await api.createProject({
            code: f.code,
            name: f.name,
            kind,
            exam_date: f.exam_date || null,
            exam_questions: course ? null : (template?.exam_questions ?? null),
            exam_minutes: course ? null : (template?.exam_minutes ?? null),
            domains: course ? [] : domains,
            modules: course ? syllabus.modules : [],
            copy_tools_from: f.copy_tools_from ? Number(f.copy_tools_from) : null,
          });
          await switchProject(p.id);
          notify("Proyecto creado");
          navigate("/");
        });
      }}
    >
      <h2>Nuevo proyecto</h2>
      <ProjectKindPicker value={kind} onChange={setKind} />
      <div className="row">
        <label className="field" style={{ flex: 2 }}>Nombre del proyecto<input autoFocus required maxLength={60} placeholder="Como tú quieras llamarlo" value={f.code} onChange={(e) => set({ code: e.target.value })} /></label>
        <label className="field">{info.dateLabel} (opcional)<input type="date" value={f.exam_date} onChange={(e) => set({ exam_date: e.target.value })} /></label>
      </div>
      <div className="row">
        {!course && <label className="field">
          Plantilla (opcional)
          <select value={template?.code ?? ""} onChange={(e) => pickTemplate(templates?.find((t) => t.code === e.target.value) ?? null)}>
            <option value="">Sin plantilla</option>
            {[...new Set(templates?.map((t) => t.provider))].map((provider) => (
              <optgroup key={provider} label={provider}>
                {templates!.filter((t) => t.provider === provider).map((t) => <option key={t.code} value={t.code}>{t.name}</option>)}
              </optgroup>
            ))}
          </select>
        </label>}
        <label className="field">{info.nameLabel}<input maxLength={120} placeholder={info.namePlaceholder} value={f.name} onChange={(e) => set({ name: e.target.value })} /></label>
        {projects.length > 0 && (
          <label className="field">
            Herramientas
            <select value={f.copy_tools_from} onChange={(e) => set({ copy_tools_from: e.target.value })}>
              <option value="">Empezar sin herramientas</option>
              {projects.map((p) => <option key={p.id} value={p.id}>Copiar las de {p.code}</option>)}
            </select>
          </label>
        )}
      </div>
      {course ? (
        <SyllabusField label="Temario (opcional)" value={f.syllabus} onChange={(syllabus) => set({ syllabus })} />
      ) : (
        <>
          <label className="field">
            Temas o dominios (opcional)
            <textarea
              rows={Math.min(10, Math.max(4, domains.length + 1))}
              placeholder={"Comprensión oral 25 %\nLectura 25 %\nEscritura 50 %"}
              value={f.domains}
              onChange={(e) => set({ domains: e.target.value })}
            />
          </label>
          <p className="small muted" style={{ margin: 0 }}>{domainsHint(domains)}</p>
        </>
      )}
      <ErrorBox error={error} />
      <div className="row">
        <button type="submit" className="primary" disabled={busy || !f.code.trim()}>{busy ? "Creando…" : "Crear proyecto"}</button>
        <button type="button" className="ghost" onClick={() => discard(dirty, onClose)}>Cancelar</button>
      </div>
    </form>
  );
}

function EditForm({ p, onClose }: { p: Project; onClose: () => void }) {
  const { bump, notify } = useStore();
  const info = PROJECT_KINDS[p.kind];
  const { busy, error, run } = useAction();
  const discard = useDiscardGuard();
  const [f, setF] = useState({ code: p.code, name: p.name, exam_date: p.exam_date ?? "" });
  const dirty = useDirty(f);
  const set = (patch: Partial<typeof f>) => setF((x) => ({ ...x, ...patch }));
  return (
    <form
      className="stack project-edit"
      onSubmit={(e) => {
        e.preventDefault();
        run(async () => {
          await api.updateProject(p.id, { ...f, exam_date: f.exam_date || null });
          bump();
          notify("Cambios guardados");
          onClose();
        });
      }}
    >
      <div className="row">
        <label className="field" style={{ flex: 1.5 }}>Nombre del proyecto<input autoFocus required maxLength={60} value={f.code} onChange={(e) => set({ code: e.target.value })} /></label>
        <label className="field" style={{ flex: 1.5 }}>{info.nameLabel}<input maxLength={120} value={f.name} onChange={(e) => set({ name: e.target.value })} /></label>
        <label className="field">{info.dateLabel}<input type="date" value={f.exam_date} onChange={(e) => set({ exam_date: e.target.value })} /></label>
      </div>
      <ErrorBox error={error} />
      <div className="row">
        <button type="submit" className="primary" disabled={busy || !f.code.trim()}>{busy ? "Guardando…" : "Guardar cambios"}</button>
        <button type="button" className="ghost" onClick={() => discard(dirty, onClose)}>Cancelar</button>
      </div>
    </form>
  );
}

function ProjectRow({ p, onEdit }: { p: Project; onEdit: () => void }) {
  const { cert, projects, switchProject, bump, notify } = useStore();
  const { busy, error, run } = useAction();
  const confirm = useConfirm();
  const navigate = useNavigate();
  const current = p.id === cert?.id;
  const left = p.days_to_exam;
  const info = PROJECT_KINDS[p.kind];
  const course = p.kind === "curso";
  const progress = p.lessons_total ? p.lessons_done / p.lessons_total : null;
  // Al borrar se nombra todo lo que hay, también lo que este tipo de proyecto no muestra.
  const contents = [
    `${plural(p.sessions_count, "sesión", "sesiones")} (${fmtHours(p.minutes)} h)`,
    (!course || p.exams_count) && plural(p.exams_count, "examen", "exámenes"),
    (!course || p.questions_count) && plural(p.questions_count, "pregunta", "preguntas"),
    (course || p.lessons_total) && plural(p.lessons_total, "lección", "lecciones"),
    (course || p.practices_count) && plural(p.practices_count, "práctica", "prácticas"),
  ].filter(Boolean);

  async function remove() {
    const ok = await confirm({
      title: `¿Borrar el proyecto ${p.code}?`,
      body: (
        <>
          <p>
            Se borra todo lo que contiene: {contents.join(", ")}, y sus {info.group.many}, herramientas y fechas.
          </p>
          <p>Los demás proyectos no cambian. Si puedes necesitarlo, descarga antes un respaldo en Ajustes.</p>
        </>
      ),
      confirmLabel: "Borrar proyecto",
      danger: true,
    });
    if (!ok) return;
    await run(async () => {
      await api.deleteProject(p.id);
      bump();
      notify("Proyecto borrado");
    });
  }

  return (
    <>
      <div className="project-row">
        <div>
          <div className="row" style={{ gap: 8 }}>
            <h2>{p.code}</h2>
            <span className="badge">{info.label}</span>
            {current && <span className="badge good">✓ Abierto</span>}
          </div>
          {p.name && <div className="small muted">{p.name}</div>}
          <div className="small" style={{ marginTop: 6 }}>
            {left == null
              ? <span className="muted">{info.noDate}</span>
              : <>{fmtDate(p.exam_date!, { day: "numeric", month: "long", year: "numeric" })} <span className="muted">({left < 0 ? "ya pasó" : daysLabel(left)})</span></>}
          </div>
        </div>
        <div>
          <div className="small project-ready">
            <span className="muted">{course ? "Avance" : "Preparación"}</span>
            <span className="num">
              <strong>{fmtPct(course ? progress : p.readiness)}</strong>{" "}
              {!course && <span className="muted">de {p.target_score} %</span>}
            </span>
          </div>
          <div className="conf-track" aria-hidden>
            <div className="conf-fill" style={{ width: `${Math.min(1, (course ? progress : p.readiness) ?? 0) * 100}%` }} />
            {!course && <div className="conf-target" style={{ left: `${p.target_score}%` }} />}
          </div>
        </div>
        <div className="small num project-totals">
          <div><strong>{fmtHours(p.minutes)} h</strong> en {plural(p.sessions_count, "sesión", "sesiones")}</div>
          <div className="muted">
            {course
              ? `${plural(p.lessons_total, "lección", "lecciones")}, ${plural(p.practices_count, "práctica", "prácticas")}`
              : `${plural(p.exams_count, "examen", "exámenes")}, ${plural(p.questions_count, "pregunta", "preguntas")}`}
          </div>
        </div>
        <div className="row project-actions">
          {!current && (
            <button
              className="soft"
              aria-label={`Abrir ${p.code}`}
              onClick={async () => {
                if (await switchProject(p.id)) navigate("/");
              }}
            >
              Abrir
            </button>
          )}
          <button className="ghost" aria-label={`Editar ${p.code}`} onClick={onEdit}>Editar</button>
          {projects.length > 1 && (
            <button className="ghost danger" aria-label={`Borrar ${p.code}`} disabled={busy} onClick={remove}>Borrar</button>
          )}
        </div>
      </div>
      <ErrorBox error={error} />
    </>
  );
}

export function Projects() {
  const { projects } = useStore();
  const [params, setParams] = useSearchParams();
  const [editing, setEditing] = useState<number | null>(null);
  const creating = params.has("nuevo");

  return (
    <div className="stack" style={{ gap: 16 }}>
      <div className="page-head">
        <div>
          <h1>Proyectos</h1>
          <p className="muted">Uno por cada cosa que preparas: una certificación, un curso, un idioma. Cada proyecto tiene sus propios datos, y su tipo decide qué secciones ves.</p>
        </div>
        {!creating && <button className="primary" onClick={() => setParams("nuevo")}>+ Nuevo proyecto</button>}
      </div>
      {creating && <CreateForm onClose={() => setParams("", { replace: true })} />}
      <div className="card project-list">
        {projects.map((p) => (
          <div className="project-item" key={p.id}>
            {editing === p.id ? <EditForm p={p} onClose={() => setEditing(null)} /> : <ProjectRow p={p} onEdit={() => setEditing(p.id)} />}
          </div>
        ))}
      </div>
    </div>
  );
}
