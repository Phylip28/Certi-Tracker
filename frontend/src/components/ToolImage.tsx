import type { Kind, Tool } from "../api";

type IconName = "video" | "chat" | "terminal" | "cloud" | "book" | "clipboard";

const PATHS: Record<IconName, string> = {
  video: "M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v8a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 14.5zM10 8.2v4.6l4-2.3zM8 20h8",
  chat: "M5 5.5A2.5 2.5 0 0 1 7.5 3h9A2.5 2.5 0 0 1 19 5.5v7a2.5 2.5 0 0 1-2.5 2.5H11l-4 4v-4h0.5A2.5 2.5 0 0 1 5 12.5zM9 8h6M9 11h4",
  terminal: "M3.5 6A2.5 2.5 0 0 1 6 3.5h12A2.5 2.5 0 0 1 20.5 6v12a2.5 2.5 0 0 1-2.5 2.5H6A2.5 2.5 0 0 1 3.5 18zM7.5 9l3 3-3 3M13 15h3.5",
  cloud: "M7 18.5a4 4 0 0 1-.6-7.95A5.5 5.5 0 0 1 17 9a4.75 4.75 0 0 1 .5 9.5zM9.5 14.5l2 2 3.5-4",
  book: "M4 5.5C6.5 4 9.5 4 12 5.5v14c-2.5-1.5-5.5-1.5-8 0zM20 5.5C17.5 4 14.5 4 12 5.5v14c2.5-1.5 5.5-1.5 8 0z",
  clipboard: "M9 4.5h6v2H9zM8 5.5H6.5A1.5 1.5 0 0 0 5 7v12.5A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5V7a1.5 1.5 0 0 0-1.5-1.5H16M8.5 13.5l2.5 2.5 4.5-5",
};

const BY_KIND: Record<Kind, IconName> = { teoria: "book", practica: "terminal", evaluacion: "clipboard" };

/** Ícono genérico según el nombre de la herramienta (o su tipo, si no hay pista). */
export function iconFor(tool: Pick<Tool, "name" | "default_kind">): IconName {
  const n = tool.name.toLowerCase();
  if (/simulacro|examen|exam|question|dojo|quiz|\bset\b/.test(n)) return "clipboard";
  if (/curso|video|udemy|clase/.test(n)) return "video";
  if (/claude|chat|\bia\b|tutor/.test(n)) return "chat";
  if (/emulador|terminal|cli|local/.test(n)) return "terminal";
  if (/cuenta|cloud|nube|lab|consola/.test(n)) return "cloud";
  if (/doc|libro|lectura|whitepaper/.test(n)) return "book";
  return BY_KIND[tool.default_kind];
}

export function ToolImage({ tool, size = 84 }: { tool: Pick<Tool, "name" | "default_kind" | "image">; size?: number }) {
  return (
    <div className="tool-img" style={{ width: size, height: size, borderRadius: size * 0.26 }}>
      {tool.image ? (
        <img src={tool.image} alt="" />
      ) : (
        <svg width={size * 0.5} height={size * 0.5} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d={PATHS[iconFor(tool)]} />
        </svg>
      )}
    </div>
  );
}

/** Reduce la imagen a un cuadrado de `px` (recorte centrado) y la devuelve como data URL. */
export async function fileToSquareDataUrl(file: File, px = 160): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("No se pudo leer la imagen"));
      el.src = url;
    });
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = px;
    const ctx = canvas.getContext("2d")!;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, px, px);
    const webp = canvas.toDataURL("image/webp", 0.85);
    return webp.startsWith("data:image/webp") ? webp : canvas.toDataURL("image/png");
  } finally {
    URL.revokeObjectURL(url);
  }
}
