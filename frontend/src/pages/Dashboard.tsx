import { Link } from "react-router-dom";
import { api, KIND_LABEL, KINDS, type ByKind, type CourseProgress, type Dashboard as DashboardData } from "../api";
import { WeekChart } from "../components/DailyChart";
import { ErrorBox, KIND_COLOR } from "../components/common";
import { TargetBadge } from "../components/ConfidenceBars";
import { daysLabel, fmtClock, fmtDate, fmtHours, fmtMinutes, fmtPct, fmtTrend, plural } from "../format";
import { useProjectKind } from "../projectKinds";
import { useAction, useElapsed, useLoad, useStore } from "../store";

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

/**
 * Preparación sobre una pista de 0 a 100 %, con la línea de aprobación (el puntaje objetivo)
 * marcada. Lo que importa es la distancia que falta hasta esa línea.
 */
function ReadinessTrack({ value, target, trend }: { value: number | null; target: number; trend: number | null }) {
  if (value == null) {
    return (
      <div className="readiness">
        <div className="readiness-track" aria-hidden>
          <div className="readiness-pass" style={{ left: `${target * 100}%` }} />
        </div>
        <div className="readiness-ticks" aria-hidden />
        <div className="readiness-empty">
          La preparación sale de tus simulacros. <Link to="/examenes">Registra el primero</Link> para ver qué tan
          cerca estás del {fmtPct(target)}.
        </div>
      </div>
    );
  }
  const gap = Math.round((target - value) * 100);
  return (
    <div className="readiness">
      <div className="readiness-head">
        <span className="value">{fmtPct(value)}</span>
        <span>de preparación estimada</span>
        <TargetBadge value={value} target={target} />
        {trend != null && <span className="small muted">{fmtTrend(trend)} frente al simulacro anterior</span>}
      </div>
      <div
        className="readiness-track"
        role="meter"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(value * 100)}
        aria-label={`Preparación estimada ${fmtPct(value)}, meta ${fmtPct(target)}`}
      >
        <div className="readiness-fill" style={{ width: `${Math.min(1, value) * 100}%` }} />
        <div className="readiness-pass" style={{ left: `${target * 100}%` }} />
      </div>
      <div className="readiness-ticks" aria-hidden />
      <div className="readiness-scale">
        <span className="end" style={{ left: 0 }}>0</span>
        <span className="end" style={{ right: 0 }}>100</span>
        {/* La etiqueta crece hacia el lado con más espacio, para no salirse de la pista. */}
        <span className="pass-label" style={target > 0.5 ? { right: `${(1 - target) * 100}%` } : { left: `${target * 100}%` }}>
          Meta {fmtPct(target)} · {gap > 0 ? `${gap === 1 ? "falta 1 punto" : `faltan ${gap} puntos`}` : "superada"}
        </span>
      </div>
    </div>
  );
}

function ExamHero({ d }: { d: DashboardData }) {
  const c = d.certification;
  return (
    <div className="card hero brand-card">
      <div>
        <h1 className="goal">{c.code}</h1>
        <div className="goal-name">{c.name}</div>
      </div>
      <div className="countdown">
        {c.days_to_exam != null ? (
          <>
            <div className="big">{c.days_to_exam}</div>
            <div className="big-sub">
              {c.days_to_exam === 1 ? "día" : "días"} para el examen · {fmtDate(c.exam_date!)}
            </div>
          </>
        ) : (
          <Link to="/ajustes">Define la fecha del examen</Link>
        )}
      </div>
      <ReadinessTrack value={d.readiness} target={c.target} trend={d.readiness_trend} />
    </div>
  );
}

/** Ritmo para llegar a la fecha meta: por semana o, si queda una o menos, por día. */
function pace(left: number, days: number): string {
  const missing = `${left === 1 ? "Falta" : "Faltan"} ${plural(left, "lección", "lecciones")}`;
  if (days <= 1 || left === 1) return `${missing}.`;
  const each = Math.ceil(days > 7 ? left / (days / 7) : left / days);
  return `${missing}: ${each === 1 ? "una" : `unas ${each}`} por ${days > 7 ? "semana" : "día"}.`;
}

