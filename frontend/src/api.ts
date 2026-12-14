// Cliente de la API y tipos compartidos.

export type Kind = "teoria" | "practica" | "evaluacion";

export const KINDS: Kind[] = ["teoria", "practica", "evaluacion"];

export const KIND_LABEL: Record<Kind, string> = {
  teoria: "Teoría",
  practica: "Práctica",
  evaluacion: "Evaluación",
};

/** Tipo de proyecto: decide qué secciones tiene (ver projectKinds.ts). */
export type ProjectKind = "certificacion" | "curso";

/** Dominio de un examen o, en un curso, un módulo. */
export interface Domain {
  id: number;
  code: string;
  name: string;
  weight: number;
  position: number;
}

/** Lo que preparas (una certificación, un curso…), con sus propios datos. */
export interface Project {
  id: number;
  /** Nombre del proyecto, lo elige el usuario. */
  code: string;
  /** Certificación o curso; puede ir vacío. */
  name: string;
  kind: ProjectKind;
  /** En un curso, la fecha meta para terminarlo. */
  exam_date: string | null;
  target_score: number;
  daily_goal_minutes: number;
  /** Formato del examen real; null si no se sabe. */
  exam_questions: number | null;
  exam_minutes: number | null;
  /** El último abierto: se muestra al entrar. */
  is_active: boolean;
  domains: Domain[];
  days_to_exam: number | null;
  minutes: number;
  sessions_count: number;
  exams_count: number;
  questions_count: number;
  lessons_total: number;
  lessons_done: number;
  practices_count: number;
  readiness: number | null;
}

export type ProjectUpdate = Partial<
  Pick<Project, "code" | "name" | "kind" | "exam_date" | "target_score" | "daily_goal_minutes" | "exam_questions" | "exam_minutes">
>;

export type DomainInput = { name: string; weight: number };

/** Módulo de un temario, con los títulos de sus lecciones. */
export type ModuleInput = { name: string; lessons: string[] };

/** Rellena el formulario de un proyecto nuevo; todo se puede cambiar. */
export interface ProjectTemplate {
  provider: string;
  code: string;
  name: string;
  exam_questions: number | null;
  exam_minutes: number | null;
  domains: DomainInput[];
}

export interface Tool {
  id: number;
  name: string;
  purpose: string;
  phase: string;
  default_kind: Kind;
  url: string | null;
  image: string | null;
  expires_on: string | null;
  is_active: boolean;
  minutes: number;
}

export type ToolInput = Omit<Tool, "id" | "minutes">;

export interface StudySession {
  id: number;
  /** Proyecto. El temporizador es uno solo y puede ser de otro distinto al abierto. */
  certification_id: number;
  started_at: string;
  ended_at: string | null;
  paused_at: string | null;
  kind: Kind;
  topic: string;
  notes: string;
  tool_id: number | null;
  domain_id: number | null;
  elapsed_seconds: number;
  is_running: boolean;
  is_paused: boolean;
}

export interface DomainResult {
  domain_id: number;
  correct: number;
  total: number;
}

export interface Exam {
  id: number;
  taken_on: string;
  tool_id: number | null;
  name: string;
  questions_total: number;
  duration_minutes: number | null;
  score_pct: number;
  is_retake: boolean;
  notes: string;
  results: DomainResult[];
  correct_estimate: number;
  wrong_logged: number;
  unsure_logged: number;
  weighted_pct: number | null;
}

export type ExamInput = Pick<
  Exam,
  "taken_on" | "tool_id" | "name" | "questions_total" | "duration_minutes" | "score_pct" | "is_retake" | "notes" | "results"
>;

export interface DomainConfidence {
  domain_id: number;
  code: string;
  name: string;
  weight: number;
  attempts: number;
  historic: number | null;
  recent: number | null;
  trend: number | null;
  history: number[];
}

export interface Confidence {
  target: number;
  readiness: number | null;
  overall: { attempts: number; recent: number | null; historic: number | null; trend: number | null; history: number[] };
  domain_readiness: number | null;
  coverage: number;
  domains: DomainConfidence[];
}

export type QuestionStatus = "fallada" | "dudosa";

export const STATUS_LABEL: Record<QuestionStatus, string> = { fallada: "Fallada", dudosa: "Dudosa" };

