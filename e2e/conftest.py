"""Pruebas de punta a punta con Playwright.

Corren contra una copia desechable de la app, nunca contra la tuya: antes de cada
prueba se REEMPLAZAN todos los datos (sesiones, exámenes, errores y fechas).

    docker compose --profile test run --rm --build e2e   # todo en contenedores
    docker compose --profile test down                   # bajar la copia

O desde tu máquina, con la copia arriba (`docker compose --profile test up -d web-test`):

    E2E_BASE_URL=http://localhost:8090 pytest e2e

Por seguridad se niegan a correr contra el puerto 8080 (el de la app de uso diario).
"""

import json
import os
import time
import urllib.request

import pytest
from playwright.sync_api import Page, sync_playwright

BASE_URL = os.environ.get("E2E_BASE_URL", "http://localhost:8090").rstrip("/")


def _req(method: str, path: str, body=None):
    data = json.dumps(body).encode() if body is not None else None
    r = urllib.request.Request(
        BASE_URL + "/api" + path,
        data=data,
        method=method,
        headers={"Content-Type": "application/json"} if data else {},
    )
    with urllib.request.urlopen(r) as res:
        raw = res.read()
        return json.loads(raw) if raw else None


class Api:
    get = staticmethod(lambda path: _req("GET", path))
    post = staticmethod(lambda path, body=None: _req("POST", path, body))


@pytest.fixture(scope="session")
def api() -> Api:
    if BASE_URL.endswith(":8080") and os.environ.get("E2E_ALLOW_ANY") != "1":
        pytest.exit(
            "E2E_BASE_URL apunta al puerto 8080, el de tus datos reales. Estas pruebas los borran: "
            "levanta una copia con `WEB_PORT=8090 docker compose -p certi-test up --build -d`.",
            returncode=2,
        )
    deadline = time.monotonic() + 60
    while True:
        try:
            _req("GET", "/health")
            break
        except OSError as e:
            if time.monotonic() > deadline:
                pytest.exit(f"No responde {BASE_URL}: {e}. ¿Está arriba la copia de pruebas?", returncode=2)
            time.sleep(1)
    return Api()


@pytest.fixture(scope="session")
def baseline(api: Api) -> dict:
    """Respaldo con un solo proyecto, sus dominios y herramientas, sin actividad."""
    data = api.get("/data/export")
    for key in ("study_sessions", "exams", "exam_domain_results", "mistakes", "deadlines", "lessons", "practices"):
        data[key] = []
    # La corrida anterior pudo dejar otros proyectos: solo cuenta el primero, el sembrado.
    project = data["certifications"][0]
    data["certifications"] = [project]
    for key in ("domains", "tools"):
        data[key] = [row for row in data[key] if row["certification_id"] == project["id"]]
    project.update(is_active=True, kind="certificacion", exam_date=None, target_score=80, daily_goal_minutes=90)
    return data


@pytest.fixture
def reset(api: Api, baseline: dict):
    """Deja la app en un estado conocido. Recibe cambios opcionales al respaldo."""

    def _reset(**extra):
        payload = json.loads(json.dumps(baseline))
        for k, v in extra.items():
            payload[k] = v
        api.post("/data/import", payload)
        return payload

    _reset()
    return _reset


@pytest.fixture(scope="session")
def browser():
    with sync_playwright() as p:
        b = p.chromium.launch(headless=True)
        yield b
        b.close()


@pytest.fixture
def page(browser, reset) -> Page:
    ctx = browser.new_context(viewport={"width": 1366, "height": 900}, locale="es-CO")
    pg = ctx.new_page()
    pg.errors = []  # type: ignore[attr-defined]
    pg.on("pageerror", lambda e: pg.errors.append(str(e)))
    pg.on(
        "console",
        lambda m: m.type == "error" and "Failed to load resource" not in m.text and pg.errors.append(m.text),
    )
    # La app usa su propio modal: una ventana nativa (confirm/alert/prompt) es un error.
    def on_dialog(d):
        pg.errors.append(f"ventana nativa del navegador ({d.type}): {d.message}")
        d.dismiss()

    pg.on("dialog", on_dialog)
    yield pg
    ctx.close()
    assert not pg.errors, f"Errores de JavaScript en la página: {pg.errors}"


def goto(page: Page, path: str) -> None:
    page.goto(BASE_URL + path)
    page.wait_for_load_state("networkidle")


def today() -> str:
    """Fecha de hoy según la API (su zona horaria), no la del contenedor de pruebas."""
    return _req("GET", "/stats/dashboard")["today"]
