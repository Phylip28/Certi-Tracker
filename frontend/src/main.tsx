import { StrictMode, useEffect, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Navigate, NavLink, Route, Routes, useLocation } from "react-router-dom";
import { api } from "./api";
import { fmtClock } from "./format";
import { Content } from "./pages/Content";
import { Dashboard } from "./pages/Dashboard";
import { Exams } from "./pages/Exams";
import { Mistakes } from "./pages/Mistakes";
import { Practices } from "./pages/Practices";
import { Sessions } from "./pages/Sessions";
import { Projects } from "./pages/Projects";
import { Settings } from "./pages/Settings";
import { ConfirmProvider } from "./components/ConfirmDialog";
import { ProjectSwitcher } from "./components/ProjectSwitcher";
import { StoreProvider, useElapsed, useLoad, useStore } from "./store";
import { useProjectKind, type Section } from "./projectKinds";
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
    </button>
  );
}

/** Íconos de la navegación (trazo de 1,8 px, 24×24). Decorativos: el texto los nombra. */
const NAV_ICON: Record<string, ReactNode> = {
  inicio: <><path d="M3 10.5 12 3l9 7.5" /><path d="M5.5 9v11.5h13V9" /><path d="M10 20.5v-6h4v6" /></>,
  sesiones: <><circle cx="12" cy="13.5" r="7.5" /><path d="M12 10v3.5l2.2 2.2M9.5 2.5h5" /></>,
  examenes: <><rect x="8.5" y="2.5" width="7" height="4" rx="1" /><path d="M15.5 4.5H18a1.5 1.5 0 0 1 1.5 1.5v14a1.5 1.5 0 0 1-1.5 1.5H6A1.5 1.5 0 0 1 4.5 20V6A1.5 1.5 0 0 1 6 4.5h2.5" /><path d="m9 14 2 2 4-4" /></>,
  errores: <><path d="M3.5 12a8.5 8.5 0 0 1 14.6-5.9L20.5 8.5" /><path d="M20.5 3.5v5h-5" /><path d="M20.5 12a8.5 8.5 0 0 1-14.6 5.9L3.5 15.5" /><path d="M8.5 15.5h-5v5" /></>,
  contenido: <><path d="m3.5 6 1.5 1.5L8 4.5M3.5 13 5 14.5l3-3" /><path d="M11.5 6h9M11.5 13h9M11.5 20h9" /><circle cx="5.5" cy="20" r="1.2" /></>,
  practicas: <><rect x="3" y="4.5" width="18" height="15" rx="2" /><path d="m7 9.5 3 2.8-3 2.8M13 15.2h4" /></>,
  ajustes: <><path d="M12 2.8l1.5 2.7 3-.6.9 2.9 2.9.9-.6 3L22 12l-2.3 1.3.6 3-2.9.9-.9 2.9-3-.6L12 21.2l-1.5-2.7-3 .6-.9-2.9-2.9-.9.6-3L2 12l2.3-1.3-.6-3 2.9-.9.9-2.9 3 .6z" /><circle cx="12" cy="12" r="3.2" /></>,
};

function NavItem({ to, icon, label, children }: { to: string; icon: string; label: string; children?: ReactNode }) {
  return (
    <NavLink to={to} end={to === "/"}>
      <span className="nav-label">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          {NAV_ICON[icon]}
        </svg>
        <span className="nav-text">{label}</span>
      </span>
      {children}
    </NavLink>
  );
}

/** Secciones que dependen del tipo de proyecto. */
const SECTIONS: Record<Section, { label: string; page: ReactNode }> = {
  examenes: { label: "Exámenes", page: <Exams /> },
  errores: { label: "Errores", page: <Mistakes /> },
  contenido: { label: "Contenido", page: <Content /> },
  practicas: { label: "Prácticas", page: <Practices /> },
};

const TITLES: Record<string, string> = {
  "/": "Inicio",
  "/sesiones": "Sesiones",
  ...Object.fromEntries(Object.entries(SECTIONS).map(([k, s]) => [`/${k}`, s.label])),
  "/ajustes": "Ajustes",
  "/ajustes/herramientas": "Herramientas",
  "/proyectos": "Proyectos",
};

/** Título de la pestaña: la página y el proyecto, para distinguir pestañas de proyectos distintos. */
function usePageTitle() {
  const { pathname } = useLocation();
  const { cert } = useStore();
  useEffect(() => {
    const t = TITLES[pathname] ?? "Página no encontrada";
    document.title = `${t} · ${cert ? `${cert.code} · ` : ""}Certi-Tracker`;
  }, [pathname, cert]);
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
  const { cert, error, bump } = useStore();
  const { sections } = useProjectKind();
  const reviews = sections.includes("errores");
  const { data: due } = useLoad(() => (cert && reviews ? api.mistakes({ due: true }) : Promise.resolve([])), [cert?.id, reviews]);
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
          <span className="brand-name">Certi-Tracker</span>
        </div>
        <ProjectSwitcher />
        <nav className="nav stack" style={{ gap: 3 }} aria-label="Secciones">
          <NavItem to="/" icon="inicio" label="Inicio" />
          <NavItem to="/sesiones" icon="sesiones" label="Sesiones"><TimerPill /></NavItem>
          {sections.map((s) => (
            <NavItem key={s} to={`/${s}`} icon={s} label={SECTIONS[s].label}>
              {s === "errores" && due && due.length > 0 && (
                <span className="count" aria-label={`${due.length} por repasar hoy`}>{due.length}</span>
              )}
            </NavItem>
          ))}
        </nav>
        {/* Lo que se toca de vez en cuando va aparte, para que la navegación sea solo lo diario. */}
        <div className="sidebar-foot">
          <NavItem to="/ajustes" icon="ajustes" label="Ajustes" />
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
        {!cert && !error && <div className="empty">Cargando…</div>}
        {/* La key desmonta la página al cambiar de proyecto: filtros y formularios a medias
            apuntan a dominios y herramientas del anterior. */}
        {cert && <Routes key={cert.id}>
          <Route path="/" element={<Dashboard />} />
          <Route path="/sesiones" element={<Sessions />} />
          {/* Una sección que este tipo de proyecto no tiene lleva al inicio. */}
          {(Object.keys(SECTIONS) as Section[]).map((s) => (
            <Route key={s} path={`/${s}`} element={sections.includes(s) ? SECTIONS[s].page : <Navigate to="/" replace />} />
          ))}
          <Route path="/ajustes" element={<Settings />} />
          <Route path="/ajustes/herramientas" element={<Settings tab="herramientas" />} />
          {/* Dirección anterior, por si quedó en favoritos. */}
          <Route path="/herramientas" element={<Navigate to="/ajustes/herramientas" replace />} />
          <Route path="/proyectos" element={<Projects />} />
          <Route
            path="*"
            element={
              <div className="empty">
                Esta dirección no existe. <NavLink to="/">Volver al inicio</NavLink>
              </div>
            }
          />
        </Routes>}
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
