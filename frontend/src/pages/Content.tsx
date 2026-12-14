import { useEffect, useRef, useState } from "react";
import { api, type Domain, type Lesson } from "../api";
import { ErrorBox } from "../components/common";
import { useConfirm, useDiscardGuard } from "../components/ConfirmDialog";
import { SyllabusField } from "../components/SyllabusField";
import { fmtPct, plural } from "../format";
import { useAction, useLoad, useStore } from "../store";
import { parseSyllabus } from "../syllabus";

function PasteForm({ onClose }: { onClose: () => void }) {
  const { bump, notify } = useStore();
  const { busy, error, setError, run } = useAction();
  const discard = useDiscardGuard();
  const [text, setText] = useState("");
  return (
    <form
      className="card stack"
      onSubmit={(e) => {
        e.preventDefault();
        const { modules, error } = parseSyllabus(text);
        if (error) return setError(error);
        run(async () => {
          const added = await api.addSyllabus(modules);
          bump();
          notify(
            added.modules || added.lessons
              ? `Agregado: ${plural(added.modules, "módulo", "módulos")} y ${plural(added.lessons, "lección", "lecciones")}`
              : "Todo eso ya estaba en el temario",
          );
          onClose();
        });
      }}
    >
      <h2>Pegar temario</h2>
      <p className="small muted" style={{ margin: 0 }}>
        Se suma a lo que ya tienes. Si un módulo existe, solo entran sus lecciones nuevas; lo que ya marcaste no cambia.
      </p>
      <SyllabusField label="Temario" autoFocus value={text} onChange={setText} />
      <ErrorBox error={error} />
      <div className="row">
        <button type="submit" className="primary" disabled={busy || !text.trim()}>{busy ? "Agregando…" : "Agregar al temario"}</button>
        <button type="button" className="ghost" onClick={() => discard(Boolean(text.trim()), onClose)}>Cancelar</button>
      </div>
    </form>
  );
}

const ICON = { up: "m6 15 6-6 6 6", down: "m6 9 6 6 6-6", remove: "M6 6l12 12M18 6 6 18" };

function IconButton({ id, icon, label, disabled, onClick }: { id?: string; icon: keyof typeof ICON; label: string; disabled?: boolean; onClick: () => void }) {
  return (
    // aria-disabled y no disabled: al llegar a un extremo, el foco no se pierde.
    <button id={id} type="button" className={`ghost icon-btn ${icon === "remove" ? "danger" : ""}`} aria-label={label} title={label} aria-disabled={disabled} onClick={() => !disabled && onClick()}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d={ICON[icon]} />
      </svg>
    </button>
  );
}

/** Nombre editable: se guarda con Enter o al salir. Vacío o con Esc, vuelve al anterior. */
function NameInput({ label, value, maxLength, onSave }: { label: string; value: string; maxLength: number; onSave: (v: string) => Promise<boolean> }) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  async function save() {
    const next = text.trim();
    if (!next || next === value) return setText(value);
    if (!(await onSave(next))) setText(value);
  }
  return (
    <input
      aria-label={label}
      maxLength={maxLength}
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={save}
      onKeyDown={(e) => {
        if (e.key === "Enter") save();
        if (e.key === "Escape") setText(value);
      }}
    />
  );
}

function AddInput({ label, button, maxLength, onAdd }: { label: string; button: string; maxLength: number; onAdd: (v: string) => Promise<boolean> }) {
  const [text, setText] = useState("");
  const { busy, run } = useAction();
  return (
    <form
      className="syllabus-edit"
      onSubmit={(e) => {
        e.preventDefault();
        if (text.trim()) run(async () => (await onAdd(text.trim())) && setText(""));
      }}
    >
      <input aria-label={label} placeholder={label} maxLength={maxLength} value={text} onChange={(e) => setText(e.target.value)} />
      <button type="submit" className="soft" aria-label={button} disabled={busy || !text.trim()}>Agregar</button>
    </form>
  );
}

