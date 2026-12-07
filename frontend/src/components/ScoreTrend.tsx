import { useState } from "react";
import { useWidth } from "./useWidth";
import type { Exam } from "../api";
import { fmtDate, fmtNum } from "../format";

const H = 200;
const PAD = { top: 14, right: 16, bottom: 26, left: 36 };

/** Puntaje final de cada simulacro en el tiempo, con la línea de meta. */
export function ScoreTrend({ exams, target, sourceName }: { exams: Exam[]; target: number; sourceName: (e: Exam) => string }) {
  const [hover, setHover] = useState<number | null>(null);
  const [ref, W] = useWidth<HTMLDivElement>();
  const pts = [...exams].sort((a, b) => (a.taken_on === b.taken_on ? a.id - b.id : a.taken_on < b.taken_on ? -1 : 1));
  if (pts.length === 0) return null;

  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;
  const x = (i: number) => PAD.left + (pts.length === 1 ? innerW / 2 : (i / (pts.length - 1)) * innerW);
  const y = (v: number) => PAD.top + innerH - (v / 100) * innerH;
  const counted = pts.map((e, i) => ({ e, i })).filter(({ e }) => !e.is_retake);
  const line = counted.map(({ e, i }, k) => `${k ? "L" : "M"}${x(i)},${y(e.score_pct)}`).join(" ");
  const h = hover != null ? pts[hover] : null;
  const labelEvery = Math.max(1, Math.ceil(60 / (innerW / Math.max(1, pts.length - 1))));

  return (
    <div className="chart" ref={ref}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Puntaje de los simulacros en el tiempo" onMouseLeave={() => setHover(null)}>
        {[0, 25, 50, 75, 100].map((t) => (
          <g key={t}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} stroke={t === 0 ? "var(--axis)" : "var(--grid)"} />
            <text x={PAD.left - 6} y={y(t) + 4} textAnchor="end">{t}%</text>
          </g>
        ))}
        <line x1={PAD.left} x2={W - PAD.right} y1={y(target * 100)} y2={y(target * 100)} stroke="var(--text)" strokeOpacity={0.45} strokeDasharray="4 4" />
        <text x={W - PAD.right} y={y(target * 100) - 5} textAnchor="end">meta {Math.round(target * 100)} %</text>
        {line && <path d={line} fill="none" stroke="var(--primary)" strokeWidth={2} strokeLinejoin="round" />}
        {pts.map((e, i) => (
          <g key={e.id}>
            <circle
              cx={x(i)}
              cy={y(e.score_pct)}
              r={hover === i ? 6 : 4.5}
              fill={e.is_retake ? "var(--surface)" : "var(--primary)"}
              stroke={e.is_retake ? "var(--primary)" : "var(--surface)"}
              strokeWidth={2}
            />
            <rect
              x={x(i) - Math.max(10, innerW / pts.length / 2)}
              y={PAD.top}
              width={Math.max(20, innerW / pts.length)}
              height={innerH}
              fill="transparent"
              onMouseEnter={() => setHover(i)}
            />
          </g>
        ))}
        {pts.map((e, i) =>
          i % labelEvery !== (pts.length - 1) % labelEvery ? null : (
            <text key={e.id} x={x(i)} y={H - 8} textAnchor="middle">
              {fmtDate(e.taken_on, { day: "numeric", month: "short" })}
            </text>
          ),
        )}
      </svg>
      {h && hover != null && (
        <div className="tooltip" style={{ left: `${(x(hover) / W) * 100}%`, top: `${(y(h.score_pct) / H) * 100}%` }}>
          <div className="t-title">{sourceName(h)}</div>
          <div className="t-row"><span>Puntaje</span><span className="num">{fmtNum(h.score_pct, 0)} %</span></div>
          <div className="t-row"><span>Fecha</span><span>{fmtDate(h.taken_on)}</span></div>
          {h.is_retake && <div className="small muted">Repetición: no cuenta</div>}
        </div>
      )}
      <div className="legend" style={{ marginTop: 8 }}>
        <span><i style={{ background: "var(--primary)", borderRadius: "50%" }} />Simulacro</span>
        <span><i style={{ background: "var(--surface)", border: "2px solid var(--primary)", borderRadius: "50%" }} />Repetición (no cuenta)</span>
      </div>
    </div>
  );
}
