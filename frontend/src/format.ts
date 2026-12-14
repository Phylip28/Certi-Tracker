export function fmtMinutes(minutes: number): string {
  // Una sesión de segundos no es "0 min": así se ve que sí quedó registrada.
  if (minutes > 0 && minutes < 0.5) return "< 1 min";
  const m = Math.round(minutes);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return rest ? `${h} h ${rest} min` : `${h} h`;
}

export function fmtHours(minutes: number): string {
  return (minutes / 60).toLocaleString("es-CO", { maximumFractionDigits: 1 });
}

/** Número con coma decimal, como el resto de la interfaz ("1,8"). */
export function fmtNum(value: number, digits = 1): string {
  return value.toLocaleString("es-CO", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

/** Cambio en puntos porcentuales: "▲ 4 pts", "▼ 2 pts" o "sin cambio". */
export function fmtTrend(trend: number): string {
  const pts = Math.round(trend * 100);
  if (pts === 0) return "sin cambio";
  return `${pts > 0 ? "▲" : "▼"} ${Math.abs(pts)} pts`;
}

export function fmtClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${h}:${pad(m)}:${pad(sec)}`;
}

export function fmtPct(value: number | null | undefined, digits = 0): string {
  if (value === null || value === undefined) return "—";
  return `${fmtNum(value * 100, digits)} %`;
}

/** "2026-12-07" → "lun 7 dic" (sin desfase de zona horaria). */
export function fmtDate(iso: string, opts: Intl.DateTimeFormatOptions = { weekday: "short", day: "numeric", month: "short" }): string {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("es-CO", opts);
}

export function fmtDateTime(iso: string): string {
  return new Date(iso).toLocaleString("es-CO", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function todayISO(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Valor para <input type="datetime-local"> en hora local. */
export function localDateTimeInput(d = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Días desde hoy hasta una fecha ISO (negativo si ya pasó). */
export function daysUntil(iso: string): number {
  const [y, m, d] = iso.split("-").map(Number);
  const [ty, tm, td] = todayISO().split("-").map(Number);
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(ty, tm - 1, td)) / 86400000);
}

export function daysLabel(days: number): string {
  if (days === 0) return "hoy";
  if (days === 1) return "mañana";
  return `en ${days} días`;
}

/** "1 sesión", "3 sesiones". */
export function plural(n: number, one: string, many: string): string {
  return `${n.toLocaleString("es-CO")} ${n === 1 ? one : many}`;
}
