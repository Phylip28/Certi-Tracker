import type { ModuleInput } from "./api";
import { plural } from "./format";

const BULLET = /^[-*•–—]\s+/;

/**
 * Lee un temario pegado: una línea por módulo y debajo sus lecciones, con viñeta o con sangría.
 * Sirve también una lista anidada donde hasta los módulos traen viñeta.
 */
export function parseSyllabus(text: string): { modules: ModuleInput[]; error: string | null } {
  const lines = text
    .split("\n")
    .map((l) => l.replace(/\t/g, "    "))
    .filter((l) => l.trim())
    .map((l) => ({ indent: l.length - l.trimStart().length, text: l.trim() }));
  if (!lines.length) return { modules: [], error: null };
  const base = Math.min(...lines.map((l) => l.indent));
  const nested = lines[0].indent === base && BULLET.test(lines[0].text) && lines.some((l) => l.indent > base);

  const modules: ModuleInput[] = [];
  for (const l of lines) {
    const name = l.text.replace(BULLET, "").trim();
    const isLesson = l.indent > base || (!nested && BULLET.test(l.text));
    if (!isLesson) modules.push({ name, lessons: [] });
    else if (modules.length) modules[modules.length - 1].lessons.push(name);
    else return { modules: [], error: `«${name}» no tiene módulo. Escribe antes una línea con el nombre del módulo, sin guion.` };
  }
  return { modules, error: null };
}

export function syllabusHint(text: string): string {
  const { modules, error } = parseSyllabus(text);
  if (error) return error;
  if (!modules.length) return "Una línea por módulo y, debajo, sus lecciones con un guion o con sangría.";
  const lessons = modules.reduce((a, m) => a + m.lessons.length, 0);
  const found = plural(modules.length, "módulo", "módulos");
  return lessons
    ? `${found} con ${plural(lessons, "lección", "lecciones")}.`
    : `${found} sin lecciones. Pon un guion delante de las líneas que sean lecciones.`;
}

export const SYLLABUS_EXAMPLE = "Primeros pasos\n- Crear la clave de la API\n- Tu primer mensaje\nHerramientas\n- Definir una herramienta";
