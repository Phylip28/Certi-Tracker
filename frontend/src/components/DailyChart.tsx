import { useEffect, useMemo, useState } from "react";
import { useWidth } from "./useWidth";
import { api, KIND_LABEL, KINDS, type Day } from "../api";
import { fmtDate, fmtHours, fmtMinutes } from "../format";
import { useLoad } from "../store";
import { ErrorBox, KIND_COLOR, KindLegend } from "./common";

const total = (d: Day) => KINDS.reduce((a, k) => a + d[k], 0);
/** "lun 7": con siete barras cabe el día de la semana, que es lo que se busca al comparar. */
const dayLabel = (iso: string) => `${fmtDate(iso, { weekday: "short" }).replace(".", "")} ${Number(iso.slice(8, 10))}`;
const shortDate = (iso: string) => fmtDate(iso, { day: "numeric", month: "short" });

function Arrow({ dir, label, off, onClick }: { dir: "left" | "right"; label: string; off: boolean; onClick: () => void }) {
  // aria-disabled y no disabled: al llegar al extremo con el teclado no se pierde el foco.
  return (
    <button className="week-arrow" aria-label={label} title={label} aria-disabled={off} onClick={() => !off && onClick()}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d={dir === "left" ? "m14.5 6-6 6 6 6" : "m9.5 6 6 6-6 6"} />
      </svg>
    </button>
  );
}

/** Estudio por día, de a 7 días. Empieza en los últimos 7 y las flechas recorren los anteriores. */
export function WeekChart({ initial, goal }: { initial: Day[]; goal: number }) {
  const [back, setBack] = useState(0);
  const { data, error } = useLoad(() => api.week(back), [back]);
  // Mientras llega otro tramo se sigue viendo el actual. El título sale de los datos que
  // están en pantalla, no de la página pedida, para que nunca digan cosas distintas.
  const days = data?.days ?? initial;
  const latest = days[6].date === initial[6].date;
  const minutes = days.reduce((a, d) => a + total(d), 0);

  return (
    <>
      <div className="card-head week-head">
        <h2>Estudio por día</h2>
        <div className="week-nav">
          {back > 0 && <button className="ghost small" onClick={() => setBack(0)}>Volver a hoy</button>}
          <Arrow dir="left" label="7 días anteriores" off={!data?.has_older} onClick={() => setBack(back + 1)} />
          <span className="week-label num" role="status" aria-atomic>
            <strong>{latest ? "Últimos 7 días" : `${shortDate(days[0].date)} – ${shortDate(days[6].date)}`}</strong>
            <span className="muted">{minutes > 0 ? `${fmtHours(minutes)} h en total` : "Sin sesiones"}</span>
          </span>
          <Arrow dir="right" label="7 días siguientes" off={back === 0} onClick={() => setBack(back - 1)} />
        </div>
      </div>
      <ErrorBox error={error} />
      <DailyChart days={days} goal={goal} today={initial[6].date} />
    </>
  );
}

const H = 220;
const PAD = { top: 12, right: 8, bottom: 26, left: 36 };
const GAP = 2; // separación entre segmentos apilados

/** Barras apiladas por día: teoría / práctica / evaluación, con línea de meta diaria. */
function DailyChart({ days, goal, today }: { days: Day[]; goal: number; today: string }) {
  const [hover, setHover] = useState<number | null>(null);
  useEffect(() => setHover(null), [days[0].date]); // en táctil, el detalle quedaría abierto sobre otro día
  const [ref, W] = useWidth<HTMLDivElement>();

  const { max, ticks } = useMemo(() => {
    const top = Math.max(goal, ...days.map(total), 30);
    const stepMin = top <= 120 ? 30 : top <= 300 ? 60 : 120;
    const max = Math.ceil(top / stepMin) * stepMin;
    const ticks: number[] = [];
    for (let v = 0; v <= max; v += stepMin) ticks.push(v);
    return { max, ticks };
  }, [days, goal]);

  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;
  const slot = innerW / days.length;
  const barW = Math.max(4, Math.min(32, slot * 0.5));
  const y = (v: number) => PAD.top + innerH - (v / max) * innerH;

  const hovered = hover != null ? days[hover] : null;

  return (
    <div className="chart" ref={ref}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Minutos de estudio por día: ${days.map((d) => `${dayLabel(d.date)}, ${fmtMinutes(total(d))}`).join("; ")}`} onMouseLeave={() => setHover(null)}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} stroke={t === 0 ? "var(--axis)" : "var(--grid)"} strokeWidth={1} />
            <text x={PAD.left - 6} y={y(t) + 4} textAnchor="end">
              {t >= 60 ? `${t / 60}h` : `${t}m`}
            </text>
          </g>
        ))}

        {goal > 0 && (
          <line x1={PAD.left} x2={W - PAD.right} y1={y(goal)} y2={y(goal)} stroke="var(--text)" strokeOpacity={0.45} strokeDasharray="4 4" />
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
              <text x={cx} y={H - 8} textAnchor="middle" className={d.date === today ? "axis-today" : undefined}>
                {d.date === today ? "hoy" : dayLabel(d.date)}
              </text>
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
            top: `${(y(total(hovered)) / H) * 100}%`,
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
            <span className="num">{fmtMinutes(total(hovered))}</span>
          </div>
        </div>
      )}
      <div className="row" style={{ marginTop: 8, gap: "4px 14px" }}>
        <KindLegend />
        {/* Aquí y no sobre la línea: ahí lo taparían las barras. */}
        {goal > 0 && <span className="legend"><span><i className="goal-key" />Meta: {fmtMinutes(goal)}</span></span>}
      </div>
    </div>
  );
}
