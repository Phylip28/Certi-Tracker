"""Flujos principales y regresiones de los bugs encontrados al probar la app."""

import re

import pytest
from playwright.sync_api import Page, expect

from conftest import BASE_URL, goto, today

PAGES = ["/", "/sesiones", "/examenes", "/errores", "/herramientas", "/ajustes"]


@pytest.mark.parametrize("width", [1366, 390])
def test_paginas_cargan_sin_errores_ni_desborde(page: Page, width: int):
    page.set_viewport_size({"width": width, "height": 860})
    for path in PAGES:
        goto(page, path)
        overflow = page.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
        assert overflow <= 0, f"{path} se desborda {overflow}px a lo ancho en {width}px"
        expect(page).to_have_title(re.compile(r"· Certi-Tracker$"))


def test_temporizador_completo(page: Page, api):
    goto(page, "/sesiones")
    page.get_by_label("Tema").fill("VPC y subredes")
    page.get_by_role("button", name="Iniciar temporizador").click()
    expect(page.get_by_text("Estudiando")).to_be_visible()
    expect(page.locator(".nav .timer-pill")).to_be_visible()
    page.wait_for_timeout(2100)  # que la sesión dure unos segundos

    page.get_by_role("button", name="Pausar").click()
    expect(page.get_by_text("En pausa", exact=True)).to_be_visible()
    frozen = page.locator(".timer").inner_text()
    page.wait_for_timeout(1500)
    assert page.locator(".timer").inner_text() == frozen, "el reloj avanzó durante la pausa"

    page.get_by_role("button", name="Reanudar").click()
    page.get_by_label("¿Qué aprendiste?").fill("NAT va en subred pública")
    page.get_by_role("button", name="Terminar y guardar").click()

    expect(page.locator(".toast")).to_contain_text("Sesión guardada")
    # Una sesión de segundos no se muestra como "0 min".
    row = page.locator("tr", has_text="VPC y subredes")
    expect(row).to_contain_text("< 1 min")
    expect(row).to_contain_text("NAT va en subred pública")
    assert len(api.get("/sessions")) == 1


def test_errores_de_validacion_en_espanol(page: Page):
    goto(page, "/sesiones")
    page.get_by_role("button", name="Registrar sin temporizador").click()
    form = page.locator(".card", has=page.get_by_role("heading", name="Registrar sesión sin temporizador"))

    form.get_by_label("Inicio").fill("")
    form.get_by_role("button", name="Guardar sesión").click()
    expect(form.locator(".error")).to_have_text("Escribe la fecha y la hora en que empezaste.")

    form.get_by_label("Inicio").fill("2026-01-10T08:00")
    form.get_by_label("Minutos").fill("2000")
    form.get_by_role("button", name="Guardar sesión").click()
    expect(form.locator(".error")).to_have_text("Minutos: el máximo es 1.440.")

    goto(page, "/examenes")
    page.get_by_role("button", name="Registrar examen").click()
    page.get_by_label("Puntaje final (%)").fill("150")
    page.get_by_role("button", name="Guardar y anotar preguntas").click()
    expect(page.locator(".error")).to_have_text("Puntaje: el máximo es 100.")

    goto(page, "/ajustes")
    page.get_by_label("Puntaje objetivo en simulacros (%)").fill("0")
    page.get_by_role("button", name="Guardar meta").click()
    expect(page.locator(".error")).to_have_text("Puntaje objetivo: el mínimo es 1.")


def test_doble_clic_no_duplica_examen(page: Page, api):
    goto(page, "/examenes")
    page.get_by_role("button", name="Registrar examen").click()
    page.get_by_label("Puntaje final (%)").fill("72")
    page.get_by_role("button", name="Guardar y anotar preguntas").dblclick()
    expect(page.locator(".toast")).to_contain_text("Examen guardado")
    assert len(api.get("/exams")) == 1