/** Temario del curso: se marca lo visto y, con «Editar temario», se cambia lo que trae. */
export function Content() {
  const { cert, bump, notify } = useStore();
  const { data, error: loadError } = useLoad(api.lessons);
  const [error, setError] = useState<string | null>(null);
  const confirm = useConfirm();
  const [pasting, setPasting] = useState(false);
  const [editing, setEditing] = useState(false);
  const [toggled, setToggled] = useState<Record<number, boolean>>({});
  // Lo recién marcado se ve al instante; si la API falla, se deshace.
  const [marks, setMarks] = useState<Record<number, boolean>>({});
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  // Los módulos por los que se va pasando se quedan abiertos: no se cierran al terminarlos.
  const visited = useRef(new Set<number>());
  // Al reordenar, el elemento cambia de lugar en la página y el navegador suelta el foco.
  const refocus = useRef<string | null>(null);
  useEffect(() => {
    if (refocus.current && document.activeElement === document.body) document.getElementById(refocus.current)?.focus();
  }, [data, cert]);

  if (loadError) return <ErrorBox error={loadError} />;
  if (!data || !cert) return <div className="empty">Cargando…</div>;

  const isDone = (l: Lesson) => marks[l.id] ?? l.done_at != null;
  const modules = cert.domains.map((d) => ({ d, lessons: data.filter((l) => l.domain_id === d.id) }));
  const next = data.find((l) => !isDone(l));
  if (next) visited.current.add(next.domain_id);
  const done = data.filter(isDone).length;

  /** Los cambios van en fila: varios clics seguidos llegan a la API completos y en orden. */
  function change(fn: () => Promise<unknown>, message?: string): Promise<boolean> {
    setError(null);
    const result = queue.current.then(async () => {
      try {
        await fn();
        bump();
        if (message) notify(message);
        return true;
      } catch (e) {
        setError((e as Error).message);
        return false;
      }
    });
    queue.current = result;
    return result;
  }

  async function mark(l: Lesson, value: boolean) {
    setMarks((m) => ({ ...m, [l.id]: value }));
    const ok = await change(() => api.updateLesson(l.id, { done: value }));
    if (!ok) setMarks((m) => ({ ...m, [l.id]: !value }));
  }

  function move(buttonId: string, fn: () => Promise<unknown>) {
    refocus.current = buttonId;
    change(fn);
  }

  async function removeModule(d: Domain, lessons: Lesson[]) {
    const ok = await confirm({
      title: "¿Borrar este módulo?",
      body: (
        <>
          <p><strong>{d.name}</strong>{lessons.length ? ` se borra con ${lessons.length === 1 ? "su lección" : `sus ${lessons.length} lecciones`}.` : " no tiene lecciones."}</p>
          <p>Las sesiones y prácticas que lo usaban se conservan, pero quedan sin módulo.</p>
          {Boolean(cert?.exams_count) && <p>También sale de los desgloses de los exámenes que registraste cuando el proyecto era una certificación.</p>}
        </>
      ),
      confirmLabel: "Borrar módulo",
      danger: true,
    });
    if (ok) change(() => api.deleteDomain(d.id), "Módulo borrado");
  }

  async function removeLesson(l: Lesson) {
    const ok = await confirm({
      title: "¿Borrar esta lección?",
      body: <p><strong>{l.title}</strong> deja de contar en el avance del curso.</p>,
      confirmLabel: "Borrar lección",
      danger: true,
    });
    if (ok) change(() => api.deleteLesson(l.id), "Lección borrada");
  }

  return (
    <div className="stack" style={{ gap: 16 }}>
      <div className="page-head" style={{ marginBottom: 4 }}>
        <div>
          <h1>Contenido</h1>
          <p className="muted">Marca cada lección cuando la termines. De aquí sale el avance que ves en el inicio.</p>
        </div>
        {!pasting && (
          <div className="row">
            {(modules.length > 0 || editing) && (
              <button onClick={() => setEditing(!editing)}>{editing ? "Terminar edición" : "Editar temario"}</button>
            )}
            <button className={modules.length ? "soft" : "primary"} onClick={() => setPasting(true)}>Pegar temario</button>
          </div>
        )}
      </div>

      {pasting && <PasteForm onClose={() => setPasting(false)} />}
      <ErrorBox error={error} />

      {data.length > 0 && (
        <div className="card course-progress">
          <div className="row spread">
            <span>{done} de {plural(data.length, "lección vista", "lecciones vistas")}</span>
            <strong className="num">{fmtPct(done / data.length)}</strong>
          </div>
          <div className="progress" role="meter" aria-label="Avance del curso" aria-valuemin={0} aria-valuemax={data.length} aria-valuenow={done}>
            <span style={{ width: `${(done / data.length) * 100}%` }} />
          </div>
        </div>
      )}

      {modules.length === 0 && !pasting && !editing && (
        <div className="card empty">
          <p style={{ margin: "0 auto 14px" }}>Este curso aún no tiene temario. Copia el índice de la página del curso y pégalo: los módulos y las lecciones se arman solos.</p>
          <button className="soft" onClick={() => setEditing(true)}>Escribirlo a mano</button>
        </div>
      )}

      {(modules.length > 0 || editing) && (
        <div className="card module-list">
          {modules.map(({ d, lessons }, i) => {
            const open = toggled[d.id] ?? (visited.current.has(d.id) || modules.length === 1);
            const seen = lessons.filter(isDone).length;
            const full = lessons.length > 0 && seen === lessons.length;
            const listId = `modulo-${d.id}`;
            return (
              <section className="module" key={d.id} aria-label={d.name}>
                <button className="module-toggle" aria-expanded={open} aria-controls={open ? listId : undefined} onClick={() => setToggled({ ...toggled, [d.id]: !open })}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d="m9 6 6 6-6 6" />
                  </svg>
                  <span className="module-name">{d.name}</span>
                  <span className={`module-count num ${full ? "done" : ""}`}>
                    {full ? "✓ Completo" : lessons.length ? `${seen} de ${lessons.length}` : "Sin lecciones"}
                  </span>
                </button>
                {open && (
                  <div id={listId}>
                    {editing && (
                      <div className="syllabus-edit title">
                        <NameInput label={`Nombre del módulo ${d.name}`} maxLength={120} value={d.name} onSave={(name) => change(() => api.updateDomain(d.id, { name, weight: d.weight }), "Cambios guardados")} />
                        <IconButton id={`m-up-${d.id}`} icon="up" label={`Subir el módulo ${d.name}`} disabled={i === 0} onClick={() => move(`m-up-${d.id}`, () => api.moveDomain(d.id, -1))} />
                        <IconButton id={`m-down-${d.id}`} icon="down" label={`Bajar el módulo ${d.name}`} disabled={i === modules.length - 1} onClick={() => move(`m-down-${d.id}`, () => api.moveDomain(d.id, 1))} />
                        <IconButton icon="remove" label={`Borrar el módulo ${d.name}`} onClick={() => removeModule(d, lessons)} />
                      </div>
                    )}
                    <ul className="lessons">
                      {lessons.map((l, j) => (
                        <li key={l.id}>
                          {editing ? (
                            <div className="syllabus-edit">
                              <NameInput label={`Nombre de la lección ${l.title}`} maxLength={200} value={l.title} onSave={(title) => change(() => api.updateLesson(l.id, { title }), "Cambios guardados")} />
                              <IconButton id={`l-up-${l.id}`} icon="up" label={`Subir ${l.title}`} disabled={j === 0} onClick={() => move(`l-up-${l.id}`, () => api.moveLesson(l.id, -1))} />
                              <IconButton id={`l-down-${l.id}`} icon="down" label={`Bajar ${l.title}`} disabled={j === lessons.length - 1} onClick={() => move(`l-down-${l.id}`, () => api.moveLesson(l.id, 1))} />
                              <IconButton icon="remove" label={`Borrar ${l.title}`} onClick={() => removeLesson(l)} />
                            </div>
                          ) : (
                            <label className={`lesson ${isDone(l) ? "done" : ""} ${l === next ? "next" : ""}`}>
                              <input type="checkbox" checked={isDone(l)} onChange={(e) => mark(l, e.target.checked)} />
                              <span>{l.title}</span>
                              {l === next && <span className="badge">Sigue esta</span>}
                            </label>
                          )}
                        </li>
                      ))}
                      {!editing && lessons.length === 0 && <li className="empty">Agrega sus lecciones con «Editar temario».</li>}
                      {editing && (
                        <li>
                          <AddInput label="Nueva lección" button={`Agregar lección a ${d.name}`} maxLength={200} onAdd={(title) => change(() => api.createLesson({ domain_id: d.id, title }))} />
                        </li>
                      )}
                    </ul>
                  </div>
                )}
              </section>
            );
          })}
          {editing && (
            <div className="module" style={{ padding: "8px 0" }}>
              <AddInput
                label="Nuevo módulo"
                button="Agregar módulo"
                maxLength={120}
                onAdd={(name) =>
                  change(async () => {
                    const d = await api.createDomain({ name, weight: 0 });
                    setToggled((t) => ({ ...t, [d.id]: true }));
                  })
                }
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
