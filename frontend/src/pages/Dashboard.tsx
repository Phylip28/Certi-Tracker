import { Link } from "react-router-dom";
import { api, KIND_LABEL, KINDS, type ByKind } from "../api";
import { DailyChart } from "../components/DailyChart";
import { ErrorBox, KIND_COLOR } from "../components/common";
import { TargetBadge } from "../components/ConfidenceBars";
import { daysLabel, fmtClock, fmtDate, fmtHours, fmtMinutes, fmtPct } from "../format";
import { useElapsed, useLoad, useStore } from "../store";

function SplitBar({ byKind }: { byKind: ByKind }) {
  const total = KINDS.reduce((a, k) => a + byKind[k], 0);
  return (
    <div className="progress" aria-hidden>
      {total > 0 &&
        KINDS.filter((k) => byKind[k] > 0).map((k) => (
          <span key={k} style={{ width: `${(byKind[k] / total) * 100}%`, background: KIND_COLOR[k] }} />
        ))}
    </div>
  );
}

function SplitList({ byKind }: { byKind: ByKind }) {
  const total = KINDS.reduce((a, k) => a + byKind[k], 0);
  return (
    <div className="split-row" style={{ marginTop: 10 }}>
      {KINDS.map((k) => (
        <div key={k} style={{ display: "contents" }}>
          <span>
            <i style={{ display: "inline-block", width: 10, height: 10, borderRadius: 3, background: KIND_COLOR[k], marginRight: 6 }} />
            {KIND_LABEL[k]}
          </span>
          <span className="num">
            {fmtHours(byKind[k])} h <span className="muted">· {total ? Math.round((byKind[k] / total) * 100) : 0} %</span>
          </span>
        </div>
      ))}
    </div>
  );
}

