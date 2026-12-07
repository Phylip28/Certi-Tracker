import { useRef, useState } from "react";
import { api, type Kind, type Tool, type ToolInput } from "../api";
import { ErrorBox, KindBadge, KindSelect } from "../components/common";
import { fileToSquareDataUrl, ToolImage } from "../components/ToolImage";
import { useConfirm, useDirty, useDiscardGuard } from "../components/ConfirmDialog";
import { daysLabel, fmtDate, fmtMinutes, todayISO } from "../format";
import { useAction, useStore } from "../store";

const EMPTY: ToolInput = {
  name: "",
  purpose: "",
  phase: "",
  default_kind: "teoria",
  url: null,
  image: null,
  expires_on: null,
  is_active: true,
};

function ToolForm({ initial, onDone }: { initial?: Tool; onDone: () => void }) {
  const { bump, notify } = useStore();
  const { busy, error, setError, run } = useAction();
  const [t, setT] = useState<ToolInput>(initial ? { ...initial } : EMPTY);
  const fileRef = useRef<HTMLInputElement>(null);
  const set = (patch: Partial<ToolInput>) => setT((x) => ({ ...x, ...patch }));
  const discard = useDiscardGuard();
  const dirty = useDirty(t);

  async function save() {
    await run(async () => {
      const body = { ...t, url: t.url || null, expires_on: t.expires_on || null };
      if (initial) await api.updateTool(initial.id, body);
      else await api.createTool(body);
      bump();
      notify(initial ? "Herramienta actualizada" : "Herramienta creada");
      onDone();
    });
  }

  return (
    <div className="card stack">
      <h2>{initial ? `Editar ${initial.name}` : "Nueva herramienta"}</h2>
      <div className="row" style={{ alignItems: "flex-start", gap: 18 }}>
        <div className="stack" style={{ alignItems: "center", gap: 6 }}>
          <div className="img-drop" onClick={() => fileRef.current?.click()} title="Subir imagen" aria-hidden>
            <ToolImage tool={t} size={96} />
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            hidden
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              try {
                set({ image: await fileToSquareDataUrl(file) });
              } catch (err) {
                setError((err as Error).message);
              }
            }}
          />
          {t.image ? (
            <button className="ghost small" onClick={() => set({ image: null })}>Quitar imagen</button>
          ) : (
            <button className="ghost small" onClick={() => fileRef.current?.click()}>Subir imagen</button>
          )}
        </div>
        <div className="stack" style={{ flex: 1, minWidth: 260 }}>
          <div className="row">
            <label className="field" style={{ flex: 2 }}>Nombre<input value={t.name} onChange={(e) => set({ name: e.target.value })} /></label>
            <label className="field">Tipo por defecto<KindSelect value={t.default_kind} onChange={(v) => set({ default_kind: (v || "teoria") as Kind })} /></label>
          </div>
          <label className="field">
            Para qué la usas
            <input value={t.purpose} onChange={(e) => set({ purpose: e.target.value })} placeholder="Una línea" />
          </label>
          <div className="row">
            <label className="field">Fase<input placeholder="Diciembre" value={t.phase} onChange={(e) => set({ phase: e.target.value })} /></label>
            <label className="field" style={{ flex: 2 }}>Enlace<input placeholder="https://…" value={t.url ?? ""} onChange={(e) => set({ url: e.target.value })} /></label>
            <label className="field">Vence el<input type="date" value={t.expires_on ?? ""} onChange={(e) => set({ expires_on: e.target.value || null })} /></label>
          </div>
          <label className="check">
            <input type="checkbox" checked={t.is_active} onChange={(e) => set({ is_active: e.target.checked })} />
            Activa (aparece al elegir herramienta)
          </label>
        </div>
      </div>
      <ErrorBox error={error} />
      <div className="row">
        <button className="primary" disabled={!t.name.trim() || busy} onClick={save}>{busy ? "Guardando…" : "Guardar"}</button>
        <button className="ghost" onClick={() => discard(dirty, onDone)}>Cancelar</button>
      </div>
    </div>
  );
}

function daysUntil(iso: string): number {
  const [y, m, d] = iso.split("-").map(Number);
  const [ty, tm, td] = todayISO().split("-").map(Number);
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(ty, tm - 1, td)) / 86400000);
}

export function Tools() {
  const { tools, bump, notify } = useStore();
  const del = useAction();
  const confirm = useConfirm();
  const [form, setForm] = useState<"new" | Tool | null>(null);

  return (
    <div className="stack" style={{ gap: 16 }}>
      <div className="page-head">
        <div>
          <h1>Herramientas</h1>
          <p className="muted">Los cursos, simulacros y laboratorios con los que estudias. Abre una para editarla o cambiarle la imagen.</p>
        </div>
        {!form && <button className="primary" onClick={() => setForm("new")}>+ Nueva</button>}
      </div>

      {form && <ToolForm key={form === "new" ? "new" : form.id} initial={form === "new" ? undefined : form} onDone={() => setForm(null)} />}

      <ErrorBox error={del.error} />
      <div className="tool-grid">
        {tools.map((t) => {
          const left = t.expires_on ? daysUntil(t.expires_on) : null;
          return (
            <div className="card tool-card" key={t.id} style={{ opacity: t.is_active ? 1 : 0.55 }}>
              <div className="tool-actions">
                {t.url && (
                  <a className="ghost small" href={t.url} target="_blank" rel="noreferrer" style={{ padding: "4px 8px" }}>Abrir ↗</a>
                )}
                <button
                  className="ghost danger small"
                  aria-label={`Borrar ${t.name}`}
                  onClick={async () => {
                    const ok = await confirm({
                      title: `¿Borrar «${t.name}»?`,
                      body: (
                        <p>
                          Las sesiones que la usaban ({fmtMinutes(t.minutes)}) se conservan, pero quedan sin herramienta. Si solo
                          ya no la usas, puedes marcarla como inactiva.
                        </p>
                      ),
                      confirmLabel: "Borrar herramienta",
                      danger: true,
                    });
                    if (!ok) return;
                    if (await del.run(() => api.deleteTool(t.id))) {
                      if (form !== "new" && form?.id === t.id) setForm(null);
                      bump();
                      notify("Herramienta borrada");
                    }
                  }}
                >
                  Borrar
                </button>
              </div>
              <button
                className="tool-open"
                title={t.purpose || undefined}
                aria-label={`Editar ${t.name}${t.is_active ? "" : " (inactiva)"}`}
                onClick={() => {
                  setForm(t);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
              >
                <ToolImage tool={t} />
                <span style={{ fontWeight: 600, marginTop: 4 }}>{t.name}</span>
              </button>
              <KindBadge kind={t.default_kind} />
              <div className="tool-meta num">
                {fmtMinutes(t.minutes)}
                {t.phase && ` · ${t.phase}`}
              </div>
              {left != null && left <= 30 && (
                <span className={`badge ${left < 0 ? "bad" : left <= 7 ? "warn" : ""}`}>
                  {left < 0 ? "Venció" : `Vence ${daysLabel(left)}`} · {fmtDate(t.expires_on!, { day: "numeric", month: "short" })}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
