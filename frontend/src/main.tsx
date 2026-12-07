import { StrictMode, useEffect } from "react";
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
        <nav className="nav stack" style={{ gap: 2 }} aria-label="Secciones">
          <NavLink to="/" end>Inicio</NavLink>
          <NavLink to="/sesiones">Sesiones <TimerPill /></NavLink>
          <NavLink to="/examenes">Exámenes</NavLink>
          <NavLink to="/errores">
            Errores{" "}
            {due && due.length > 0 && (
              <span className="count" aria-label={`${due.length} por repasar hoy`}>{due.length}</span>
            )}
          </NavLink>
          <NavLink to="/herramientas">Herramientas</NavLink>
          <NavLink to="/ajustes">Ajustes</NavLink>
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
