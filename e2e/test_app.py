"""Flujos principales y regresiones de los bugs encontrados al probar la app."""

import re

import pytest
from playwright.sync_api import Page, expect

from conftest import BASE_URL, goto, today

PAGES = ["/", "/sesiones", "/examenes", "/errores", "/ajustes", "/ajustes/herramientas", "/proyectos"]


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
    modal = page.get_by_role("dialog", name="¿Qué estudiaste?")
    # Llega con lo que ya se había puesto.
    expect(modal.get_by_label("Tema")).to_have_value("VPC y subredes")
    expect(modal.get_by_label("¿Qué aprendiste?")).to_have_value("NAT va en subred pública")
    modal.get_by_role("button", name="Guardar sesión").click()
    expect(modal).to_have_count(0)

    expect(page.locator(".toast")).to_contain_text("Sesión guardada")
    # Una sesión de segundos no se muestra como "0 min".
    row = page.locator("tr", has_text="VPC y subredes")
    expect(row).to_contain_text("< 1 min")
    expect(row).to_contain_text("NAT va en subred pública")
    assert len(api.get("/sessions")) == 1


@pytest.mark.parametrize("width", [1366, 360])
def test_al_terminar_pide_los_datos_que_faltan(page: Page, api, width: int):
    page.set_viewport_size({"width": width, "height": 780})
    tool = next(t for t in api.get("/tools") if t["default_kind"] == "evaluacion")
    goto(page, "/sesiones")
    page.get_by_role("button", name="Iniciar temporizador").click()  # sin llenar nada
    stop = page.get_by_role("button", name="Terminar y guardar")
    stop.click()
    modal = page.get_by_role("dialog", name="¿Qué estudiaste?")
    expect(modal.get_by_label("Tema")).to_be_focused()
    assert modal.evaluate("e => e.scrollWidth - e.clientWidth") <= 0
    assert api.get("/sessions/active")["is_paused"], "llenar los datos no cuenta como estudio"

    # Esc vuelve al temporizador, que sigue andando, sin perder lo escrito.
    modal.get_by_label("Tema").fill("Simulacro de redes")
    page.keyboard.press("Escape")
    expect(modal).to_have_count(0)
    expect(page.get_by_text("Estudiando")).to_be_visible()
    expect(stop).to_be_focused()
    assert not api.get("/sessions/active")["is_paused"]
    stop.click()
    expect(modal.get_by_label("Tema")).to_have_value("Simulacro de redes")

    modal.get_by_label("Herramienta").select_option(str(tool["id"]))
    expect(modal.get_by_label("Tipo")).to_have_value("evaluacion")  # sigue a la herramienta
    modal.get_by_label("Dominio").select_option(index=2)
    modal.get_by_label("¿Qué aprendiste?").fill("Repasar NACL")
    # Si falla, el modal sigue ahí con todo.
    page.route("**/stop", lambda r: r.fulfill(status=500, body="x"))
    modal.get_by_role("button", name="Guardar sesión").click()
    expect(modal.locator(".error")).to_contain_text("El servidor falló")
    page.unroute("**/stop")
    modal.get_by_role("button", name="Guardar sesión").click()
    expect(page.locator(".toast")).to_contain_text("Sesión guardada")
    [s] = api.get("/sessions")
    assert (s["topic"], s["tool_id"], s["kind"], s["notes"]) == ("Simulacro de redes", tool["id"], "evaluacion", "Repasar NACL")
    assert s["domain_id"] is not None and not s["is_running"]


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
    page.get_by_role("button", name="Guardar cambios").click()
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


def test_navegacion_corta_y_ajustes_aparte(page: Page):
    page.set_viewport_size({"width": 360, "height": 780})
    goto(page, "/")
    nav = page.get_by_role("navigation", name="Secciones")
    expect(nav.get_by_role("link")).to_have_count(4)
    assert nav.evaluate("e => e.scrollWidth - e.clientWidth") <= 0, "las secciones deben caber sin deslizar"
    page.locator(".sidebar").get_by_role("link", name="Ajustes").click()
    page.get_by_role("navigation", name="Ajustes").get_by_role("link", name="Herramientas").click()
    expect(page.get_by_role("heading", name="Herramientas")).to_be_visible()
    goto(page, "/herramientas")  # la dirección de antes sigue sirviendo
    expect(page).to_have_url(re.compile("/ajustes/herramientas$"))


