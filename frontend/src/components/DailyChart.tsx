import { useMemo, useState } from "react";
import { useWidth } from "./useWidth";
import { KIND_LABEL, KINDS, type ByKind } from "../api";
import { fmtDate, fmtMinutes } from "../format";
import { KIND_COLOR, KindLegend } from "./common";

type Day = { date: string } & ByKind;

const H = 220;
const PAD = { top: 12, right: 8, bottom: 26, left: 36 };
const GAP = 2; // separación entre segmentos apilados

/** Barras apiladas por día: teoría / práctica / evaluación, con línea de meta diaria. */
export function DailyChart({ days, goal }: { days: Day[]; goal: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const [ref, W] = useWidth<HTMLDivElement>();

  const { max, ticks } = useMemo(() => {
    const top = Math.max(goal, ...days.map((d) => d.teoria + d.practica + d.evaluacion), 30);
    const stepMin = top <= 120 ? 30 : top <= 300 ? 60 : 120;
    const max = Math.ceil(top / stepMin) * stepMin;
    const ticks: number[] = [];
    for (let v = 0; v <= max; v += stepMin) ticks.push(v);
    return { max, ticks };
  }, [days, goal]);

  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;
  const slot = innerW / days.length;
  const barW = Math.max(4, Math.min(22, slot * 0.62));
  const y = (v: number) => PAD.top + innerH - (v / max) * innerH;
  // Una etiqueta cada ~64 px como mínimo, para que no se encimen en pantallas angostas.
  const labelEvery = Math.max(1, Math.ceil(64 / slot));

  const hovered = hover != null ? days[hover] : null;

  return (
    <div className="chart" ref={ref}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Minutos de estudio por día" onMouseLeave={() => setHover(null)}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} stroke={t === 0 ? "var(--axis)" : "var(--grid)"} strokeWidth={1} />
            <text x={PAD.left - 6} y={y(t) + 4} textAnchor="end">
              {t >= 60 ? `${t / 60}h` : `${t}m`}
            </text>
          </g>
        ))}

        {goal > 0 && (
          <g>
            <line x1={PAD.left} x2={W - PAD.right} y1={y(goal)} y2={y(goal)} stroke="var(--text)" strokeOpacity={0.45} strokeDasharray="4 4" />
            <text x={W - PAD.right} y={y(goal) - 5} textAnchor="end">
              meta {fmtMinutes(goal)}
            </text>
          </g>
        )}

        {days.map((d, i) => {
          const cx = PAD.left + slot * i + slot / 2;
          let acc = 0;
          const segs = KINDS.filter((k) => d[k] > 0);
          return (
            <g key={d.date}>
              {segs.map((k, si) => {
                const y0 = y(acc);
                acc += d[k];
                const y1 = y(acc);
                const isTop = si === segs.length - 1;
                const h = Math.max(0, y0 - y1 - (isTop ? 0 : GAP));
                const top = isTop ? y1 : y1 + GAP;
                const r = isTop ? Math.min(4, h, barW / 2) : 0;
                const x = cx - barW / 2;
                // Extremo superior redondeado, base recta sobre el eje.
                const path = `M${x},${top + h} V${top + r} Q${x},${top} ${x + r},${top} H${x + barW - r} Q${x + barW},${top} ${x + barW},${top + r} V${top + h} Z`;
                return <path key={k} d={path} fill={KIND_COLOR[k]} opacity={hover == null || hover === i ? 1 : 0.45} />;
              })}
              {i % labelEvery === (days.length - 1) % labelEvery && (
                <text x={cx} y={H - 8} textAnchor="middle">
                  {fmtDate(d.date, { day: "numeric", month: "short" })}
                </text>
              )}
              {/* Zona de hover más ancha que la barra */}
              <rect x={PAD.left + slot * i} y={PAD.top} width={slot} height={innerH} fill="transparent" onMouseEnter={() => setHover(i)} />
            </g>
          );
        })}
      </svg>

      {hovered && hover != null && (
        <div
          className="tooltip"
          style={{
            left: `${((PAD.left + slot * hover + slot / 2) / W) * 100}%`,
            top: `${(y(hovered.teoria + hovered.practica + hovered.evaluacion) / H) * 100}%`,
          }}
        >
          <div className="t-title">{fmtDate(hovered.date)}</div>
          {KINDS.map((k) => (
            <div className="t-row" key={k}>
              <span>
                <i style={{ background: KIND_COLOR[k] }} />
                {KIND_LABEL[k]}
              </span>
              <span className="num">{fmtMinutes(hovered[k])}</span>
            </div>
          ))}
          <div className="t-row" style={{ marginTop: 4, fontWeight: 600 }}>
            <span>Total</span>
            <span className="num">{fmtMinutes(hovered.teoria + hovered.practica + hovered.evaluacion)}</span>
          </div>
        </div>
      )}
      <div style={{ marginTop: 8 }}>
        <KindLegend />
      </div>
    </div>
  );
}
