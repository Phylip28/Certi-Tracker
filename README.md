# Certi-Tracker

Centro de estudio personal para preparar certificaciones de AWS. Arranca con la
**Solutions Architect – Associate (SAA-C03)**, y el modelo ya admite la ruta
SAA → CloudOps → DevOps Professional.

Reemplaza a Anki, la hoja de cálculo y las notas sueltas. Todo queda en un solo lugar:

| Sección | Qué hace |
|---|---|
| **Inicio** | Meta y cuenta regresiva al examen, preparación estimada, horas totales y de la semana, avance de la meta diaria, racha, barras por día (teoría / práctica / evaluación), tiempo por dominio, repasos pendientes y próximas fechas límite. |
| **Sesiones** | Temporizador con pausa. Cada sesión guarda tema, herramienta, dominio, tipo y una nota de lo que aprendiste. El tipo sale de la herramienta, pero lo puedes cambiar. También puedes registrar sesiones a mano. |
| **Exámenes** | Resultados por dominio de cada simulacro y confianza por dominio: **reciente** (los últimos 3 exámenes, con pesos 3-2-1), **histórica** (promedio simple) y **preparación** ponderada por el peso oficial de cada dominio. Las repeticiones de un simulacro se guardan, pero no cuentan. |
| **Errores y repaso** | Registro de preguntas falladas, escritas con tus palabras. Cada una es una tarjeta de repaso espaciado (cajas de Leitner: 1 → 3 → 7 → 14 → 30 días). |
| **Herramientas** | Qué usas, para qué, en qué fase y cuándo vence. Viene precargada con el plan: Udemy, Claude, el emulador, la cuenta con créditos, Tutorials Dojo y el set oficial. |
| **Ajustes** | Fecha del examen, meta diaria, puntaje objetivo, fechas límite y respaldo/restauración en JSON. |

> **¿Por qué hay un tipo "evaluación"?** Para que las horas de simulacros no inflen la
> práctica y el balance entre teoría y práctica siga sirviendo.

## Ejecutar con Docker

```bash
docker compose up --build -d
```

- App: <http://localhost:8080>
- Documentación de la API: <http://localhost:8080/api/docs>

Los datos viven en el volumen `db-data`. Para cambiar el puerto, la zona horaria o las
credenciales, copia `.env.example` a `.env`.

```bash
docker compose logs -f api   # ver la API
docker compose down          # apagar (los datos se conservan)
docker compose down -v       # apagar y BORRAR los datos
```

Antes de cualquier cosa arriesgada, descarga un respaldo en **Ajustes → Descargar respaldo**.

## Desarrollo sin contenedores

Necesitas Python 3.13, Node 22 y un PostgreSQL local.

```bash
# Backend
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements-dev.txt
export DATABASE_URL=postgresql+psycopg://certi:certi@localhost:5432/certi
alembic upgrade head
uvicorn app.main:app --reload        # http://localhost:8000/api/docs
pytest                               # tests (usan SQLite, no tocan tu base)

# Frontend (en otra terminal)
cd frontend
npm install
npm run dev                          # http://localhost:5173, reenvía /api al backend
```

Si cambias `app/models.py`, genera la migración con
`alembic revision --autogenerate -m "descripción"` y revísala antes de aplicarla.

## Arquitectura

```
navegador ──► web (nginx: React compilado + proxy /api) ──► api (FastAPI) ──► db (PostgreSQL 17)
```

```
backend/
  app/
    models.py          modelo de datos (SQLAlchemy 2)
    routers/           un archivo por recurso: sessions, exams, mistakes, tools, stats, data…
    services/          lógica pura y testeada: confianza, Leitner, duración de sesiones
    seed.py            SAA-C03, sus 4 dominios con pesos y las herramientas del plan
  alembic/             migraciones
  tests/
frontend/
  src/pages/           Inicio, Sesiones, Exámenes, Errores, Herramientas, Ajustes
  src/components/      temporizador, gráficas SVG, selects compartidos
  nginx.conf
docker-compose.yml
```

Decisiones a tener en cuenta:

- **Las fechas se guardan en UTC.** Los días, las rachas y los repasos se calculan en
  `APP_TIMEZONE` (por defecto `America/Bogota`).
- **El temporizador vive en el servidor.** Una sesión en curso es una fila con
  `ended_at = NULL`, así que sobrevive a recargar la página o a cerrar el navegador.
  Solo puede haber una a la vez.
- **Los cálculos se hacen en Python, no en SQL.** El volumen de datos es pequeño, y así
  la lógica no depende del motor de base de datos. Eso facilita migrar a la nube.

## Hoja de ruta

- [x] MVP: sesiones y temporizador, inicio con estadísticas, confianza por dominio, registro de errores, herramientas
- [x] Repaso espaciado y respaldo en JSON
- [ ] Plan por fases y semanas (horas planeadas contra horas reales)
- [ ] Checklist de labs y proyectos, con los servicios que cubre cada uno
- [ ] Heatmap de días estudiados
- [ ] **Migración a AWS:** frontend en S3 + CloudFront, API en Lambda (o ECS), base en RDS o DynamoDB, infraestructura como código y despliegue con GitHub Actions. El respaldo JSON sirve para pasar los datos.