def test_herramientas_se_abren_con_teclado(page: Page):
    goto(page, "/ajustes/herramientas")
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


# --- Modales de confirmación -------------------------------------------------------


def _session(day: str) -> dict:
    return {
        "id": 1, "started_at": f"{day}T13:00:00+00:00", "ended_at": f"{day}T14:00:00+00:00", "paused_at": None,
        "paused_seconds": 0, "kind": "teoria", "topic": "VPC", "notes": "", "tool_id": None, "domain_id": None,
    }


def test_borrar_sesion_pide_confirmacion_en_modal(page: Page, api, reset):
    reset(study_sessions=[_session(today())])
    goto(page, "/sesiones")
    borrar = page.get_by_role("button", name="Borrar", exact=True)

    # Esc cancela y el foco vuelve al botón que abrió el modal.
    borrar.click()
    modal = page.get_by_role("dialog", name="¿Borrar esta sesión?")
    expect(modal).to_be_visible()
    expect(modal).to_contain_text("1 h de «VPC»")
    expect(modal.get_by_role("button", name="Cancelar")).to_be_focused()  # destructiva: empieza en Cancelar
    page.keyboard.press("Escape")
    expect(modal).to_have_count(0)
    expect(borrar).to_be_focused()
    assert len(api.get("/sessions")) == 1

    # Clic fuera de la caja también cancela.
    borrar.click()
    page.mouse.click(5, 5)
    expect(modal).to_have_count(0)
    assert len(api.get("/sessions")) == 1

    borrar.click()
    modal.get_by_role("button", name="Borrar sesión").click()
    expect(page.locator(".toast")).to_contain_text("Sesión borrada")
    assert api.get("/sessions") == []


def test_borrar_examen_con_casilla_para_sus_preguntas(page: Page, api, reset):
    exam = {"id": 1, "taken_on": today(), "tool_id": None, "name": "Set 1", "questions_total": 65,
            "duration_minutes": 120, "score_pct": 70.0, "is_retake": False, "notes": ""}
    q = dict(_due_mistake(), exam_id=1)
    reset(exams=[exam], mistakes=[q])
    goto(page, "/examenes")
    page.locator(".exam-row").get_by_role("button", name="Borrar").click()
    modal = page.get_by_role("dialog", name="¿Borrar este examen?")
    casilla = modal.get_by_label(re.compile("Borrar también su pregunta anotada"))
    expect(casilla).not_to_be_checked()  # por defecto se conservan
    modal.get_by_role("button", name="Borrar examen").click()
    expect(page.locator(".toast")).to_contain_text("Examen borrado")
    assert api.get("/exams") == []
    assert len(api.get("/mistakes")) == 1, "sin marcar la casilla, la pregunta se queda en Errores"


def test_cancelar_formulario_con_cambios_pide_descartar(page: Page):
    goto(page, "/errores")
    # Vacío: se cierra sin preguntar.
    page.get_by_role("button", name="+ Anotar pregunta").click()
    page.get_by_role("button", name="Cerrar").click()
    expect(page.get_by_role("textbox", name="Pregunta", exact=True)).to_have_count(0)

    page.get_by_role("button", name="+ Anotar pregunta").click()
    page.get_by_label("Pregunta", exact=True).fill("Diferencia entre SG y NACL")
    page.get_by_role("button", name="Cerrar").click()
    modal = page.get_by_role("dialog", name="¿Descartar lo que escribiste?")
    modal.get_by_role("button", name="Seguir editando").click()
    # get_by_role y no get_by_label: con texto adentro, el <label> que envuelve al textarea
    # incluye ese texto y la búsqueda exacta deja de coincidir.
    expect(page.get_by_role("textbox", name="Pregunta", exact=True)).to_have_value("Diferencia entre SG y NACL")

    page.get_by_role("button", name="Cerrar").click()
    modal.get_by_role("button", name="Descartar cambios").click()
    expect(page.get_by_role("textbox", name="Pregunta", exact=True)).to_have_count(0)


