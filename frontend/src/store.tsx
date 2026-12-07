import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { api, type Certification, type StudySession, type Tool } from "./api";

interface Store {
  cert: Certification | null;
  tools: Tool[];
  active: StudySession | null;
  /** Momento (ms) en que se leyó `active`, para que el reloj avance sin pedir al servidor. */
  activeFetchedAt: number;
  /** Sube cada vez que algo cambia; las páginas lo usan para recargar. */
  version: number;
  bump: () => void;
  setActive: (s: StudySession | null) => void;
  error: string | null;
}

const Ctx = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [cert, setCert] = useState<Certification | null>(null);
  const [tools, setTools] = useState<Tool[]>([]);
  const [active, setActiveState] = useState<StudySession | null>(null);
  const [activeFetchedAt, setFetchedAt] = useState(Date.now());
  const [version, setVersion] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const setActive = useCallback((s: StudySession | null) => {
    setActiveState(s);
    setFetchedAt(Date.now());
  }, []);

  const bump = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    Promise.all([api.certification(), api.tools(), api.activeSession()])
      .then(([c, t, a]) => {
        setCert(c);
        setTools(t);
        setActive(a);
        setError(null);
      })
      .catch((e) => setError(`No se pudo conectar con la API: ${e.message}`));
  }, [version, setActive]);

  return (
    <Ctx.Provider value={{ cert, tools, active, activeFetchedAt, version, bump, setActive, error }}>
      {children}
    </Ctx.Provider>
  );
}

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error("useStore fuera de StoreProvider");
  return s;
}

/** Carga datos y los recarga cuando cambia `version` o las dependencias. */
export function useLoad<T>(fn: () => Promise<T>, deps: unknown[] = []) {
  const { version } = useStore();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    fn()
      .then((d) => alive && (setData(d), setError(null)))
      .catch((e) => alive && setError(e.message));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version, ...deps]);
  return { data, error };
}

/** Segundos transcurridos del temporizador activo, actualizado cada segundo. */
export function useElapsed(): number {
  const { active, activeFetchedAt } = useStore();
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!active || active.is_paused) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [active]);
  if (!active) return 0;
  if (active.is_paused) return active.elapsed_seconds;
  return active.elapsed_seconds + Math.max(0, (now - activeFetchedAt) / 1000);
}