export interface Mistake {
  id: number;
  status: QuestionStatus;
  source: string;
  exam_id: number | null;
  question_number: number | null;
  tool_id: number | null;
  domain_id: number | null;
  service: string;
  question: string;
  my_answer: string;
  correct_answer: string;
  pattern: string;
  box: number;
  next_review_on: string;
  last_reviewed_on: string | null;
  review_count: number;
  created_at: string;
}

export type MistakeInput = Pick<
  Mistake,
  | "status"
  | "source"
  | "exam_id"
  | "question_number"
  | "tool_id"
  | "domain_id"
  | "service"
  | "question"
  | "my_answer"
  | "correct_answer"
  | "pattern"
>;

export interface Lesson {
  id: number;
  /** Módulo. */
  domain_id: number;
  title: string;
  position: number;
  /** Cuándo la marcaste como vista; null si falta. */
  done_at: string | null;
}

export type PracticeStatus = "pendiente" | "en_curso" | "hecha";

export const PRACTICE_STATUS: Record<PracticeStatus, { one: string; many: string }> = {
  pendiente: { one: "Pendiente", many: "Pendientes" },
  en_curso: { one: "En curso", many: "En curso" },
  hecha: { one: "Hecha", many: "Hechas" },
};

export interface Practice {
  id: number;
  title: string;
  status: PracticeStatus;
  /** Módulo. */
  domain_id: number | null;
  url: string | null;
  notes: string;
  created_at: string;
}

export type PracticeInput = Omit<Practice, "id" | "created_at">;

export interface Deadline {
  id: number;
  label: string;
  due_on: string;
  notes: string;
}

export type ByKind = Record<Kind, number>;

export type Day = { date: string } & ByKind;

export interface CourseProgress {
  lessons_total: number;
  lessons_done: number;
  /** La primera sin ver, en el orden del temario; null si no queda ninguna. */
  next_lesson: { id: number; title: string; module: string } | null;
  practices: Record<PracticeStatus, number>;
}

export interface Dashboard {
  today: string;
  certification: {
    code: string;
    name: string;
    kind: ProjectKind;
    exam_date: string | null;
    days_to_exam: number | null;
    daily_goal_minutes: number;
    target: number;
  };
  totals: { by_kind: ByKind; minutes: number; sessions: number };
  week: { by_kind: ByKind; minutes: number; start: string };
  today_minutes: { by_kind: ByKind; minutes: number };
  streak: { current: number; best: number };
  daily: Day[];
  by_domain: { domain_id: number | null; code: string; name: string; minutes: number }[];
  upcoming: { label: string; due_on: string; days_left: number; source: "deadline" | "tool" }[];
  reviews_due: number;
  mistakes_total: number;
  unsure_total: number;
  readiness: number | null;
  readiness_trend: number | null;
  exams_count: number;
  active_session: StudySession | null;
  /** Solo en un curso. */
  course: CourseProgress | null;
}

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

/** Nombre legible de cada campo que valida la API, para los mensajes de error. */
const FIELD_LABEL: Record<string, string> = {
  minutes: "Minutos",
  started_at: "Inicio",
  score_pct: "Puntaje",
  questions_total: "Preguntas",
  duration_minutes: "Tiempo",
  target_score: "Puntaje objetivo",
  daily_goal_minutes: "Meta diaria",
  weight: "Peso",
  name: "Nombre",
  code: "Nombre del proyecto",
  exam_questions: "Preguntas del examen real",
  exam_minutes: "Minutos del examen real",
  label: "Descripción",
  title: "Título",
  lessons: "Lección",
  modules: "Temario",
  url: "Enlace",
  question: "Pregunta",
  question_number: "Número de pregunta",
  correct: "Correctas",
  total: "Total",
  image: "Imagen",
  taken_on: "Fecha",
  due_on: "Fecha",
};

type PydanticError = { msg: string; type?: string; loc?: (string | number)[]; ctx?: Record<string, unknown> };

