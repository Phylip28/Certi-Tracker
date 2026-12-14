import { useEffect, useId, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { daysLabel } from "../format";
import { useStore } from "../store";

function examLabel(left: number | null): string {
  if (left == null) return "Sin fecha de examen";
  return left < 0 ? "El examen ya pasó" : `Examen ${daysLabel(left)}`;
}

/** Proyecto abierto, siempre a la vista. Al pulsarlo se elige otro o se crea uno. */
export function ProjectSwitcher() {
  const { cert, projects, switchProject } = useStore();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    root.current?.querySelector<HTMLElement>('[aria-current="true"]')?.focus();
    const outside = (e: Event) => !root.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      trigger.current?.focus();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!cert) return null;
  return (
    <div className="switcher" ref={root}>
      <button
        ref={trigger}
        className="switcher-btn"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={`Proyecto ${cert.code}. Cambiar de proyecto`}
        title={cert.name ? `${cert.code}: ${cert.name}` : cert.code}
        onClick={() => setOpen(!open)}
      >
        <span className="switcher-text">
          <span className="switcher-code">{cert.code}</span>
          <span className="switcher-sub">{examLabel(cert.days_to_exam)}</span>
        </span>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="m8 9.5 4-4 4 4M8 14.5l4 4 4-4" />
        </svg>
      </button>
      {open && (
        <div className="switcher-menu" id={menuId} role="group" aria-label="Proyectos">
          <div className="switcher-list">
            {projects.map((p) => (
              <button
                key={p.id}
                aria-current={p.id === cert.id}
                onClick={() => {
                  setOpen(false);
                  trigger.current?.focus();
                  if (p.id !== cert.id) switchProject(p.id);
                }}
              >
                <span className="switcher-text">
                  <span className="switcher-code">{p.code}</span>
                  {p.name && <span className="switcher-sub">{p.name}</span>}
                </span>
                {p.id === cert.id && <span aria-hidden>✓</span>}
              </button>
            ))}
          </div>
          <div className="switcher-foot">
            <Link to="/proyectos?nuevo" onClick={() => setOpen(false)}>+ Nuevo proyecto</Link>
            <Link to="/proyectos" onClick={() => setOpen(false)}>Ver todos</Link>
          </div>
        </div>
      )}
    </div>
  );
}
