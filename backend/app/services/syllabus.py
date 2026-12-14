"""Temario de un curso: módulos (que son los `Domain` del proyecto) con sus lecciones."""

import re
from collections import Counter

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Certification, Domain, Lesson
from app.schemas import ModuleIn


def next_code(db: Session, cert_id: int) -> str:
    """D1, D2… siguiente número libre."""
    nums = [
        int(m.group(1))
        for code in db.scalars(select(Domain.code).where(Domain.certification_id == cert_id))
        if (m := re.fullmatch(r"D(\d+)", code))
    ]
    return f"D{max(nums, default=0) + 1}"


def ordered_domains(db: Session, cert_id: int) -> list[Domain]:
    return list(db.scalars(select(Domain).where(Domain.certification_id == cert_id).order_by(Domain.position, Domain.id)))


def ordered_lessons(db: Session, cert_id: int) -> list[Lesson]:
    """En el orden del curso: por módulo y, dentro de él, por lección."""
    return list(
        db.scalars(
            select(Lesson)
            .join(Domain, Lesson.domain_id == Domain.id)
            .where(Lesson.certification_id == cert_id)
            .order_by(Domain.position, Domain.id, Lesson.position, Lesson.id)
        )
    )


def next_position(items: list) -> int:
    return max((x.position for x in items), default=-1) + 1


def add_syllabus(db: Session, project: Certification, modules: list[ModuleIn]) -> dict[str, int]:
    """Suma un temario al que ya hay. Los módulos que existen se reutilizan, y las lecciones que
    ya están no se repiten: así se puede pegar de nuevo el temario completo cuando crece.

    Si el mismo pegado trae dos lecciones iguales en un módulo («Quiz»), se crean las dos."""
    domains = ordered_domains(db, project.id)
    by_name = {d.name.strip().lower(): d for d in domains}
    existing: dict[int, list[Lesson]] = {d.id: [] for d in domains}
    for lesson in ordered_lessons(db, project.id):
        existing[lesson.domain_id].append(lesson)
    pending = {id_: Counter(x.title.lower() for x in xs) for id_, xs in existing.items()}
    positions = {id_: next_position(xs) for id_, xs in existing.items()}
    position = next_position(domains)
    counts = {"modules": 0, "lessons": 0, "skipped": 0}

    for module in modules:
        domain = by_name.get(module.name.lower())
        if domain is None:
            domain = Domain(
                certification_id=project.id, code=next_code(db, project.id), name=module.name, weight=0, position=position
            )
            db.add(domain)
            db.flush()
            by_name[module.name.lower()] = domain
            pending[domain.id], positions[domain.id] = Counter(), 0
            position += 1
            counts["modules"] += 1
        for title in module.lessons:
            if pending[domain.id][title.lower()] > 0:
                pending[domain.id][title.lower()] -= 1
                counts["skipped"] += 1
                continue
            db.add(
                Lesson(certification_id=project.id, domain_id=domain.id, title=title, position=positions[domain.id])
            )
            positions[domain.id] += 1
            counts["lessons"] += 1
    db.flush()
    return counts