def test_restaurar_muestra_que_trae_el_respaldo(page: Page, api, reset, tmp_path):
    import json

    backup = reset(study_sessions=[_session(today())])
    f = tmp_path / "respaldo.json"
    f.write_text(json.dumps(backup))
    reset()  # ahora no hay sesiones; el archivo trae una
    goto(page, "/ajustes")
    page.locator("input[type=file]").set_input_files(str(f))
    modal = page.get_by_role("dialog", name="¿Reemplazar todos tus datos?")
    expect(modal).to_contain_text("1 proyecto: 1 sesión, 0 exámenes, 0 preguntas y 0 lecciones")
    modal.get_by_role("button", name="Cancelar").click()
    assert api.get("/sessions") == [], "cancelar no restaura nada"

    page.locator("input[type=file]").set_input_files(str(f))
    modal.get_by_role("button", name="Reemplazar datos").click()
    expect(page.locator(".note")).to_contain_text("Restaurado: 1 sesión")
    assert len(api.get("/sessions")) == 1


# --- Proyectos ---------------------------------------------------------------------


def _switcher(page: Page):
    return page.get_by_role("button", name=re.compile("Cambiar de proyecto"))


def _switch(page: Page, code: str) -> None:
    _switcher(page).click()
    page.get_by_role("group", name="Proyectos").get_by_role("button", name=re.compile(f"^{code}")).click()
    expect(_switcher(page)).to_contain_text(code)


def _new_project(api, code="DOP-C02", **extra) -> dict:
    return api.post("/projects", {"code": code, "domains": [{"name": "Automatización", "weight": 1}], **extra})


def test_crear_proyecto_y_separar_datos(page: Page, api, reset):
    reset(study_sessions=[_session(today())])
    goto(page, "/")
    _switcher(page).click()
    page.get_by_role("link", name="+ Nuevo proyecto").click()
    page.get_by_label("Plantilla (opcional)").select_option("DOP-C02")
    expect(page.get_by_label("Nombre del proyecto")).to_have_value("DOP-C02")  # sugerido, se puede cambiar
    expect(page.get_by_text("6 temas; los pesos suman 100 %")).to_be_visible()
    page.get_by_label("Herramientas").select_option(label="Copiar las de SAA-C03")
    page.get_by_role("button", name="Crear proyecto").click()

    # Queda abierto el nuevo, en su inicio y vacío.
    expect(page.locator(".toast")).to_contain_text("Proyecto creado")
    expect(page.locator(".hero .goal")).to_have_text("DOP-C02")
    expect(page.locator(".stat-strip")).to_contain_text("0 sesiones")
    expect(page).to_have_title("Inicio · DOP-C02 · Certi-Tracker")

    # Sus herramientas se copiaron y sus dominios son los suyos.
    goto(page, "/sesiones")
    expect(page.get_by_text("Aún no hay sesiones")).to_be_visible()
    expect(page.get_by_label("Dominio").locator("option")).to_have_count(7)
    expect(page.get_by_label(re.compile("^Herramienta")).locator("option")).to_have_count(9)

    # Al cambiar se queda en la misma sección, con los datos del otro.
    _switch(page, "SAA-C03")
    expect(page.locator("tr", has_text="VPC")).to_be_visible()
    expect(page).to_have_url(re.compile("/sesiones$"))