export function Dashboard() {
  const { data: d, error } = useLoad(api.dashboard);
  const { active } = useStore();
  const elapsed = useElapsed();

  if (error) return <ErrorBox error={error} />;
  if (!d) return <div className="empty">Cargando…</div>;

  const c = d.certification;
  const goal = c.daily_goal_minutes;
  const todayPct = goal ? Math.min(1, d.today_minutes.minutes / goal) : 0;
  const domainMax = Math.max(1, ...d.by_domain.map((x) => x.minutes));

  return (
    <div className="stack" style={{ gap: 16 }}>
      <div className="card hero brand-card">
        <div>
          <div className="stat-label">Meta</div>
          <div className="goal">{c.code} · {c.name}</div>
          <div className="row" style={{ marginTop: 10 }}>
            <span className="muted">Preparación estimada:</span>
            <strong className="num" style={{ fontSize: "1.2rem" }}>{fmtPct(d.readiness)}</strong>
            <TargetBadge value={d.readiness} target={c.target} />
            {d.readiness_trend != null && (
              <span className="small muted">
                {d.readiness_trend >= 0 ? "▲" : "▼"} {Math.abs(Math.round(d.readiness_trend * 100))} pts vs. el anterior
              </span>
            )}
          </div>
          {d.readiness == null && (
            <div className="small muted" style={{ marginTop: 4 }}>
              Registra un simulacro en <Link to="/examenes">Exámenes</Link> para calcularla.
            </div>
          )}
        </div>
        <div className="countdown">
          {c.days_to_exam != null ? (
            <>
              <div className="big num">{c.days_to_exam}</div>
              <div className="muted">días para el examen · {fmtDate(c.exam_date!)}</div>
            </>
          ) : (
            <Link to="/ajustes">Define la fecha del examen →</Link>
          )}
        </div>
      </div>

      {active && (
        <Link to="/sesiones" className="card row spread" style={{ textDecoration: "none", color: "inherit" }}>
          <span className="row">
            <span className={`dot ${active.is_paused ? "paused" : ""}`} />
            <strong>{active.is_paused ? "Sesión en pausa" : "Sesión en curso"}</strong>
            <span className="muted">{active.topic || "Sin tema"}</span>
          </span>
          <span className="num" style={{ fontSize: "1.3rem", fontWeight: 700 }}>{fmtClock(elapsed)}</span>
        </Link>
      )}

      <div className="grid cols-4">
        <div className="card">
          <div className="stat-label">Horas dedicadas</div>
          <div className="stat-value num">{fmtHours(d.totals.minutes)} h</div>
          <div className="stat-sub">{d.totals.sessions} sesiones</div>
          <div style={{ marginTop: 10 }}><SplitBar byKind={d.totals.by_kind} /></div>
        </div>
        <div className="card">
          <div className="stat-label">Esta semana</div>
          <div className="stat-value num">{fmtHours(d.week.minutes)} h</div>
          <div className="stat-sub">desde el {fmtDate(d.week.start, { weekday: "long", day: "numeric" })}</div>
          <div style={{ marginTop: 10 }}><SplitBar byKind={d.week.by_kind} /></div>
        </div>
        <div className="card">
          <div className="stat-label">Hoy</div>
          <div className="stat-value num">{fmtMinutes(d.today_minutes.minutes)}</div>
          <div className="stat-sub">de {fmtMinutes(goal)} · {Math.round(todayPct * 100)} %</div>
          <div className="progress" style={{ marginTop: 10 }}>
            <span style={{ width: `${todayPct * 100}%`, background: todayPct >= 1 ? "var(--good)" : "var(--accent)" }} />
          </div>
        </div>
        <div className="card">
          <div className="stat-label">Racha</div>
          <div className="stat-value num">{d.streak.current} {d.streak.current === 1 ? "día" : "días"}</div>
          <div className="stat-sub">Mejor racha: {d.streak.best}</div>
        </div>
      </div>

      <div className="grid cols-3">
        <div className="card span-2">
          <div className="card-head">
            <h2>Últimos 30 días</h2>
            <span className="small muted">minutos por día</span>
          </div>
          <DailyChart days={d.daily} goal={goal} />
        </div>
        <div className="card">
          <div className="card-head"><h2>Teoría vs. práctica</h2></div>
          <div className="stat-label">Total</div>
          <SplitList byKind={d.totals.by_kind} />
          <div className="stat-label" style={{ marginTop: 18 }}>Esta semana</div>
          <SplitList byKind={d.week.by_kind} />
        </div>
      </div>

      <div className="grid cols-3">
        <div className="card">
          <div className="card-head"><h2>Tiempo por dominio</h2></div>
          {d.by_domain.every((x) => x.minutes === 0) ? (
            <div className="empty">Aún no hay sesiones con dominio.</div>
          ) : (
            <div className="stack" style={{ gap: 10 }}>
              {d.by_domain.map((x) => (
                <div key={x.code + x.name}>
                  <div className="small" style={{ display: "flex", gap: 8 }}>
                    <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={x.name}>
                      {x.code} · {x.name}
                    </span>
                    <span className="num" style={{ whiteSpace: "nowrap" }}>{fmtMinutes(x.minutes)}</span>
                  </div>
                  <div className="progress" style={{ height: 8, marginTop: 4 }}>
                    <span style={{ width: `${(x.minutes / domainMax) * 100}%`, background: "var(--accent)" }} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card">
          <div className="card-head"><h2>Repaso de hoy</h2></div>
          <div className="stat-value num">{d.reviews_due}</div>
          <div className="stat-sub">
            {d.reviews_due === 1 ? "tarjeta pendiente" : "tarjetas pendientes"} · {d.mistakes_total} falladas · {d.unsure_total} dudosas
          </div>
          <div style={{ marginTop: 14 }}>
            <Link to="/errores">{d.reviews_due ? "Repasar ahora →" : "Ver errores →"}</Link>
          </div>
        </div>

        <div className="card">
          <div className="card-head">
            <h2>Próximas fechas</h2>
            <Link to="/ajustes" className="small">Editar</Link>
          </div>
          {d.upcoming.length === 0 ? (
            <div className="empty">Agrega en Ajustes el fin de Udemy, el vencimiento del voucher, etc.</div>
          ) : (
            <table>
              <tbody>
                {d.upcoming.map((u) => (
                  <tr key={u.label + u.due_on}>
                    <td>{u.label}</td>
                    <td className="right num" style={{ whiteSpace: "nowrap" }}>
                      <div>{fmtDate(u.due_on, { day: "numeric", month: "short" })}</div>
                      <div className={u.days_left <= 7 ? "small" : "small muted"} style={u.days_left <= 7 ? { color: "var(--bad)" } : undefined}>
                        {daysLabel(u.days_left)}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
