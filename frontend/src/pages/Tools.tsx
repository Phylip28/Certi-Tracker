import { useState } from "react";
import { api, type Tool, type ToolInput, type Kind } from "../api";
import { ErrorBox, KindBadge, KindSelect } from "../components/common";
import { daysLabel, fmtDate, fmtMinutes, todayISO } from "../format";
import { useStore } from "../store";

const EMPTY: ToolInput = { name: "", purpose: "", phase: "", default_kind: "teoria", url: null, expires_on: null, is_active: true };

function ToolForm({ initial, onDone }: { initial?: Tool; onDone: () => void }) {
  const { bump } = useStore();
  const [t, setT] = useState<ToolInput>(initial ? { ...initial } : EMPTY);
  const [error, setError] = useState<string | null>(null);
  const set = (patch: Partial<ToolInput>) => setT((x) => ({ ...x, ...patch }));

  async function save() {
    try {
      const body = { ...t, url: t.url || null, expires_on: t.expires_on || null };
      if (initial) await api.updateTool(initial.id, body);
      else await api.createTool(body);
      bump();
      onDone();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <div className="card stack">
      <h2>{initial ? `Editar ${initial.name}` : "Nueva herramienta"}</h2>
      <div className="row">
        <label className="field" style={{ flex: 2 }}>Nombre<input value={t.name} onChange={(e) => set({ name: e.target.value })} /></label>
        <label className="field">Fase<input placeholder="Fase 1 · Diciembre" value={t.phase} onChange={(e) => set({ phase: e.target.value })} /></label>
        <label className="field">Tipo por defecto<KindSelect value={t.default_kind} onChange={(v) => set({ default_kind: (v || "teoria") as Kind })} /></label>
      </div>
      <label className="field">Propósito<textarea value={t.purpose} onChange={(e) => set({ purpose: e.target.value })} /></label>
      <div className="row">
        <label className="field" style={{ flex: 2 }}>Enlace<input placeholder="https://…" value={t.url ?? ""} onChange={(e) => set({ url: e.target.value })} /></label>
        <label className="field">Vence el<input type="date" value={t.expires_on ?? ""} onChange={(e) => set({ expires_on: e.target.value || null })} /></label>
        <label className="check" style={{ alignSelf: "flex-end", paddingBottom: 8 }}>
          <input type="checkbox" checked={t.is_active} onChange={(e) => set({ is_active: e.target.checked })} />
          Activa
        </label>
      </div>
      <ErrorBox error={error} />
      <div className="row">
        <button className="primary" disabled={!t.name} onClick={save}>Guardar</button>
        <button onClick={onDone}>Cancelar</button>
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
  const { tools, bump } = useStore();
  const [form, setForm] = useState<"new" | Tool | null>(null);

  return (
    <div className="stack" style={{ gap: 16 }}>
      <div className="page-head">
        <div>
          <h1>Herramientas</h1>
          <p className="muted">Qué usas, para qué y hasta cuándo. Al elegirla en una sesión, define si cuenta como teoría, práctica o evaluación.</p>
        </div>
        {!form && <button className="primary" onClick={() => setForm("new")}>+ Nueva herramienta</button>}
      </div>

      {form && <ToolForm key={form === "new" ? "new" : form.id} initial={form === "new" ? undefined : form} onDone={() => setForm(null)} />}

      <div className="grid cols-2">
        {tools.map((t) => {
          const left = t.expires_on ? daysUntil(t.expires_on) : null;
          return (
            <div className="card stack" key={t.id} style={{ gap: 8, opacity: t.is_active ? 1 : 0.6 }}>
              <div className="row spread">
                <h3>
                  {t.url ? <a href={t.url} target="_blank" rel="noreferrer">{t.name}</a> : t.name}
                </h3>
                <KindBadge kind={t.default_kind} />
              </div>
              <div className="small muted">{t.phase || "Sin fase"}{!t.is_active && " · Inactiva"}</div>
              <div>{t.purpose || <span className="muted">Sin propósito definido</span>}</div>
              <div className="row spread small">
                <span className="muted">
                  Tiempo registrado: <strong className="num" style={{ color: "var(--text)" }}>{fmtMinutes(t.minutes)}</strong>
                  {t.expires_on && (
                    <>
                      {" · "}
                      {left! < 0 ? "Venció" : "Vence"} {fmtDate(t.expires_on, { day: "numeric", month: "short", year: "numeric" })}
                      {left! >= 0 && ` (${daysLabel(left!)})`}
                    </>
                  )}
                </span>
                <span>
                  <button className="ghost" onClick={() => setForm(t)}>Editar</button>
                  <button
                    className="ghost danger"
                    onClick={async () => {
                      if (confirm(`¿Borrar «${t.name}»? Las sesiones que la usaban se conservan, sin herramienta.`)) {
                        await api.deleteTool(t.id);
                        bump();
                      }
                    }}
                  >
                    Borrar
                  </button>
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
