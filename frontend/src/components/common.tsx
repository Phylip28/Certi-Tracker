import { KIND_LABEL, KINDS, type Kind } from "../api";
import { useProjectKind } from "../projectKinds";
import { useStore } from "../store";

export const KIND_COLOR: Record<Kind, string> = {
  teoria: "var(--k-teoria)",
  practica: "var(--k-practica)",
  evaluacion: "var(--k-evaluacion)",
};

export function KindBadge({ kind }: { kind: Kind }) {
  return (
    <span className="badge">
      <i style={{ background: KIND_COLOR[kind] }} />
      {KIND_LABEL[kind]}
    </span>
  );
}

export function KindLegend() {
  return (
    <div className="legend">
      {KINDS.map((k) => (
        <span key={k}>
          <i style={{ background: KIND_COLOR[k] }} />
          {KIND_LABEL[k]}
        </span>
      ))}
    </div>
  );
}

export function KindSelect({
  value,
  onChange,
  allowAuto = false,
}: {
  value: Kind | "";
  onChange: (v: Kind | "") => void;
  allowAuto?: boolean;
}) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value as Kind | "")}>
      {allowAuto && <option value="">Según la herramienta</option>}
      {KINDS.map((k) => (
        <option key={k} value={k}>
          {KIND_LABEL[k]}
        </option>
      ))}
    </select>
  );
}

export function ToolSelect({
  value,
  onChange,
  emptyLabel = "Sin herramienta",
}: {
  value: number | null;
  onChange: (v: number | null) => void;
  emptyLabel?: string;
}) {
  const { tools } = useStore();
  return (
    <select value={value ?? ""} onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}>
      <option value="">{emptyLabel}</option>
      {tools
        .filter((t) => t.is_active || t.id === value)
        .map((t) => (
          <option key={t.id} value={t.id}>
            {t.name}
          </option>
        ))}
    </select>
  );
}

export function DomainSelect({
  value,
  onChange,
}: {
  value: number | null;
  onChange: (v: number | null) => void;
}) {
  const { cert } = useStore();
  const { group } = useProjectKind();
  return (
    <select value={value ?? ""} onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}>
      <option value="">{group.none}</option>
      {cert?.domains.map((d) => (
        <option key={d.id} value={d.id}>
          {group.showCode ? `${d.code} · ${d.name}` : d.name}
        </option>
      ))}
    </select>
  );
}

export function useNames() {
  const { cert, tools } = useStore();
  const { group } = useProjectKind();
  const tool = (id: number | null) => (id == null ? "—" : tools.find((t) => t.id === id)?.name ?? "—");
  const domain = (id: number | null) => {
    if (id == null) return "—";
    const d = cert?.domains.find((x) => x.id === id);
    if (!d) return "—";
    return group.showCode ? `${d.code} · ${d.name}` : d.name;
  };
  /** Lo más corto que lo identifica: el código o, si no se usa, el nombre. */
  const domainCode = (id: number | null) => {
    const d = cert?.domains.find((x) => x.id === id);
    return (group.showCode ? d?.code : d?.name) ?? "—";
  };
  return { tool, domain, domainCode };
}

export function ErrorBox({ error }: { error: string | null }) {
  const { error: global } = useStore();
  // Si es el mismo aviso de conexión que ya sale arriba, no se repite.
  if (!error || error === global) return null;
  return <div className="error" role="alert">{error}</div>;
}
