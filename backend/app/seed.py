"""Plantillas de proyecto y datos iniciales (solo para una base vacía)."""

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Certification, Domain, Tool

# Dominios y pesos de las guías oficiales. Lo que la guía no fija con un número va en None.
SAA_C03 = {
    "provider": "AWS",
    "code": "SAA-C03",
    "name": "AWS Certified Solutions Architect – Associate",
    "exam_questions": 65,
    "exam_minutes": 130,
    "domains": [
        ("D1", "Diseñar arquitecturas seguras", 0.30),
        ("D2", "Diseñar arquitecturas resilientes", 0.26),
        ("D3", "Diseñar arquitecturas de alto rendimiento", 0.24),
        ("D4", "Diseñar arquitecturas optimizadas en costos", 0.20),
    ],
}

SOA_C03 = {
    "provider": "AWS",
    "code": "SOA-C03",
    "name": "AWS Certified CloudOps Engineer – Associate",
    "exam_questions": 65,
    "exam_minutes": 130,
    "domains": [
        ("D1", "Monitoreo, registro, análisis, remediación y rendimiento", 0.22),
        ("D2", "Confiabilidad y continuidad del negocio", 0.22),
        ("D3", "Despliegue, aprovisionamiento y automatización", 0.22),
        ("D4", "Seguridad y cumplimiento", 0.16),
        ("D5", "Redes y entrega de contenido", 0.18),
    ],
}

DOP_C02 = {
    "provider": "AWS",
    "code": "DOP-C02",
    "name": "AWS Certified DevOps Engineer – Professional",
    "exam_questions": 75,
    "exam_minutes": 180,
    "domains": [
        ("D1", "Automatización del ciclo de vida del software", 0.22),
        ("D2", "Gestión de la configuración e infraestructura como código", 0.17),
        ("D3", "Soluciones resilientes en la nube", 0.15),
        ("D4", "Monitoreo y registro", 0.15),
        ("D5", "Respuesta a incidentes y eventos", 0.14),
        ("D6", "Seguridad y cumplimiento", 0.17),
    ],
}

CKA = {
    "provider": "Kubernetes",
    "code": "CKA",
    "name": "Certified Kubernetes Administrator",
    "exam_questions": None,
    "exam_minutes": 120,
    "domains": [
        ("D1", "Arquitectura, instalación y configuración del clúster", 0.25),
        ("D2", "Cargas de trabajo y programación de pods", 0.15),
        ("D3", "Servicios y redes", 0.2),
        ("D4", "Almacenamiento", 0.1),
        ("D5", "Solución de problemas", 0.3),
    ],
}

KCNA = {
    "provider": "Kubernetes",
    "code": "KCNA",
    "name": "Kubernetes and Cloud Native Associate",
    "exam_questions": None,
    "exam_minutes": 90,
    "domains": [
        ("D1", "Fundamentos de Kubernetes", 0.44),
        ("D2", "Orquestación de contenedores", 0.28),
        ("D3", "Entrega de aplicaciones nativas de la nube", 0.16),
        ("D4", "Arquitectura nativa de la nube", 0.12),
    ],
}

GCP_ACE = {
    "provider": "Google Cloud",
    "code": "Cloud Engineer",
    "name": "Google Cloud Associate Cloud Engineer",
    "exam_questions": None,
    "exam_minutes": 120,
    "domains": [
        ("D1", "Configurar el entorno de la solución", 0.2),
        ("D2", "Planear y configurar la solución", 0.175),
        ("D3", "Desplegar e implementar la solución", 0.25),
        ("D4", "Asegurar la operación de la solución", 0.2),
        ("D5", "Configurar el acceso y la seguridad", 0.175),
    ],
}

TEMPLATES = (SAA_C03, SOA_C03, DOP_C02, CKA, KCNA, GCP_ACE)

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
    # Con cualquier proyecto ya creado no se toca nada: si renombras o borras el de SAA,
    # no debe reaparecer al reiniciar.
    if db.scalar(select(Certification.id).limit(1)) is not None:
        return
    cert = Certification(**{k: SAA_C03[k] for k in ("code", "name", "exam_questions", "exam_minutes")})
    db.add(cert)
    db.flush()
    for i, (code, name, weight) in enumerate(SAA_C03["domains"]):
        db.add(Domain(certification_id=cert.id, code=code, name=name, weight=weight, position=i))
    for t in DEFAULT_TOOLS:
        db.add(Tool(certification_id=cert.id, **t))
    db.commit()