def test_proyecto_abierto_se_recuerda(page: Page, api, browser):
    _new_project(api)
    goto(page, "/")
    _switch(page, "DOP-C02")
    page.wait_for_load_state("networkidle")
    page.reload()
    expect(_switcher(page)).to_contain_text("DOP-C02")
    ctx = browser.new_context()
    other = ctx.new_page()
    goto(other, "/")
    expect(_switcher(other)).to_contain_text("DOP-C02")

    # Cambiar en una pestaña no mueve a la otra, ni siquiera al guardar.
    _switch(other, "SAA-C03")
    other.wait_for_load_state("networkidle")
    goto(page, "/errores")
    page.get_by_role("button", name="+ Anotar pregunta").click()
    page.get_by_label("Pregunta", exact=True).fill("Blue/green en ECS")
    page.get_by_role("button", name="Guardar", exact=True).click()
    expect(page.locator(".qrow")).to_have_count(1)
    goto(other, "/errores")
    expect(other.locator(".qrow")).to_have_count(0)
    ctx.close()


def test_temporizador_de_otro_proyecto(page: Page, api):
    _new_project(api)
    goto(page, "/sesiones")
    page.get_by_role("button", name="Iniciar temporizador").click()
    expect(page.get_by_text("Estudiando")).to_be_visible()
    _switch(page, "DOP-C02")
    expect(page.get_by_text("Estudiando en SAA-C03")).to_be_visible()
    expect(page.locator(".nav .timer-pill")).to_be_visible()
    page.get_by_role("button", name="Ir a SAA-C03").click()
    page.get_by_role("button", name="Terminar y guardar").click()
    page.get_by_role("button", name="Guardar sesión").click()
    expect(page.locator(".toast")).to_contain_text("Sesión guardada")


def test_selector_de_proyecto_con_teclado(page: Page, api):
    _new_project(api)
    goto(page, "/")
    _switcher(page).focus()
    page.keyboard.press("Enter")
    menu = page.get_by_role("group", name="Proyectos")
    expect(menu.get_by_role("button", name=re.compile("^SAA-C03"))).to_be_focused()
    page.keyboard.press("Escape")
    expect(menu).to_have_count(0)
    expect(_switcher(page)).to_be_focused()
    page.keyboard.press("Enter")
    page.keyboard.press("Tab")
    page.keyboard.press("Enter")
    expect(_switcher(page)).to_contain_text("DOP-C02")
    _switcher(page).click()
    page.locator(".hero").click()
    expect(menu).to_have_count(0)


def test_editar_y_borrar_proyecto(page: Page, api):
    _new_project(api)
    goto(page, "/proyectos")
    expect(page.locator(".project-row")).to_have_count(2)
    page.get_by_role("button", name="Editar DOP-C02").click()
    page.get_by_label("Nombre del proyecto").fill("saa-c03")
    page.get_by_role("button", name="Guardar cambios").click()
    expect(page.locator(".error")).to_have_text("Ya tienes un proyecto llamado «SAA-C03»")
    page.get_by_label("Nombre del proyecto").fill("DevOps")
    page.get_by_role("button", name="Guardar cambios").click()
    expect(page.locator(".project-row", has_text="DevOps")).to_be_visible()

    # Borrar el proyecto abierto deja abierto el que queda.
    _switch(page, "DevOps")
    page.get_by_role("button", name="Borrar DevOps").click()
    modal = page.get_by_role("dialog", name="¿Borrar el proyecto DevOps?")
    expect(modal).to_contain_text("0 sesiones")
    modal.get_by_role("button", name="Borrar proyecto").click()
    expect(page.locator(".toast")).to_contain_text("Proyecto borrado")
    expect(_switcher(page)).to_contain_text("SAA-C03")
    expect(page.locator(".project-row")).to_have_count(1)
    # El último no se puede borrar.
    expect(page.get_by_role("button", name=re.compile("^Borrar"))).to_have_count(0)