/** Traduce un error de validación de FastAPI/pydantic a una frase en español. */
export function validationMessage(d: PydanticError): string {
  const key = [...(d.loc ?? [])].reverse().find((x) => typeof x === "string" && x !== "body") as string | undefined;
  const field = key ? (FIELD_LABEL[key] ?? key) : "Un campo";
  const c = d.ctx ?? {};
  const n = (v: unknown) => Number(v).toLocaleString("es-CO");
  switch (d.type) {
    case "less_than_equal":
      return `${field}: el máximo es ${n(c.le)}.`;
    case "less_than":
      return `${field}: debe ser menor que ${n(c.lt)}.`;
    case "greater_than_equal":
      return `${field}: el mínimo es ${n(c.ge)}.`;
    case "greater_than":
      return `${field}: debe ser mayor que ${n(c.gt)}.`;
    case "string_too_short":
    case "missing":
      return `${field}: es obligatorio.`;
    case "string_too_long":
      return `${field}: admite hasta ${n(c.max_length)} caracteres.`;
    case "too_long":
      return `${field}: admite hasta ${n(c.max_length)} elementos.`;
    case "int_parsing":
    case "float_parsing":
    case "int_from_float":
      return `${field}: escribe un número válido.`;
    case "date_from_datetime_parsing":
    case "date_parsing":
    case "datetime_parsing":
    case "datetime_from_date_parsing":
      return `${field}: escribe una fecha válida.`;
    default:
      // Los validadores propios ya escriben en español ("Value error, …").
      return d.msg.replace(/^Value error, /, "");
  }
}

/*
 * Proyecto abierto en esta pestaña. Va en cada petición (X-Project-Id), así dos pestañas con
 * proyectos distintos no se pisan. En sessionStorage sobrevive a recargar; al abrir la app de
 * nuevo manda el último que se abrió, que guarda el servidor.
 */
const PROJECT_KEY = "certi-project";
let projectId: number | null = Number(sessionStorage.getItem(PROJECT_KEY)) || null;

export const getProjectId = () => projectId;
export function setProjectId(id: number) {
  projectId = id;
  sessionStorage.setItem(PROJECT_KEY, String(id));
}

async function request<T>(method: string, path: string, body?: unknown, project = projectId): Promise<T> {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (project != null) headers["X-Project-Id"] = String(project);
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, "No hay conexión con el servidor. Revisa que los contenedores estén arriba y vuelve a intentar.");
  }
  if (!res.ok) {
    let message = res.status >= 500 ? `El servidor falló (error ${res.status}). Vuelve a intentar.` : `Error ${res.status}`;
    try {
      const data = await res.json();
      if (typeof data.detail === "string") message = data.detail;
      else if (Array.isArray(data.detail)) message = data.detail.map(validationMessage).join(" ");
    } catch {
      /* respuesta sin JSON */
    }
    throw new ApiError(res.status, message);
  }
  return res.status === 204 ? (undefined as T) : res.json();
}

