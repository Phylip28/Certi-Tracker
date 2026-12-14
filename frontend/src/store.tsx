import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { api, getProjectId, setProjectId, type Project, type StudySession, type Tool } from "./api";

interface Store {
  /** Proyecto abierto (con sus dominios). Todo lo demás que se ve es de él. */
  cert: Project | null;
  projects: Project[];
  /** Abre otro proyecto. Devuelve false si no se pudo y sigue abierto el de antes. */
  switchProject: (id: number) => Promise<boolean>;
  tools: Tool[];
  active: StudySession | null;
  /** Momento (ms) en que se leyó `active`, para que el reloj avance sin pedir al servidor. */
  activeFetchedAt: number;
  /** Sube cada vez que algo cambia; las páginas lo usan para recargar. */
  version: number;
  bump: () => void;
  setActive: (s: StudySession | null) => void;
  error: string | null;
  /** Mensaje breve que confirma una acción ("Sesión guardada"). */
  toast: { id: number; text: string } | null;
  notify: (text: string) => void;
}

const Ctx = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [cert, setCert] = useState<Project | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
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

  const [toast, setToast] = useState<{ id: number; text: string } | null>(null);
  const notify = useCallback((text: string) => setToast({ id: Date.now(), text }), []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(t);
  }, [toast]);

  // Proyecto que se quiere abierto, y número de carga: si se pide otra mientras una está en
  // camino, solo cuenta la última.
  const wanted = useRef(getProjectId());
  const loads = useRef(0);
  const load = useCallback(async (): Promise<boolean> => {
    const mine = ++loads.current;
    try {
      const all = await api.projects();
      // El de esta pestaña pudo borrarse desde otra o al restaurar un respaldo.
      const next = all.find((p) => p.id === wanted.current) ?? all.find((p) => p.is_active) ?? all[0];
      const [t, a] = await Promise.all([api.tools(next.id), api.activeSession()]);
      if (mine !== loads.current) return true;
      // Todo cambia junto: nunca quedan en pantalla datos de un proyecto con el id de otro.
      wanted.current = next.id;
      setProjectId(next.id);
      setProjects(all);
      setCert(next);
      setTools(t);
      setActive(a);
      setError(null);
      return true;
    } catch (e) {
      if (mine === loads.current) {
        wanted.current = getProjectId();
        setError((e as Error).message);
      }
      return false;
    }
  }, [setActive]);

  useEffect(() => {
    load();
  }, [version, load]);

  const switchProject = useCallback(
    async (id: number) => {
      wanted.current = id;
      const ok = await load();
      // Solo sirve para recordar cuál mostrar la próxima vez: si falla, no hay nada que deshacer.
      if (ok && getProjectId() === id) api.activateProject(id).catch(() => {});
      return ok;
    },
    [load],
  );

  return (
    <Ctx.Provider value={{ cert, projects, switchProject, tools, active, activeFetchedAt, version, bump, setActive, error, toast, notify }}>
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

/**
 * Ejecuta una acción que habla con la API: evita que un doble clic la mande dos veces,
 * marca `busy` mientras corre y guarda el mensaje de error, si lo hay.
 * Devuelve true si la acción terminó bien.
 */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const running = useRef(false);
  const run = useCallback(async (fn: () => Promise<unknown>): Promise<boolean> => {
    if (running.current) return false;
    running.current = true;
    setBusy(true);
    setError(null);
    try {
      await fn();
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      running.current = false;
      setBusy(false);
    }
  }, []);
  return { busy, error, setError, run };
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
