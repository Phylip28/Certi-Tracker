// Qué cambia según el tipo de proyecto: sus secciones y sus palabras. Es el único lugar donde se
// define; para sumar un tipo basta con otra entrada aquí (y en `ProjectKind` de la API).

import type { Project, ProjectKind } from "./api";
import { daysLabel, plural } from "./format";
import { useStore } from "./store";

/** Secciones propias de un tipo. Inicio, Sesiones y Ajustes las tienen todos. */
export type Section = "examenes" | "errores" | "contenido" | "practicas";

export interface KindInfo {
  label: string;
  /** Para elegir el tipo: qué trae. */
  hint: string;
  sections: Section[];
  /** Cómo se llama cada parte en que se divide lo que estudias. */
  group: { one: string; title: string; many: string; none: string; showCode: boolean };
  nameLabel: string;
  namePlaceholder: string;
  dateLabel: string;
  noDate: string;
  datePast: string;
  /** Una línea para el selector de proyecto. */
  status: (p: Project) => string;
}

export const PROJECT_KINDS: Record<ProjectKind, KindInfo> = {
  certificacion: {
    label: "Certificación",
    hint: "Para preparar un examen: simulacros, errores por repasar y qué tan cerca estás de aprobar.",
    sections: ["examenes", "errores"],
    group: { one: "dominio", title: "Dominio", many: "dominios", none: "Sin dominio", showCode: true },
    nameLabel: "Certificación (opcional)",
    namePlaceholder: "Nombre oficial, si tiene",
    dateLabel: "Fecha del examen",
    noDate: "Sin fecha de examen",
    datePast: "El examen ya pasó",
    status: (p) => {
      const left = p.days_to_exam;
      if (left == null) return "Sin fecha de examen";
      return left < 0 ? "El examen ya pasó" : `Examen ${daysLabel(left)}`;
    },
  },
  curso: {
    label: "Curso",
    hint: "Para seguir un temario: lecciones por módulo, prácticas y cuánto te falta para terminar.",
    sections: ["contenido", "practicas"],
    group: { one: "módulo", title: "Módulo", many: "módulos", none: "Sin módulo", showCode: false },
    nameLabel: "Curso o plataforma (opcional)",
    namePlaceholder: "Dónde lo tomas o su nombre completo",
    dateLabel: "Fecha meta",
    noDate: "Sin fecha meta",
    datePast: "La fecha meta ya pasó",
    status: (p) =>
      p.lessons_total ? `${p.lessons_done} de ${plural(p.lessons_total, "lección", "lecciones")}` : "Sin temario",
  },
};

export const KIND_ORDER = Object.keys(PROJECT_KINDS) as ProjectKind[];

/** Secciones y textos del proyecto abierto. */
export function useProjectKind(): KindInfo {
  const { cert } = useStore();
  return PROJECT_KINDS[cert?.kind ?? "certificacion"];
}
