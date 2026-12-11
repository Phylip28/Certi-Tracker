import { StrictMode, useEffect, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, NavLink, Route, Routes, useLocation } from "react-router-dom";
import { api } from "./api";
import { fmtClock } from "./format";
import { Dashboard } from "./pages/Dashboard";
import { Exams } from "./pages/Exams";
import { Mistakes } from "./pages/Mistakes";
import { Sessions } from "./pages/Sessions";
import { Settings } from "./pages/Settings";
import { Tools } from "./pages/Tools";
import { ConfirmProvider } from "./components/ConfirmDialog";
import { StoreProvider, useElapsed, useLoad, useStore } from "./store";
import { useTheme } from "./theme";
import "@fontsource-variable/bricolage-grotesque/opsz.css";
import "@fontsource/atkinson-hyperlegible-next/400.css";
import "@fontsource/atkinson-hyperlegible-next/600.css";
import "@fontsource/atkinson-hyperlegible-next/700.css";
import "./styles.css";

function TimerPill() {
  const { active } = useStore();
  const elapsed = useElapsed();
  if (!active) return null;
  return (
    <span className="timer-pill" title={active.topic}>
      <span className={`dot ${active.is_paused ? "paused" : ""}`} />
      {fmtClock(elapsed)}
    </span>
  );
}

function ThemeToggle() {
  const [theme, toggle] = useTheme();
  const dark = theme === "dark";
  return (
    <button
      className="theme-toggle"
      onClick={toggle}
      aria-label={dark ? "Cambiar a modo claro" : "Cambiar a modo oscuro"}
      title={dark ? "Cambiar a modo claro" : "Cambiar a modo oscuro"}
    >
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        {dark ? (
          <>
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
          </>
        ) : (
          <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />
        )}
      </svg>
      <span className="label">{dark ? "Modo claro" : "Modo oscuro"}</span>
    </button>
  );
}

/** Íconos de la navegación (trazo de 1,8 px, 24×24). Decorativos: el texto los nombra. */
const NAV_ICON: Record<string, ReactNode> = {
  inicio: <><path d="M3 10.5 12 3l9 7.5" /><path d="M5.5 9v11.5h13V9" /><path d="M10 20.5v-6h4v6" /></>,
  sesiones: <><circle cx="12" cy="13.5" r="7.5" /><path d="M12 10v3.5l2.2 2.2M9.5 2.5h5" /></>,
  examenes: <><rect x="8.5" y="2.5" width="7" height="4" rx="1" /><path d="M15.5 4.5H18a1.5 1.5 0 0 1 1.5 1.5v14a1.5 1.5 0 0 1-1.5 1.5H6A1.5 1.5 0 0 1 4.5 20V6A1.5 1.5 0 0 1 6 4.5h2.5" /><path d="m9 14 2 2 4-4" /></>,
  errores: <><path d="M3.5 12a8.5 8.5 0 0 1 14.6-5.9L20.5 8.5" /><path d="M20.5 3.5v5h-5" /><path d="M20.5 12a8.5 8.5 0 0 1-14.6 5.9L3.5 15.5" /><path d="M8.5 15.5h-5v5" /></>,
  herramientas: <><path d="M4.5 19V5a2.5 2.5 0 0 1 2.5-2.5h12.5v15H7a2.5 2.5 0 0 0 0 5h12.5v-4.5" /></>,
  ajustes: <><path d="M5 21v-7M5 10V3M12 21v-9M12 8V3M19 21v-5M19 12V3M2.5 14h5M9.5 8h5M16.5 16h5" /></>,
};

function NavItem({ to, icon, label, children }: { to: string; icon: string; label: string; children?: ReactNode }) {
  return (
    <NavLink to={to} end={to === "/"}>
      <span className="nav-label">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          {NAV_ICON[icon]}
        </svg>
        {label}
      </span>
      {children}
    </NavLink>
  );
}

const TITLES: Record<string, string> = {
  "/": "Inicio",
  "/sesiones": "Sesiones",
  "/examenes": "Exámenes",
  "/errores": "Errores",
  "/herramientas": "Herramientas",
  "/ajustes": "Ajustes",
};

/** Título de la pestaña según la página. */
function usePageTitle() {
  const { pathname } = useLocation();
  useEffect(() => {
    const t = TITLES[pathname] ?? "Página no encontrada";
    document.title = `${t} · Certi-Tracker`;
  }, [pathname]);
}

function Toast() {
  const { toast } = useStore();
  if (!toast) return null;
  return (
    <div className="toast" role="status" key={toast.id}>
      <span className="ok" aria-hidden>✓</span>
      {toast.text}
    </div>
  );
}

function Shell() {
  const { error, bump } = useStore();
  const { data: due } = useLoad(() => api.mistakes({ due: true }));
  usePageTitle();

  return (
    <div className="app">
      <a className="skip-link" href="#contenido">Saltar al contenido</a>
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark">
            <svg width="16" height="16" viewBox="0 0 32 32" aria-hidden>
              <path d="M7 17l6 6 12-14" stroke="currentColor" strokeWidth="4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
          Certi-Tracker
        </div>
        <nav className="nav stack" style={{ gap: 3 }} aria-label="Secciones">
          <NavItem to="/" icon="inicio" label="Inicio" />
          <NavItem to="/sesiones" icon="sesiones" label="Sesiones"><TimerPill /></NavItem>
          <NavItem to="/examenes" icon="examenes" label="Exámenes" />
          <NavItem to="/errores" icon="errores" label="Errores">
            {due && due.length > 0 && (
              <span className="count" aria-label={`${due.length} por repasar hoy`}>{due.length}</span>
            )}
          </NavItem>
          <NavItem to="/herramientas" icon="herramientas" label="Herramientas" />
          <NavItem to="/ajustes" icon="ajustes" label="Ajustes" />
        </nav>
        <div className="sidebar-foot">
          <ThemeToggle />
        </div>
      </aside>
      <main className="main" id="contenido" tabIndex={-1}>
        {error && (
          <div className="error offline" role="alert">
            <span>{error}</span>
            <button onClick={bump}>Reintentar</button>
          </div>
        )}
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/sesiones" element={<Sessions />} />
          <Route path="/examenes" element={<Exams />} />
          <Route path="/errores" element={<Mistakes />} />
          <Route path="/herramientas" element={<Tools />} />
          <Route path="/ajustes" element={<Settings />} />
          <Route
            path="*"
            element={
              <div className="empty">
                Esta dirección no existe. <NavLink to="/">Volver al inicio</NavLink>
              </div>
            }
          />
        </Routes>
      </main>
      <Toast />
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <StoreProvider>
        <ConfirmProvider>
          <Shell />
        </ConfirmProvider>
      </StoreProvider>
    </BrowserRouter>
  </StrictMode>,
);