export const api = {
  projects: () => request<Project[]>("GET", "/projects"),
  projectTemplates: () => request<ProjectTemplate[]>("GET", "/projects/templates"),
  createProject: (body: Pick<Project, "code" | "name" | "kind" | "exam_date" | "exam_questions" | "exam_minutes"> & { domains: DomainInput[]; modules: ModuleInput[]; copy_tools_from: number | null }) =>
    request<Project>("POST", "/projects", body),
  updateProject: (id: number, body: ProjectUpdate) => request<Project>("PATCH", `/projects/${id}`, body),
  activateProject: (id: number) => request<void>("POST", `/projects/${id}/activate`),
  deleteProject: (id: number) => request<void>("DELETE", `/projects/${id}`),

  createDomain: (body: { name: string; code?: string | null; weight: number }) => request<Domain>("POST", "/domains", body),
  updateDomain: (id: number, body: { name: string; code?: string | null; weight: number }) =>
    request<Domain>("PUT", `/domains/${id}`, body),
  deleteDomain: (id: number) => request<void>("DELETE", `/domains/${id}`),

  moveDomain: (id: number, delta: -1 | 1) => request<void>("POST", `/domains/${id}/move`, { delta }),

  /** En el orden del curso. */
  lessons: () => request<Lesson[]>("GET", "/lessons"),
  createLesson: (body: { domain_id: number; title: string }) => request<Lesson>("POST", "/lessons", body),
  addSyllabus: (modules: ModuleInput[]) =>
    request<{ modules: number; lessons: number; skipped: number }>("POST", "/lessons/bulk", { modules }),
  updateLesson: (id: number, body: { title?: string; done?: boolean }) => request<Lesson>("PATCH", `/lessons/${id}`, body),
  moveLesson: (id: number, delta: -1 | 1) => request<void>("POST", `/lessons/${id}/move`, { delta }),
  deleteLesson: (id: number) => request<void>("DELETE", `/lessons/${id}`),

  practices: () => request<Practice[]>("GET", "/practices"),
  createPractice: (body: PracticeInput) => request<Practice>("POST", "/practices", body),
  updatePractice: (id: number, body: Partial<PracticeInput>) => request<Practice>("PATCH", `/practices/${id}`, body),
  deletePractice: (id: number) => request<void>("DELETE", `/practices/${id}`),

  tools: (project?: number) => request<Tool[]>("GET", "/tools", undefined, project),
  createTool: (body: ToolInput) => request<Tool>("POST", "/tools", body),
  updateTool: (id: number, body: ToolInput) => request<Tool>("PUT", `/tools/${id}`, body),
  deleteTool: (id: number) => request<void>("DELETE", `/tools/${id}`),

  sessions: (params: { from?: string; to?: string; limit?: number } = {}) => {
    const q = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v !== undefined) as [string, string][],
    );
    return request<StudySession[]>("GET", `/sessions${q.size ? `?${q}` : ""}`);
  },
  activeSession: () => request<StudySession | null>("GET", "/sessions/active"),
  startSession: (body: { kind?: Kind | null; topic: string; tool_id: number | null; domain_id: number | null }) =>
    request<StudySession>("POST", "/sessions/start", body),
  pauseSession: (id: number) => request<StudySession>("POST", `/sessions/${id}/pause`),
  resumeSession: (id: number) => request<StudySession>("POST", `/sessions/${id}/resume`),
  /** Termina el temporizador; los datos que se manden reemplazan a los que tenía. */
  stopSession: (id: number, body: Partial<{ topic: string; notes: string; kind: Kind; tool_id: number | null; domain_id: number | null }>) =>
    request<StudySession>("POST", `/sessions/${id}/stop`, body),
  createSession: (body: {
    started_at: string;
    minutes: number;
    kind?: Kind | null;
    topic: string;
    notes: string;
    tool_id: number | null;
    domain_id: number | null;
  }) => request<StudySession>("POST", "/sessions", body),
  updateSession: (id: number, body: Partial<{ kind: Kind; topic: string; notes: string; tool_id: number | null; domain_id: number | null; started_at: string; minutes: number }>) =>
    request<StudySession>("PATCH", `/sessions/${id}`, body),
  deleteSession: (id: number) => request<void>("DELETE", `/sessions/${id}`),

  exams: () => request<Exam[]>("GET", "/exams"),
  createExam: (body: ExamInput) => request<Exam>("POST", "/exams", body),
  updateExam: (id: number, body: ExamInput) => request<Exam>("PUT", `/exams/${id}`, body),
  deleteExam: (id: number, deleteQuestions = false) =>
    request<void>("DELETE", `/exams/${id}${deleteQuestions ? "?delete_questions=true" : ""}`),
  confidence: () => request<Confidence>("GET", "/confidence"),

  mistakes: (params: { due?: boolean; exam_id?: number; status?: QuestionStatus } = {}) => {
    const q = new URLSearchParams();
    if (params.due) q.set("due", "true");
    if (params.exam_id != null) q.set("exam_id", String(params.exam_id));
    if (params.status) q.set("status", params.status);
    return request<Mistake[]>("GET", `/mistakes${q.size ? `?${q}` : ""}`);
  },
  createMistake: (body: MistakeInput) => request<Mistake>("POST", "/mistakes", body),
  updateMistake: (id: number, body: MistakeInput) => request<Mistake>("PUT", `/mistakes/${id}`, body),
  reviewMistake: (id: number, correct: boolean) =>
    request<Mistake>("POST", `/mistakes/${id}/review`, { correct }),
  deleteMistake: (id: number) => request<void>("DELETE", `/mistakes/${id}`),

  deadlines: () => request<Deadline[]>("GET", "/deadlines"),
  createDeadline: (body: Omit<Deadline, "id">) => request<Deadline>("POST", "/deadlines", body),
  deleteDeadline: (id: number) => request<void>("DELETE", `/deadlines/${id}`),

  /** Minutos por día en un tramo de 7 días; `back` = cuántos tramos hacia atrás. */
  week: (back: number) => request<{ days: Day[]; has_older: boolean }>("GET", `/stats/week?back=${back}`),
  dashboard: () => request<Dashboard>("GET", "/stats/dashboard"),

  importData: (payload: unknown) =>
    request<{ imported: Record<string, number> }>("POST", "/data/import", payload),
};
