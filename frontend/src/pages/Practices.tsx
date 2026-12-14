import { useEffect, useRef, useState } from "react";
import { api, PRACTICE_STATUS, type Practice, type PracticeInput, type PracticeStatus } from "../api";
import { DomainSelect, ErrorBox, useNames } from "../components/common";
import { useConfirm, useDirty, useDiscardGuard } from "../components/ConfirmDialog";
import { plural } from "../format";
import { useAction, useLoad, useStore } from "../store";

/** Orden de la lista: primero lo que tienes entre manos. */
const GROUPS: PracticeStatus[] = ["en_curso", "pendiente", "hecha"];

/** El siguiente paso de cada estado, a un clic. */
const STEP: Record<PracticeStatus, { to: PracticeStatus; label: string; done: string }> = {
  pendiente: { to: "en_curso", label: "Empezar", done: "Práctica en curso" },
  en_curso: { to: "hecha", label: "Marcar hecha", done: "Práctica hecha" },
  hecha: { to: "en_curso", label: "Retomar", done: "Práctica en curso" },
};

function PracticeForm({ initial, onClose }: { initial?: Practice; onClose: () => void }) {
  const { bump, notify } = useStore();
  const { busy, error, run } = useAction();
  const discard = useDiscardGuard();
  const [f, setF] = useState<PracticeInput>({
    title: initial?.title ?? "",
    status: initial?.status ?? "pendiente",
    domain_id: initial?.domain_id ?? null,
    url: initial?.url ?? "",
    notes: initial?.notes ?? "",
  });
  const dirty = useDirty(f);
  const set = (patch: Partial<PracticeInput>) => setF((x) => ({ ...x, ...patch }));
  return (
    <form
      className={initial ? "stack practice-edit" : "card stack"}
      onSubmit={(e) => {
        e.preventDefault();
        run(async () => {
          await (initial ? api.updatePractice(initial.id, f) : api.createPractice(f));
          bump();
          notify(initial ? "Cambios guardados" : "Práctica agregada");
          onClose();
        });
      }}
    >
      {!initial && <h2>Nueva práctica</h2>}
      <div className="row">
        <label className="field" style={{ flex: 2 }}>Qué vas a construir<input autoFocus required maxLength={200} placeholder="Ej.: un chatbot que use herramientas" value={f.title} onChange={(e) => set({ title: e.target.value })} /></label>
        <label className="field">
          Estado
          <select value={f.status} onChange={(e) => set({ status: e.target.value as PracticeStatus })}>
            {(Object.keys(PRACTICE_STATUS) as PracticeStatus[]).map((s) => <option key={s} value={s}>{PRACTICE_STATUS[s].one}</option>)}
          </select>
        </label>
      </div>
      <div className="row">
        <label className="field" style={{ flex: 2 }}>Enlace (opcional)<input inputMode="url" maxLength={490} placeholder="github.com/tu-usuario/repositorio" value={f.url ?? ""} onChange={(e) => set({ url: e.target.value })} /></label>
        <label className="field">Módulo<DomainSelect value={f.domain_id} onChange={(domain_id) => set({ domain_id })} /></label>
      </div>
      <label className="field">Notas (opcional)<textarea value={f.notes} onChange={(e) => set({ notes: e.target.value })} /></label>
      <ErrorBox error={error} />
      <div className="row">
        <button type="submit" className="primary" disabled={busy || !f.title.trim()}>{busy ? "Guardando…" : initial ? "Guardar cambios" : "Agregar práctica"}</button>
        <button type="button" className="ghost" onClick={() => discard(dirty, onClose)}>Cancelar</button>
      </div>
    </form>
  );
}

/** «https://github.com/yo/bot» → «github.com/yo/bot» */
const shortUrl = (url: string) => url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");

/** Ejercicios y proyectos del curso, agrupados por estado. */
export function Practices() {
  const { bump, notify } = useStore();
  const { data, error: loadError } = useLoad(api.practices);
  const { busy, error, run } = useAction();
  const confirm = useConfirm();
  const names = useNames();
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<number | null>(null);
  // Al cambiar de estado la fila pasa a otro grupo: el foco se va con ella.
  const moved = useRef<number | null>(null);
  useEffect(() => {
    if (moved.current == null) return;
    document.getElementById(`paso-${moved.current}`)?.focus();
    moved.current = null;
  }, [data]);

  if (loadError) return <ErrorBox error={loadError} />;
  if (!data) return <div className="empty">Cargando…</div>;

  async function remove(p: Practice) {
    const ok = await confirm({
      title: "¿Borrar esta práctica?",
      body: <p><strong>{p.title}</strong> se borra con sus notas.{p.url ? " Lo que tengas en el enlace no cambia." : ""}</p>,
      confirmLabel: "Borrar práctica",
      danger: true,
    });
    if (!ok) return;
    run(async () => {
      await api.deletePractice(p.id);
      bump();
      notify("Práctica borrada");
    });
  }

  return (
    <div className="stack" style={{ gap: 16 }}>
      <div className="page-head" style={{ marginBottom: 4 }}>
        <div>
          <h1>Prácticas</h1>
          <p className="muted">Los ejercicios y proyectos con los que aplicas el curso, con el enlace a donde están.</p>
        </div>
        {!creating && <button className="primary" onClick={() => setCreating(true)}>+ Nueva práctica</button>}
      </div>
      {creating && <PracticeForm onClose={() => setCreating(false)} />}
      <ErrorBox error={error} />
      {data.length === 0 && !creating && (
        <div className="card empty">Aún no hay prácticas. Agrega el primer ejercicio del curso o un proyecto propio.</div>
      )}
      {GROUPS.map((status) => {
        const items = data.filter((p) => p.status === status);
        if (!items.length) return null;
        return (
          <section className="card" key={status} aria-labelledby={`grupo-${status}`}>
            <div className="card-head" style={{ marginBottom: 4 }}>
              <h2 id={`grupo-${status}`}>{PRACTICE_STATUS[status].many}</h2>
              <span className="small muted">{plural(items.length, "práctica", "prácticas")}</span>
            </div>
            {items.map((p) =>
              editing === p.id ? (
                <PracticeForm key={p.id} initial={p} onClose={() => setEditing(null)} />
              ) : (
                <div className="practice-row" key={p.id}>
                  <div>
                    <div className="practice-title">{p.title}</div>
                    {p.domain_id != null && <div className="small muted">{names.domain(p.domain_id)}</div>}
                    {p.url && <a className="small" href={p.url} target="_blank" rel="noreferrer">{shortUrl(p.url)}</a>}
                    {p.notes && <p className="small pre">{p.notes}</p>}
                  </div>
                  <div className="row practice-actions">
                    <button
                      id={`paso-${p.id}`}
                      className={status === "hecha" ? "ghost" : "soft"}
                      aria-label={`${STEP[status].label}: ${p.title}`}
                      onClick={() =>
                        run(async () => {
                          await api.updatePractice(p.id, { status: STEP[status].to });
                          moved.current = p.id;
                          bump();
                          notify(STEP[status].done);
                        })
                      }
                    >
                      {STEP[status].label}
                    </button>
                    <button className="ghost" aria-label={`Editar ${p.title}`} onClick={() => setEditing(p.id)}>Editar</button>
                    <button className="ghost danger" aria-label={`Borrar ${p.title}`} disabled={busy} onClick={() => remove(p)}>Borrar</button>
                  </div>
                </div>
              ),
            )}
          </section>
        );
      })}
    </div>
  );
}
