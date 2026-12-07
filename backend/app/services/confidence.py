"""Confianza a partir de los simulacros registrados.

- Global: con el puntaje final de cada examen (todos los simulacros lo dan).
- Por dominio: solo con los exámenes que tienen desglose por dominio.
- Histórico: promedio simple de todos los exámenes (sin repeticiones).
- Reciente: promedio ponderado de los últimos 3 exámenes de ese dominio, pesos 3-2-1.
  Así el diagnóstico inicial no te hunde el número para siempre.
- Preparación: la confianza reciente ponderada por el peso oficial de cada dominio.
"""

from dataclasses import dataclass, field
from datetime import date

RECENT_WEIGHTS = (3, 2, 1)


@dataclass
class DomainScore:
    taken_on: date
    order: int  # desempate cuando hay dos exámenes el mismo día (mayor = más nuevo)
    correct: int
    total: int

    @property
    def pct(self) -> float:
        return self.correct / self.total if self.total else 0.0


@dataclass
class DomainConfidence:
    domain_id: int
    weight: float
    attempts: int = 0
    historic: float | None = None
    recent: float | None = None
    trend: float | None = None  # último − penúltimo, en puntos porcentuales
    history: list[float] = field(default_factory=list)  # del más viejo al más nuevo


def domain_confidence(domain_id: int, weight: float, scores: list[DomainScore]) -> DomainConfidence:
    valid = [s for s in scores if s.total > 0]
    out = DomainConfidence(domain_id=domain_id, weight=weight, attempts=len(valid))
    _fill(out, valid)
    return out


def overall_confidence(scores: list[DomainScore]) -> DomainConfidence:
    """Misma fórmula que por dominio, sobre el puntaje final de cada examen."""
    valid = [s for s in scores if s.total > 0]
    out = DomainConfidence(domain_id=0, weight=1.0, attempts=len(valid))
    _fill(out, valid)
    return out


def _fill(out: DomainConfidence, valid: list[DomainScore]) -> None:
    if not valid:
        return
    newest_first = sorted(valid, key=lambda s: (s.taken_on, s.order), reverse=True)
    out.historic = sum(s.pct for s in valid) / len(valid)
    recent = newest_first[: len(RECENT_WEIGHTS)]
    weights = RECENT_WEIGHTS[: len(recent)]
    out.recent = sum(w * s.pct for w, s in zip(weights, recent)) / sum(weights)
    if len(newest_first) >= 2:
        out.trend = newest_first[0].pct - newest_first[1].pct
    out.history = [s.pct for s in reversed(newest_first)]


def readiness(confidences: list[DomainConfidence]) -> tuple[float | None, float]:
    """Devuelve (preparación ponderada, cobertura = peso de dominios con datos)."""
    with_data = [c for c in confidences if c.recent is not None]
    covered = sum(c.weight for c in with_data)
    if not with_data or covered == 0:
        return None, 0.0
    score = sum(c.recent * c.weight for c in with_data) / covered
    total_weight = sum(c.weight for c in confidences) or 1
    return score, covered / total_weight