/** En un curso lo que importa es cuánto va, qué sigue y si se llega a la fecha meta. */
function CourseHero({ d, course }: { d: DashboardData; course: CourseProgress }) {
  const { bump, notify } = useStore();
  const { busy, error, run } = useAction();
  const c = d.certification;
  const { lessons_total: total, lessons_done: done, next_lesson: next } = course;
  const value = total ? done / total : 0;
  const days = c.days_to_exam;
  return (
    <div className="card hero brand-card">
      <div>
        <h1 className="goal">{c.code}</h1>
        <div className="goal-name">{c.name}</div>
      </div>
      <div className="countdown">
        {total > 0 && !next ? (
          <>
            <div className="big">{total}</div>
            <div className="big-sub">{total === 1 ? "lección vista" : "lecciones vistas"}. Curso terminado.</div>
          </>
        ) : days == null ? (
          <Link to="/ajustes">Define una fecha meta</Link>
        ) : days < 0 ? (
          <div>
            La fecha meta ya pasó. <Link to="/ajustes">Pon una nueva</Link>
          </div>
        ) : (
          <>
            <div className="big">{days}</div>
            <div className="big-sub">
              {days === 1 ? "día" : "días"} para la fecha meta, {fmtDate(c.exam_date!)}
            </div>
            {next && <div className="big-sub pace">{pace(total - done, days)}</div>}
          </>
        )}
      </div>
      <div className="readiness">
        {total > 0 && (
          <div className="readiness-head">
            <span className="value">{fmtPct(value)}</span>
            <span>del curso completado</span>
            <span className="small muted">{done} de {plural(total, "lección", "lecciones")}</span>
          </div>
        )}
        <div
          className="readiness-track"
          role="meter"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(value * 100)}
          aria-label={`Avance del curso ${fmtPct(value)}`}
        >
          <div className="readiness-fill" style={{ width: `${value * 100}%` }} />
        </div>
        <div className="readiness-ticks" aria-hidden />
        {total === 0 && (
          <div className="readiness-empty">
            El avance sale de las lecciones que vas marcando. <Link to="/contenido">Agrega el temario</Link> para empezar.
          </div>
        )}
        {next && (
          <div className="next-lesson">
            <div>
              <div className="small">Sigue en {next.module}</div>
              <Link to="/contenido">{next.title}</Link>
            </div>
            <button
              disabled={busy}
              onClick={() =>
                run(async () => {
                  await api.updateLesson(next.id, { done: true });
                  bump();
                  notify("Lección marcada como vista");
                })
              }
            >
              Marcar como vista
            </button>
          </div>
        )}
        <ErrorBox error={error} />
      </div>
    </div>
  );
}

const STREAK_CELLS = 14;

/** La racha se llena de izquierda a derecha, un cuadro por día. El marcado es hoy. */
function StreakDays({ current, studiedToday }: { current: number; studiedToday: boolean }) {
  // Si hoy falta, va justo después de lo ya ganado: es el siguiente cuadro por llenar.
  const todayCell = Math.min(studiedToday ? current - 1 : current, STREAK_CELLS - 1);
  const filled = studiedToday ? todayCell + 1 : todayCell;
  return (
    <div className="streak-days stat-foot" aria-hidden>
      {Array.from({ length: STREAK_CELLS }, (_, i) => (
        <span key={i} className={`${i < filled ? "on" : ""} ${i === todayCell ? "today" : ""}`} title={i === todayCell ? "Hoy" : undefined} />
      ))}
    </div>
  );
}

