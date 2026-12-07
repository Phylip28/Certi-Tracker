import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, NavLink, Route, Routes } from "react-router-dom";
import { api } from "./api";
import { fmtClock } from "./format";
import { Dashboard } from "./pages/Dashboard";
import { Exams } from "./pages/Exams";
import { Mistakes } from "./pages/Mistakes";
import { Sessions } from "./pages/Sessions";
import { Settings } from "./pages/Settings";
import { Tools } from "./pages/Tools";
import { StoreProvider, useElapsed, useLoad, useStore } from "./store";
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

function Shell() {
  const { error } = useStore();
  const { data: due } = useLoad(() => api.mistakes(true));

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark">
            <svg width="16" height="16" viewBox="0 0 32 32" aria-hidden>
              <path d="M7 17l6 6 12-14" stroke="white" strokeWidth="4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
          Certi-Tracker
        </div>
        <nav className="nav stack" style={{ gap: 2 }}>
          <NavLink to="/" end>Inicio</NavLink>
          <NavLink to="/sesiones">Sesiones <TimerPill /></NavLink>
          <NavLink to="/examenes">Exámenes</NavLink>
          <NavLink to="/errores">
            Errores y repaso {due && due.length > 0 && <span className="count">{due.length}</span>}
          </NavLink>
          <NavLink to="/herramientas">Herramientas</NavLink>
          <NavLink to="/ajustes">Ajustes</NavLink>
        </nav>
        <div className="sidebar-foot small muted">SAA → CloudOps → DevOps Pro</div>
      </aside>
      <main className="main">
        {error && <div className="error" style={{ marginBottom: 16 }}>{error}</div>}
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/sesiones" element={<Sessions />} />
          <Route path="/examenes" element={<Exams />} />
          <Route path="/errores" element={<Mistakes />} />
          <Route path="/herramientas" element={<Tools />} />
          <Route path="/ajustes" element={<Settings />} />
          <Route path="*" element={<div className="empty">Página no encontrada.</div>} />
        </Routes>
      </main>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <StoreProvider>
        <Shell />
      </StoreProvider>
    </BrowserRouter>
  </StrictMode>,
);