def test_examen_y_preguntas(page: Page, api):
    goto(page, "/examenes")
    page.get_by_role("button", name="Registrar examen").click()
    page.get_by_label("Tiempo (min)").fill("117")
    page.get_by_label("Puntaje final (%)").fill("72")
    page.get_by_role("button", name="Guardar y anotar preguntas").click()

    # Al guardar se abre el panel para anotar preguntas de ese examen.
    page.get_by_label("Pregunta", exact=True).fill("Cifrar una RDS existente")
    page.get_by_label("Respuesta correcta").fill("Snapshot → copia cifrada → restaurar")
    page.get_by_role("button", name="Guardar y anotar otra").click()
    expect(page.get_by_text("✓ 1 guardada")).to_be_visible()
    page.get_by_label("Pregunta", exact=True).fill("Throughput de SQS FIFO")
    page.get_by_role("button", name="Guardar", exact=True).click()
    expect(page.locator(".toast")).to_contain_text("Pregunta guardada")

    exam = api.get("/exams")[0]
    assert exam["wrong_logged"] == 2
    # El ritmo usa coma decimal, como el resto de la interfaz.
    expect(page.locator(".card", has_text="Ritmo")).to_contain_text("1,8 min")

    goto(page, "/errores")
    expect(page.locator(".qrow")).to_have_count(2)
    page.get_by_role("searchbox").fill("rds")
    expect(page.locator(".qrow")).to_have_count(1)


def _due_mistake():
    return {
        "id": 1, "source": "", "exam_id": None, "tool_id": None, "domain_id": None, "status": "fallada",
        "question_number": None, "service": "S3", "question": "¿Qué clase de S3 sirve para archivo a largo plazo?",
        "my_answer": "S3 IA", "correct_answer": "S3 Glacier Deep Archive", "pattern": "",
        "box": 1, "next_review_on": today(), "last_reviewed_on": None, "review_count": 0,
        "created_at": f"{today()}T08:00:00+00:00",
    }


def test_repaso_con_teclado(page: Page, api, reset, baseline):
    reset(mistakes=[_due_mistake()])
    goto(page, "/errores")
    expect(page.locator(".nav .count")).to_have_text("1")
    page.get_by_role("button", name=re.compile("Repasar hoy")).click()
    expect(page.get_by_role("button", name="Mostrar respuesta")).to_be_focused()

    page.keyboard.press("Space")
    expect(page.get_by_text("S3 Glacier Deep Archive")).to_be_visible()
    page.keyboard.press("2")
    expect(page.get_by_text("Repasaste 1 pregunta")).to_be_visible()

    m = api.get("/mistakes")[0]
    assert (m["box"], m["review_count"]) == (2, 1), "una sola respuesta debe contar una sola vez"
    expect(page.locator(".nav .count")).to_have_count(0)


def test_herramientas_se_abren_con_teclado(page: Page):
    goto(page, "/herramientas")
    first = page.locator(".tool-open").first
    name = first.inner_text().strip()
    first.focus()
    page.keyboard.press("Enter")
    expect(page.get_by_role("heading", name=f"Editar {name}")).to_be_visible()


def test_inicio_muestra_linea_de_aprobacion(page: Page, api, reset, baseline):
    cert = dict(baseline["certifications"][0], exam_date="2030-01-20")
    exam = {
        "id": 1, "taken_on": today(), "tool_id": None, "name": "", "questions_total": 65,
        "duration_minutes": 120, "score_pct": 70.0, "is_retake": False, "notes": "",
    }
    reset(certifications=[cert], exams=[exam])
    goto(page, "/")
    meter = page.get_by_role("meter")
    expect(meter).to_have_attribute("aria-valuenow", "70")
    expect(page.locator(".readiness")).to_contain_text("faltan 10 puntos")
    expect(page.locator(".countdown .big")).to_have_text(re.compile(r"^\d+$"))


def test_respaldo_invalido_no_cambia_nada(page: Page, api, tmp_path):
    bad = tmp_path / "roto.json"
    bad.write_text("{no es json")
    goto(page, "/ajustes")
    page.locator("input[type=file]").set_input_files(str(bad))
    expect(page.locator(".error")).to_contain_text("no es un respaldo válido")
    assert api.get("/tools"), "las herramientas siguen ahí"


def test_sin_conexion_un_solo_aviso_y_reintento(page: Page):
    page.route("**/api/**", lambda r: r.abort())
    goto(page, "/sesiones")
    alerts = page.get_by_role("alert")
    expect(alerts).to_have_count(1)
    expect(alerts).to_contain_text("No hay conexión con el servidor")
    # Sin datos no se afirma que "no hay sesiones".
    expect(page.get_by_text("Aún no hay sesiones")).to_have_count(0)

    page.unroute("**/api/**")
    page.get_by_role("button", name="Reintentar").click()
    expect(page.get_by_role("alert")).to_have_count(0)
