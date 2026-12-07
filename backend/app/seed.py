"""Datos iniciales. Idempotente: solo crea lo que falta."""

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Certification, Domain, Tool

SAA_C03 = {
    "code": "SAA-C03",
    "name": "AWS Certified Solutions Architect – Associate",
    "domains": [
        ("D1", "Diseñar arquitecturas seguras", 0.30),
        ("D2", "Diseñar arquitecturas resilientes", 0.26),
        ("D3", "Diseñar arquitecturas de alto rendimiento", 0.24),
        ("D4", "Diseñar arquitecturas optimizadas en costos", 0.20),
    ],
}

DEFAULT_TOOLS = [
    {
        "name": "Curso SAA (Udemy)",
        "purpose": "Teoría por secciones. Material principal de diciembre; a 1.25x, saltando lo que ya cubre la Cloud Practitioner.",
        "phase": "Fase 1 · Diciembre",
        "default_kind": "teoria",
    },
    {
        "name": "Simulacros Udemy",
        "purpose": "1 o 2 simulacros como diagnóstico de mitad de camino, la última semana de diciembre.",
        "phase": "Fase 1 · Diciembre",
        "default_kind": "evaluacion",
    },
    {
        "name": "Claude",
        "purpose": "Quizzes de escenarios al terminar cada sección, explicar el tema con tus palabras, guía en labs y revisión de diagramas.",
        "phase": "Todas",
        "default_kind": "evaluacion",
    },
    {
        "name": "Emulador de AWS",
        "purpose": "Práctica liviana y gratis: comandos básicos de S3, IAM y DynamoDB.",
        "phase": "Fase 1 · Diciembre",
        "default_kind": "practica",
    },
    {
        "name": "Cuenta AWS con créditos",
        "purpose": "Labs reales: redes (VPC), 3 capas y serverless. Con alertas de facturación activas.",
        "phase": "Fase 2 · Enero",
        "default_kind": "practica",
    },
    {
        "name": "Documentación de AWS",
        "purpose": "Profundizar en los puntos débiles que salgan en el diagnóstico.",
        "phase": "Fase 2 · Enero",
        "default_kind": "teoria",
    },
    {
        "name": "Tutorials Dojo",
        "purpose": "Simulacros finales con tiempo. Presentar cuando saques 80 % o más de forma constante.",
        "phase": "Fase 3 · Simulacros",
        "default_kind": "evaluacion",
    },
    {
        "name": "Official Practice Question Set",
        "purpose": "Set oficial y gratuito de AWS para cerrar la preparación.",
        "phase": "Fase 3 · Simulacros",
        "default_kind": "evaluacion",
    },
]


def seed(db: Session) -> None:
    cert = db.scalar(select(Certification).where(Certification.code == SAA_C03["code"]))
    if cert is None:
        cert = Certification(code=SAA_C03["code"], name=SAA_C03["name"])
        db.add(cert)
        db.flush()
        for i, (code, name, weight) in enumerate(SAA_C03["domains"]):
            db.add(Domain(certification_id=cert.id, code=code, name=name, weight=weight, position=i))

    if db.scalar(select(Tool.id).limit(1)) is None:
        for t in DEFAULT_TOOLS:
            db.add(Tool(**t))

    db.commit()
