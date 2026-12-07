import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";

export interface ConfirmOptions {
  title: string;
  /** Qué pasa si se confirma, y qué se conserva. */
  body?: ReactNode;
  /** El verbo de la acción: «Borrar sesión», «Reemplazar datos». Nunca «Aceptar». */
  confirmLabel: string;
  cancelLabel?: string;
  /** Acción destructiva: botón rojo y el foco empieza en «Cancelar». */
  danger?: boolean;
  /** Casilla opcional (p. ej. «Borrar también sus preguntas»). */
  checkbox?: { label: string; defaultChecked?: boolean };
}

/** null = canceló; si confirmó, `checked` es el valor de la casilla (false si no había). */
export type ConfirmResult = { checked: boolean } | null;

type Ask = (opts: ConfirmOptions) => Promise<ConfirmResult>;

const Ctx = createContext<Ask | null>(null);

/** Pide confirmación con un modal propio en vez de `window.confirm`. */
export function useConfirm(): Ask {
  const ask = useContext(Ctx);
  if (!ask) throw new Error("useConfirm fuera de ConfirmProvider");
  return ask;
}

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [req, setReq] = useState<{ opts: ConfirmOptions; resolve: (r: ConfirmResult) => void } | null>(null);
  const ask = useCallback<Ask>((opts) => new Promise((resolve) => setReq({ opts, resolve })), []);
  const close = (r: ConfirmResult) => {
    req?.resolve(r);
    setReq(null);
  };
  return (
    <Ctx.Provider value={ask}>
      {children}
      {req && <ConfirmDialog opts={req.opts} onClose={close} />}
    </Ctx.Provider>
  );
}

function ConfirmDialog({ opts, onClose }: { opts: ConfirmOptions; onClose: (r: ConfirmResult) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const okRef = useRef<HTMLButtonElement>(null);
  const [checked, setChecked] = useState(opts.checkbox?.defaultChecked ?? false);

  useEffect(() => {
    const d = ref.current!;
    // El navegador devuelve el foco al cerrar un <dialog>, pero aquí el elemento se
    // desmonta en el mismo paso y ese retorno se pierde: lo hacemos a mano.
    const opener = document.activeElement as HTMLElement | null;
    // showModal: capa superior, foco atrapado dentro y Esc para cerrar.
    d.showModal();
    (opts.danger ? cancelRef : okRef).current?.focus();
    return () => {
      if (d.open) d.close();
      if (opener?.isConnected) opener.focus();
    };
  }, [opts.danger]);

  return (
    <dialog
      ref={ref}
      className="modal"
      aria-labelledby="confirm-title"
      aria-describedby={opts.body ? "confirm-body" : undefined}
      onCancel={(e) => {
        e.preventDefault(); // Esc: cerramos nosotros para resolver la promesa
        onClose(null);
      }}
      onClick={(e) => {
        // Clic en el fondo oscuro (fuera de la caja) = cancelar.
        if (e.target === ref.current) onClose(null);
      }}
    >
      <div className="modal-box">
        <h2 id="confirm-title">{opts.title}</h2>
        {opts.body && (
          <div id="confirm-body" className="modal-body">
            {opts.body}
          </div>
        )}
        {opts.checkbox && (
          <label className="check modal-check">
            <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} />
            {opts.checkbox.label}
          </label>
        )}
        <div className="modal-actions">
          <button ref={cancelRef} onClick={() => onClose(null)}>
            {opts.cancelLabel ?? "Cancelar"}
          </button>
          <button ref={okRef} className={opts.danger ? "destructive" : "primary"} onClick={() => onClose({ checked })}>
            {opts.confirmLabel}
          </button>
        </div>
      </div>
    </dialog>
  );
}

/**
 * Para los botones «Cancelar» / «Cerrar» de un formulario: si hay cambios sin guardar,
 * pregunta antes de descartarlos; si no, cierra de una.
 */
export function useDiscardGuard() {
  const confirm = useConfirm();
  return useCallback(
    async (dirty: boolean, close: () => void) => {
      if (!dirty) return close();
      const ok = await confirm({
        title: "¿Descartar lo que escribiste?",
        body: <p>Los cambios de este formulario todavía no se han guardado.</p>,
        confirmLabel: "Descartar cambios",
        cancelLabel: "Seguir editando",
        danger: true,
      });
      if (ok) close();
    },
    [confirm],
  );
}

/** true si `value` cambió respecto a como estaba al montar el formulario. */
export function useDirty(value: unknown): boolean {
  const [initial] = useState(() => JSON.stringify(value));
  return JSON.stringify(value) !== initial;
}
