import { useEffect, useRef, type RefObject } from "react";

/**
 * Abre un <dialog> como modal al montarlo: capa superior, foco atrapado y Esc para cerrar.
 * Al desmontarse, el foco vuelve a donde estaba.
 */
export function useModalDialog(initialFocus: RefObject<HTMLElement | null>) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    // El navegador devuelve el foco al cerrar un <dialog>, pero aquí el elemento se
    // desmonta en el mismo paso y ese retorno se pierde: lo hacemos a mano.
    const opener = document.activeElement as HTMLElement | null;
    d.showModal();
    initialFocus.current?.focus();
    return () => {
      if (d.open) d.close();
      if (opener?.isConnected) opener.focus();
    };
    // Solo al montar: el foco inicial no se vuelve a mover.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return ref;
}
