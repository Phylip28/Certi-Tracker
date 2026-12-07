import { useState } from "react";
import { api } from "../api";
import { useStore } from "../store";

export type BreakdownRow = { domain_id: number; correct: string; total: string };

/**
 * Desglose por dominio de un examen. Arranca con los dominios de la certificación;
 * se pueden quitar filas (solo de este examen) y agregar otros dominios o crear uno nuevo.
 */
export function DomainBreakdown({ rows, onChange }: { rows: BreakdownRow[]; onChange: (rows: BreakdownRow[]) => void }) {
  const { cert, bump } = useStore();
  const domains = cert?.domains ?? [];
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [error, setError] = useState<string | null>(null);

  const visible = rows.filter((r) => domains.some((d) => d.id === r.domain_id));
  const available = domains.filter((d) => !rows.some((r) => r.domain_id === d.id));
  const sumTotal = visible.reduce((a, r) => a + (Number(r.total) || 0), 0);

  const setRow = (id: number, patch: Partial<BreakdownRow>) =>
    onChange(rows.map((r) => (r.domain_id === id ? { ...r, ...patch } : r)));

  async function createDomain() {
    try {
      const d = await api.createDomain({ name: newName, weight: 0 });
      onChange([...rows, { domain_id: d.id, correct: "", total: "" }]);
      setNewName("");
      setCreating(false);
      setError(null);
      bump();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <div className="stack" style={{ gap: 8, marginTop: 8 }}>
      {visible.length === 0 ? (
        <div className="empty" style={{ padding: 10 }}>Sin dominios en este desglose.</div>
      ) : (
        <div className="breakdown">
          <div className="breakdown-head">
            <span>Dominio</span>
            <span>Correctas</span>
            <span>De</span>
            <span />
          </div>
          {visible.map((r) => {
            const d = domains.find((x) => x.id === r.domain_id)!;
            return (
              <div className="breakdown-row" key={r.domain_id}>
                <span className="breakdown-name" title={`${d.code} · ${d.name}`}>
                  <strong>{d.code}</strong> {d.name}
                </span>
                {(["correct", "total"] as const).map((k) => (
                  <input
                    key={k}
                    type="number"
                    min={0}
                    aria-label={`${k === "correct" ? "Correctas" : "Total"} en ${d.name}`}
                    value={r[k]}
                    onChange={(e) => setRow(r.domain_id, { [k]: e.target.value })}
                  />
                ))}
                <button
                  className="ghost"
                  title="Quitar de este desglose"
                  aria-label={`Quitar ${d.name}`}
                  onClick={() => onChange(rows.filter((x) => x.domain_id !== r.domain_id))}
                >
                  ✕
                </button>
              </div>
            );
          })}
          <div className="small muted" style={{ textAlign: "right" }}>Total del desglose: {sumTotal} preguntas</div>
        </div>
      )}

      {creating ? (
        <div className="row">
          <input
            autoFocus
            style={{ flex: 1, minWidth: 180 }}
            placeholder="Nombre del dominio nuevo"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && newName.trim() && createDomain()}
          />
          <button className="primary" disabled={!newName.trim()} onClick={createDomain}>Crear</button>
          <button className="ghost" onClick={() => setCreating(false)}>Cancelar</button>
        </div>
      ) : (
        <div className="row">
          {available.length > 0 && (
            <select
              style={{ flex: 1, minWidth: 180, maxWidth: 360 }}
              value=""
              onChange={(e) => e.target.value && onChange([...rows, { domain_id: Number(e.target.value), correct: "", total: "" }])}
            >
              <option value="">+ Agregar un dominio…</option>
              {available.map((d) => (
                <option key={d.id} value={d.id}>{d.code} · {d.name}</option>
              ))}
            </select>
          )}
          <button className="soft" onClick={() => setCreating(true)}>+ Crear dominio</button>
        </div>
      )}
      {creating && (
        <div className="small muted">Se agrega a la certificación con peso 0 %. Su peso se ajusta en Ajustes → Dominios.</div>
      )}
      {error && <div className="error">{error}</div>}
    </div>
  );
}