export function Dashboard() {
  const { data: d, error } = useLoad(api.dashboard);
  const { active, cert, projects } = useStore();
  const elapsed = useElapsed();
  const { group } = useProjectKind();

  if (error) return <ErrorBox error={error} />;
  if (!d) return <div className="empty">Cargando…</div>;

  const c = d.certification;
  const goal = c.daily_goal_minutes;
  const todayPct = goal ? Math.min(1, d.today_minutes.minutes / goal) : 0;
  const domainMax = Math.max(1, ...d.by_domain.map((x) => x.minutes));

  return (
    <div className="stack" style={{ gap: 16 }}>
      {d.course ? <CourseHero d={d} course={d.course} /> : <ExamHero d={d} />}

      {active && (
        <Link to="/sesiones" className="card row spread" style={{ textDecoration: "none", color: "inherit" }}>
          <span className="row">
            <span className={`dot ${active.is_paused ? "paused" : ""}`} />
            <strong>
              {active.is_paused ? "Sesión en pausa" : "Sesión en curso"}
              {active.certification_id !== cert?.id && ` en ${projects.find((p) => p.id === active.certification_id)?.code}`}
            </strong>
            <span className="muted">{active.topic || "Sin tema"}</span>
          </span>
          <span className="num" style={{ fontSize: "1.3rem", fontWeight: 700 }}>{fmtClock(elapsed)}</span>
        </Link>
      )}

      <div className="card stat-strip">
        <div>
          <div className="stat-label">Horas dedicadas</div>
          <div className="stat-value num">{fmtHours(d.totals.minutes)} h</div>
          <div className="stat-sub">{d.totals.sessions} sesiones</div>
          <div className="stat-foot"><SplitBar byKind={d.totals.by_kind} /></div>
        </div>
        <div>
          <div className="stat-label">Esta semana</div>
          <div className="stat-value num">{fmtHours(d.week.minutes)} h</div>
          <div className="stat-sub">desde el {fmtDate(d.week.start, { weekday: "long", day: "numeric" })}</div>
          <div className="stat-foot"><SplitBar byKind={d.week.by_kind} /></div>
        </div>
        <div>
          <div className="stat-label">Hoy</div>
          <div className="stat-value num">{fmtMinutes(d.today_minutes.minutes)}</div>
          <div className="stat-sub">de {fmtMinutes(goal)} · {Math.round(todayPct * 100)} %</div>
          <div className="progress stat-foot">
            <span style={{ width: `${todayPct * 100}%`, background: todayPct >= 1 ? "var(--good)" : "var(--accent)" }} />
          </div>
        </div>
        <div>
          <div className="stat-label">Racha</div>
          <div className="stat-value num">{d.streak.current} {d.streak.current === 1 ? "día" : "días"}</div>
          <div className="stat-sub">Mejor racha: {d.streak.best}</div>
          <StreakDays current={d.streak.current} studiedToday={d.today_minutes.minutes > 0} />
        </div>
      </div>

      <div className="grid cols-3">
        <div className="card span-2">
          <WeekChart initial={d.daily.slice(-7)} goal={goal} />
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
          <div className="card-head"><h2>Tiempo por {group.one}</h2></div>
          {d.by_domain.every((x) => x.minutes === 0) ? (
            <div className="empty">Aún no hay sesiones con {group.one}.</div>
          ) : (
            <div className="stack" style={{ gap: 10 }}>
              {d.by_domain.map((x) => (
                <div key={x.code + x.name}>
                  <div className="small" style={{ display: "flex", gap: 8 }}>
                    <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={x.name}>
                      {x.code === "—" || !group.showCode ? x.name : `${x.code} · ${x.name}`}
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

        {d.course ? (
          <div className="card">
            <div className="card-head"><h2>Prácticas</h2></div>
            <div className="stat-value num">{d.course.practices.en_curso}</div>
            <div className="stat-sub">
              en curso, {plural(d.course.practices.pendiente, "pendiente", "pendientes")} y {plural(d.course.practices.hecha, "hecha", "hechas")}
            </div>
            <div style={{ marginTop: 16 }}>
              <Link to="/practicas" className="btn soft">Ver prácticas</Link>
            </div>
          </div>
        ) : (
          <div className="card">
            <div className="card-head"><h2>Repaso de hoy</h2></div>
            <div className="stat-value num">{d.reviews_due}</div>
            <div className="stat-sub">
              {d.reviews_due === 1 ? "tarjeta pendiente" : "tarjetas pendientes"} · {d.mistakes_total} falladas · {d.unsure_total} dudosas
            </div>
            <div style={{ marginTop: 16 }}>
              <Link to="/errores" className={`btn ${d.reviews_due ? "primary" : "soft"}`}>
                {d.reviews_due ? "Repasar ahora" : "Ver errores"}
              </Link>
            </div>
          </div>
        )}

        <div className="card">
          <div className="card-head">
            <h2>Próximas fechas</h2>
            <Link to="/ajustes" className="small">Editar</Link>
          </div>
          {d.upcoming.length === 0 ? (
            <div className="empty">Agrega en Ajustes las fechas que te cambian el plan, como el fin de un curso.</div>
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
