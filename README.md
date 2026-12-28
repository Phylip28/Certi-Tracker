# Certi-Tracker

[![CI](https://github.com/Phylip28/Certi-Tracker/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Phylip28/Certi-Tracker/actions/workflows/ci.yml)

Centro de estudio personal para preparar certificaciones (o cualquier otra cosa que estudies). Arranca con la
**Solutions Architect – Associate (SAA-C03)** y sigue con la ruta
SAA → CloudOps → DevOps Professional: cada certificación es un **proyecto** con sus propios datos.

Reemplaza a Anki, la hoja de cálculo y las notas sueltas. Todo queda en un solo lugar:

| Sección | Qué hace |
|---|---|
| **Inicio** | Meta y cuenta regresiva al examen, preparación estimada, horas totales y de la semana, avance de la meta diaria, racha, barras por día de los últimos 7 (teoría / práctica / evaluación), con flechas para ver semanas anteriores, tiempo por dominio, repasos pendientes y próximas fechas límite. |
| **Sesiones** | Temporizador con pausa. Puedes iniciarlo sin llenar nada: al terminar, un modal te pide los datos antes de guardar, con el reloj en pausa. Cada sesión guarda tema, herramienta, dominio, tipo y una nota de lo que aprendiste. El tipo sale de la herramienta, pero lo puedes cambiar. También puedes registrar sesiones a mano. |
| **Exámenes** | Registro de cada simulacro que presentas: fuente, cantidad de preguntas, tiempo y puntaje final. El desglose por dominio es opcional. Incluye el puntaje reciente (últimos 3, pesos 3-2-1), el mejor puntaje, el ritmo por pregunta comparado con el examen real y la evolución en el tiempo. Desde cada examen anotas sus preguntas **falladas** o **dudosas**. Las repeticiones de un simulacro se guardan, pero no cuentan. |
| **Errores** | Lista compacta de todas las preguntas falladas o dudosas (de exámenes o de otras fuentes), con una línea por pregunta. Al hacer clic se despliegan tu respuesta, la correcta y el patrón. Puedes filtrar por estado, dominio, servicio, fuente o texto, y ver los servicios donde más fallas. Cada pregunta es también una tarjeta de repaso espaciado (Leitner: 1 → 3 → 7 → 14 → 30 días). |
| **Contenido** (cursos) | El temario: módulos con sus lecciones para ir marcando. Se pega completo de una vez (una línea por módulo y las lecciones debajo, con guion o sangría) o se escribe a mano, y se puede reordenar. Pegarlo de nuevo solo suma lo que falte. |
| **Prácticas** (cursos) | Ejercicios y proyectos del curso: estado (pendiente, en curso, hecha), módulo, enlace al repositorio y notas. |
| **Ajustes → Herramientas** | Tarjetas con imagen (la subes tú, o se usa un ícono según el tipo), tipo de sesión, fase y tiempo registrado. |
| **Proyectos** | Uno por certificación, curso o lo que prepares, con sus sesiones, exámenes, errores, herramientas, dominios y fechas. Se cambia de proyecto con el selector de la barra lateral. Les pones el nombre que quieras y escribes tus temas, o partes de una plantilla con los dominios oficiales (AWS, Kubernetes, Google Cloud). También puedes copiar las herramientas de otro. |
| **Ajustes** | Tipo de proyecto, fecha del examen o fecha meta, meta diaria, puntaje objetivo, **dominios** (vienen los oficiales; se pueden renombrar, reponderar, borrar y agregar), fechas límite y respaldo/restauración en JSON (de todos los proyectos). |

**Dos tipos de proyecto.** Una **certificación** tiene Exámenes y Errores, y su inicio muestra la preparación y los
días al examen. Un **curso** tiene Contenido y Prácticas, y su inicio muestra cuánto va, la siguiente lección y el ritmo
para llegar a la fecha meta. El tipo se elige al crear el proyecto y se cambia en Ajustes: los dominios pasan a ser
módulos (y al revés), y lo que el otro tipo no usa se oculta, no se borra.

> **¿Por qué hay un tipo "evaluación"?** Para que las horas de simulacros no inflen la
> práctica y el balance entre teoría y práctica siga sirviendo.

## Identidad visual

Morado sobre blanco, con modo oscuro (botón al pie de la barra lateral) y diseño responsive. Los colores, radios y sombras viven en
[`frontend/src/theme/tokens.css`](frontend/src/theme/tokens.css), y las reglas de uso en
[`DESIGN_SYSTEM.md`](DESIGN_SYSTEM.md).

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

## Pruebas de punta a punta (Playwright)

Recorren la app en un navegador real: temporizador, exámenes, preguntas, repaso con teclado,
modales de confirmación, validaciones, modo sin conexión y desborde en móvil.

**Borran los datos** de la instancia contra la que corren, por eso usan una copia aparte que vive en
el mismo `docker-compose.yml`, bajo el perfil `test`: `db-test`, `api-test` y `web-test` (puerto
8090). Esa copia tiene su propia red y su base en memoria, así que nunca toca tus datos y al bajarla
no queda nada. Las pruebas se niegan a correr contra el puerto 8080.

```bash
# Todo en contenedores (no necesitas Python ni Playwright en tu máquina):
docker compose --profile test run --rm --build e2e

# Ver la copia en el navegador: http://localhost:8090
docker compose --profile test up -d --build web-test
```

Para bajar contenedores, ten en cuenta que **`docker compose down` solo ve los servicios sin
perfil**: apaga tu app, pero deja la copia de pruebas encendida.

| Quiero bajar… | Comando |
|---|---|
| Solo la copia de pruebas | `docker compose --profile test down db-test api-test web-test` |
| Todo (tu app y la copia; tus datos se conservan) | `docker compose --profile test down` |
| Solo tu app | `docker compose down` |

Si prefieres correr las pruebas desde tu máquina, con la copia arriba:

```bash
pip install -r e2e/requirements.txt && playwright install chromium
E2E_BASE_URL=http://localhost:8090 pytest e2e
```

## Arquitectura

```
navegador ──► web (nginx: React compilado + proxy /api) ──► api (FastAPI) ──► db (PostgreSQL 17)
```

```
backend/
  app/
    models.py          modelo de datos (SQLAlchemy 2)
    routers/           un archivo por recurso: sessions, exams, mistakes, tools, stats, data…
    services/          lógica pura y testeada: confianza, Leitner, temario, duración de sesiones
    seed.py            plantillas de certificación y datos iniciales (SAA-C03 y las herramientas del plan)
  alembic/             migraciones
  tests/
frontend/
  src/pages/           Inicio, Sesiones, Exámenes, Errores, Contenido, Prácticas, Herramientas, Ajustes, Proyectos
  src/projectKinds.ts  qué secciones y textos tiene cada tipo de proyecto
  src/components/      temporizador, gráficas SVG, formulario y lista de preguntas, selects compartidos
  src/theme/tokens.css design system (colores, radios, sombras)
  nginx.conf
docker-compose.yml
```

Decisiones a tener en cuenta:

- **Las fechas se guardan en UTC.** Los días, las rachas y los repasos se calculan en
  `APP_TIMEZONE` (por defecto `America/Bogota`).
- **El temporizador vive en el servidor.** Una sesión en curso es una fila con
  `ended_at = NULL`, así que sobrevive a recargar la página o a cerrar el navegador.
  Solo puede haber una a la vez, aunque tengas varios proyectos.
- **Un proyecto es una fila de `certifications`.** Todo lo demás lleva `certification_id`, y la API
  solo deja ver y referenciar lo del proyecto que viene en el encabezado `X-Project-Id` (si falta,
  el último abierto). Cada pestaña manda el suyo, así que puedes tener dos proyectos abiertos a la vez.
- **Un módulo de un curso es un `Domain`.** Así las sesiones y el tiempo por tema funcionan igual en los dos tipos, y
  cambiar el tipo de un proyecto no mueve datos. Las lecciones y las prácticas cuelgan de él.
- **Los cálculos se hacen en Python, no en SQL.** El volumen de datos es pequeño, y así
  la lógica no depende del motor de base de datos. Eso facilita migrar a la nube.

## Integración continua

Cada PR se prueba en GitHub Actions, y al llegar a `main` se construyen solo las imágenes cuyo código cambió. La
explicación, línea a línea, está en [`docs/devops/01-ci.md`](docs/devops/01-ci.md).

## Trabajar con agentes de código

Estos archivos están en la raíz y en inglés. Claude Code carga `CLAUDE.md` solo; a otro agente pídele que lo lea antes de empezar.

| Archivo | Para qué sirve |
|---|---|
| [`CLAUDE.md`](CLAUDE.md) | Punto de entrada: el primer paso obligatorio y dónde está cada cosa. |
| [`init.sh`](init.sh) | **Primer paso antes de cualquier cambio** (`./init.sh`): trae lo último de git, levanta los contenedores del perfil `test` y comprueba que funcionen. |
| [`CONSTRAINTS.md`](CONSTRAINTS.md) | **Reglas obligatorias**: ramas y commits, revisión con Playwright y uso exclusivo del perfil `test` de Docker. |
| [`claude-progress.md`](claude-progress.md) | Bitácora de avance: estado verificado del proyecto y registro de cada sesión. Se lee al empezar y se actualiza antes de terminar. |
| [`session-handoff.md`](session-handoff.md) | Entrega entre sesiones: qué funciona, qué cambió, qué quedó pendiente y cuál es el siguiente paso. |

## Hoja de ruta

- [x] MVP: sesiones y temporizador, inicio con estadísticas, confianza por dominio, registro de errores, herramientas
- [x] Repaso espaciado y respaldo en JSON
- [x] Design system morado/blanco, exámenes como registro con preguntas falladas/dudosas
- [x] Proyectos: varias certificaciones con datos separados
- [ ] Análisis con IA de las preguntas anotadas: dónde fallas y por qué
- [ ] Plan por fases y semanas (horas planeadas contra horas reales)
- [ ] Checklist de labs y proyectos, con los servicios que cubre cada uno
- [ ] Heatmap de días estudiados
- [ ] **Migración a AWS:** frontend en S3 + CloudFront, API en Lambda (o ECS), base en RDS o DynamoDB, infraestructura como código y despliegue con GitHub Actions. El respaldo JSON sirve para pasar los datos.