def test_proyecto_con_nombre_y_temas_propios(page: Page, api):
    goto(page, "/proyectos?nuevo")
    nombre = "Inglés C1 para la entrevista de marzo"
    page.get_by_label("Nombre del proyecto").fill(nombre)
    # Una plantilla rellena lo vacío, pero no pisa el nombre; al quitarla se va lo que trajo.
    page.get_by_label("Plantilla (opcional)").select_option("CKA")
    expect(page.get_by_label("Nombre del proyecto")).to_have_value(nombre)
    expect(page.get_by_text("5 temas; los pesos suman 100 %")).to_be_visible()
    page.get_by_label("Plantilla (opcional)").select_option("")
    temas = page.get_by_label("Temas o dominios (opcional)")
    expect(temas).to_have_value("")
    temas.fill("Comprensión oral 25 %\nEscritura: 37,5%\nGramática B2-C1")
    page.get_by_role("button", name="Crear proyecto").click()
    expect(page.locator(".hero .goal")).to_have_text(nombre)
    project = api.get("/projects")[1]
    assert [(d["name"], d["weight"]) for d in project["domains"]] == [
        ("Comprensión oral", 0.25), ("Escritura", 0.375), ("Gramática B2-C1", 0)]

    # Un nombre largo cabe en todas las páginas, también en móvil.
    for width in (1366, 390):
        page.set_viewport_size({"width": width, "height": 860})
        for path in PAGES:
            goto(page, path)
            assert page.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth") <= 0, path

    # Y se cambia desde Ajustes.
    goto(page, "/ajustes")
    page.get_by_label("Nombre del proyecto").fill("Inglés")
    page.get_by_role("button", name="Guardar cambios").click()
    expect(_switcher(page)).to_contain_text("Inglés")


def test_proyecto_solo_con_nombre(page: Page, api):
    goto(page, "/proyectos?nuevo")
    page.get_by_label("Nombre del proyecto").fill("Dibujo")
    page.get_by_role("button", name="Crear proyecto").click()
    expect(page.locator(".hero .goal")).to_have_text("Dibujo")
    goto(page, "/ajustes")
    expect(page.get_by_text("Este proyecto aún no tiene dominios")).to_be_visible()
    page.get_by_label("Nuevo dominio").fill("Perspectiva")
    page.get_by_role("button", name="Agregar").first.click()
    expect(page.get_by_label("Código")).to_have_value("D1")


def _days_ago(n: int) -> str:
    from datetime import date, timedelta

    return str(date.fromisoformat(today()) - timedelta(days=n))


def test_racha_crece_hacia_la_derecha(page: Page, api, reset):
    cells = page.locator(".streak-days span")
    state = lambda: cells.evaluate_all("els => els.map(e => e.className.trim())")  # noqa: E731
    reset(study_sessions=[{**_session(_days_ago(n)), "id": n} for n in (1, 2, 3)])
    goto(page, "/")
    assert state() == ["on"] * 3 + ["today"] + [""] * 10  # hoy es el siguiente por llenar
    reset(study_sessions=[{**_session(_days_ago(n)), "id": n + 1} for n in range(4)])
    goto(page, "/")
    assert state() == ["on"] * 3 + ["on today"] + [""] * 10
    reset(study_sessions=[{**_session(_days_ago(n)), "id": n + 1} for n in range(20)])
    goto(page, "/")
    assert state() == ["on"] * 13 + ["on today"]


def test_grafica_se_recorre_por_semanas(page: Page, api, reset):
    reset(study_sessions=[{**_session(_days_ago(n)), "id": n} for n in (1, 2, 9)])
    goto(page, "/")
    label = page.locator(".week-label")
    older = page.get_by_role("button", name="7 días anteriores")
    newer = page.get_by_role("button", name="7 días siguientes")
    bars = page.locator(".chart svg path")
    expect(label).to_contain_text("Últimos 7 días")
    expect(label).to_contain_text("2 h en total")
    expect(bars).to_have_count(2)
    expect(newer).to_have_attribute("aria-disabled", "true")

    older.focus()
    page.keyboard.press("Enter")
    expect(label).to_contain_text("1 h en total")
    expect(bars).to_have_count(1)
    expect(older).to_have_attribute("aria-disabled", "true")  # no hay nada más viejo
    expect(older).to_be_focused()
    page.get_by_role("button", name="Volver a hoy").click()
    expect(label).to_contain_text("Últimos 7 días")
