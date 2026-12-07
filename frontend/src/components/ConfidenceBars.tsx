import type { Confidence } from "../api";
import { fmtPct } from "../format";

export function TargetBadge({ value, target }: { value: number | null; target: number }) {
  if (value == null) return <span className="badge">Sin datos</span>;
  if (value >= target) return <span className="badge good">✓ En meta</span>;
  if (value >= target - 0.1) return <span className="badge warn">▲ Cerca</span>;
  return <span className="badge bad">● Por reforzar</span>;
}

/** Confianza reciente por dominio: barra = reciente, punto = histórico, línea = meta. */
export function ConfidenceBars({ conf, showHistoric = true }: { conf: Confidence; showHistoric?: boolean }) {
  return (
    <div>
      {conf.domains.map((d) => (
        <div className="conf-row" key={d.domain_id}>
          <div>
            <div style={{ fontWeight: 600 }}>
              {d.code} · {d.name}
            </div>
            <div className="small muted">
              Peso {Math.round(d.weight * 100)} % · {d.attempts} {d.attempts === 1 ? "examen" : "exámenes"}
              {d.trend != null && (
                <>
                  {" · "}
                  {d.trend >= 0 ? "▲" : "▼"} {Math.abs(Math.round(d.trend * 100))} pts
                </>
              )}
            </div>
          </div>
          <div
            className="conf-track"
            title={`Reciente ${fmtPct(d.recent)} · Histórico ${fmtPct(d.historic)} · Meta ${fmtPct(conf.target)}`}
          >
            {d.recent != null && <div className="conf-fill" style={{ width: `${d.recent * 100}%` }} />}
            {showHistoric && d.historic != null && <div className="conf-hist" style={{ left: `${d.historic * 100}%` }} />}
            <div className="conf-target" style={{ left: `${conf.target * 100}%` }} />
          </div>
          <div className="num" style={{ textAlign: "right", fontWeight: 600 }}>
            {fmtPct(d.recent)}
          </div>
        </div>
      ))}
      <div className="legend" style={{ marginTop: 8 }}>
        <span>
          <i style={{ background: "var(--accent)" }} />
          Reciente (últimos 3, pesos 3-2-1)
        </span>
        {showHistoric && (
          <span>
            <i style={{ background: "var(--text-2)", borderRadius: "50%" }} />
            Promedio histórico
          </span>
        )}
        <span>
          <i style={{ background: "var(--text)", opacity: 0.55, width: 2 }} />
          Meta {fmtPct(conf.target)}
        </span>
      </div>
    </div>
  );
}
