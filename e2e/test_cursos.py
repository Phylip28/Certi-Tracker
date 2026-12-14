"""Proyectos de tipo curso: temario, prácticas, inicio y cambio de tipo."""

from datetime import date, timedelta

import pytest
from playwright.sync_api import Page, expect

from conftest import BASE_URL, goto, today

COURSE_PAGES = ["/", "/sesiones", "/contenido", "/practicas", "/ajustes", "/ajustes/herramientas", "/proyectos", "/proyectos?nuevo"]
MODULES = [
    {"name": "Primeros pasos", "lessons": ["Crear la clave", "Primer mensaje"]},
    {"name": "Herramientas", "lessons": ["Definir una herramienta", "Encadenar llamadas"]},
]


def _course(api, modules=MODULES, **extra) -> dict:
    p = api.post("/projects", {"code": "Claude Developer", "kind": "curso", "modules": modules, **extra})
    api.post(f"/projects/{p['id']}/activate")
    return p


def _nav(page: Page):
    return page.get_by_role("navigation", name="Secciones").get_by_role("link")


def _overflow(page: Page) -> int:
    return page.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")


def test_crear_curso_pegando_el_temario(page: Page, api):
    goto(page, "/proyectos?nuevo")
    page.get_by_role("radio", name="Curso").check()
    expect(page.get_by_label("Plantilla (opcional)")).to_have_count(0)
    page.get_by_label("Nombre del proyecto").fill("Claude Developer")
    temario = page.get_by_label("Temario (opcional)")
    temario.fill("- Suelta\nModulo")
    page.get_by_role("button", name="Crear proyecto").click()
    expect(page.locator(".error")).to_contain_text("«Suelta» no tiene módulo")
    # Con viñetas, con sangría y con líneas vacías de por medio.
    temario.fill("Primeros pasos\n- Crear la clave\n\n• Primer mensaje\n\nHerramientas\n\tDefinir una herramienta\n")
    expect(page.get_by_text("2 módulos con 3 lecciones.")).to_be_visible()
    page.get_by_role("button", name="Crear proyecto").click()

    expect(page.locator(".hero .goal")).to_have_text("Claude Developer")
    expect(_nav(page)).to_have_text(["Inicio", "Sesiones", "Contenido", "Prácticas"])
    expect(page.locator(".hero")).to_contain_text("0 de 3 lecciones")
    assert [d["name"] for d in api.get("/projects")[1]["domains"]] == ["Primeros pasos", "Herramientas"]


def test_temario_como_lista_anidada(page: Page, api):
    _course(api, [])
    goto(page, "/contenido")
    page.get_by_role("button", name="Pegar temario").click()
    page.get_by_label("Temario").fill("  - A\n    - a1\n    - a2\n  - B\n    - b1")
    expect(page.get_by_text("2 módulos con 3 lecciones.")).to_be_visible()
    page.get_by_role("button", name="Agregar al temario").click()
    expect(page.locator(".module-name")).to_have_text(["A", "B"])


def test_marcar_lecciones_y_ver_el_avance(page: Page, api):
    _course(api, exam_date=str(date.fromisoformat(today()) + timedelta(days=21)))
    goto(page, "/contenido")
    # Solo se abre el módulo por el que vas.
    expect(page.get_by_role("checkbox")).to_have_count(2)
    page.get_by_role("checkbox", name="Crear la clave").check()
    expect(page.locator(".lesson.next")).to_contain_text("Primer mensaje")
    page.get_by_role("checkbox", name="Primer mensaje").press("Space")
    expect(page.locator(".module-count").first).to_have_text("✓ Completo")
    expect(page.locator(".lesson.next")).to_contain_text("Definir una herramienta")  # se abrió el siguiente
    expect(page.locator(".course-progress")).to_contain_text("2 de 4 lecciones vistas")

    _nav(page).filter(has_text="Inicio").click()
    hero = page.locator(".hero")
    expect(hero.get_by_role("meter")).to_have_attribute("aria-valuenow", "50")
    expect(hero).to_contain_text("días para la fecha meta")
    expect(hero).to_contain_text("Faltan 2 lecciones: una por semana.")
    expect(hero).to_contain_text("Sigue en Herramientas")
    hero.get_by_role("button", name="Marcar como vista").click()
    expect(hero.get_by_role("link", name="Encadenar llamadas")).to_be_visible()
    hero.get_by_role("button", name="Marcar como vista").click()
    expect(hero).to_contain_text("Curso terminado")
    expect(hero.get_by_role("button")).to_have_count(0)


def test_clics_seguidos_no_se_pierden(page: Page, api):
    _course(api, [{"name": "A", "lessons": [f"L{i}" for i in range(8)]}])
    goto(page, "/contenido")
    page.evaluate("document.querySelectorAll('.lesson input').forEach(e => e.click())")
    expect(page.locator(".course-progress")).to_contain_text("8 de 8")
    for _ in range(50):  # se guardan en fila
        if api.get("/stats/dashboard")["course"]["lessons_done"] == 8:
            break
        page.wait_for_timeout(100)
    goto(page, "/contenido")
    expect(page.locator(".course-progress")).to_contain_text("8 de 8")


def test_marca_que_falla_se_deshace(page: Page, api):
    _course(api)
    goto(page, "/contenido")
    page.route("**/api/lessons/*", lambda r: r.fulfill(status=500, body="x"))
    box = page.get_by_role("checkbox", name="Crear la clave")
    box.click()
    expect(page.locator(".error")).to_contain_text("El servidor falló")
    expect(box).not_to_be_checked()


def test_editar_temario(page: Page, api):
    _course(api)
    goto(page, "/contenido")
    page.get_by_role("button", name="Editar temario").click()
    name = page.get_by_label("Nombre de la lección Crear la clave")
    name.fill("Crear la clave de la API")
    name.press("Enter")
    expect(page.locator(".toast")).to_contain_text("Cambios guardados")

    down = page.get_by_role("button", name="Bajar Crear la clave de la API")
    down.focus()
    page.keyboard.press("Enter")
    expect(down).to_have_attribute("aria-disabled", "true")
    expect(down).to_be_focused()

    page.get_by_label("Nueva lección").fill("Costos")
    page.get_by_label("Nueva lección").press("Enter")
    expect(page.get_by_label("Nombre de la lección Costos")).to_be_visible()
    page.get_by_role("button", name="Bajar el módulo Primeros pasos").click()
    expect(page.locator(".module-name")).to_have_text(["Herramientas", "Primeros pasos"])
    page.get_by_label("Nuevo módulo").fill("Agentes")
    page.get_by_role("button", name="Agregar módulo").click()
    expect(page.locator(".module-name")).to_have_count(3)

    page.get_by_role("button", name="Borrar el módulo Primeros pasos").click()
    expect(page.get_by_role("dialog")).to_contain_text("se borra con sus 3 lecciones")
    page.get_by_role("button", name="Borrar módulo", exact=True).click()
    expect(page.locator(".module-name")).to_have_text(["Herramientas", "Agentes"])
    page.get_by_role("button", name="Terminar edición").click()
    expect(page.locator(".course-progress")).to_contain_text("0 de 2")


def test_practicas(page: Page, api):
    _course(api)
    goto(page, "/practicas")
    page.get_by_role("button", name="+ Nueva práctica").click()
    page.get_by_label("Qué vas a construir").fill("Chatbot")
    page.get_by_label("Enlace (opcional)").fill("github.com/yo/bot")
    page.get_by_label("Módulo").select_option(label="Herramientas")
    page.get_by_role("button", name="Agregar práctica").click()
    link = page.get_by_role("link", name="github.com/yo/bot")
    expect(link).to_have_attribute("href", "https://github.com/yo/bot")

    page.get_by_role("button", name="Empezar: Chatbot").click()
    step = page.get_by_role("button", name="Marcar hecha: Chatbot")
    expect(step).to_be_focused()  # el foco acompaña a la fila
    step.click()
    expect(page.get_by_role("heading", name="Hechas")).to_be_visible()

    page.get_by_role("button", name="Editar Chatbot").click()
    page.get_by_label("Enlace (opcional)").fill("javascript:alert(1)")
    page.get_by_role("button", name="Guardar cambios").click()
    expect(page.locator(".error")).to_contain_text("debe ser una página web")
    page.get_by_role("button", name="Cancelar").click()
    page.get_by_role("button", name="Descartar cambios").click()
    _nav(page).filter(has_text="Inicio").click()
    expect(page.locator(".card", has=page.get_by_role("heading", name="Prácticas"))).to_contain_text("1 hecha")
    goto(page, "/practicas")
    page.get_by_role("button", name="Borrar Chatbot").click()
    page.get_by_role("button", name="Borrar práctica", exact=True).click()
    expect(page.get_by_text("Aún no hay prácticas")).to_be_visible()


def test_convertir_certificacion_en_curso_y_volver(page: Page, api):
    api.post("/exams", {"taken_on": today(), "questions_total": 65, "score_pct": 70})
    goto(page, "/ajustes")
    kind = page.get_by_label("Tipo de proyecto")
    kind.select_option("curso")
    expect(page.get_by_text("Exámenes y Errores se ocultan")).to_be_visible()
    expect(page.get_by_label("Fecha meta")).to_be_visible()
    page.get_by_role("button", name="Guardar cambios").click()
    expect(_nav(page)).to_have_text(["Inicio", "Sesiones", "Contenido", "Prácticas"])
    expect(page.get_by_role("heading", name="Dominios")).to_have_count(0)

    # Los dominios ya son módulos, y las secciones del otro tipo llevan al inicio.
    goto(page, "/contenido")
    expect(page.locator(".module-name")).to_have_count(4)
    goto(page, "/examenes")
    expect(page).to_have_url(BASE_URL + "/")
    goto(page, "/sesiones")
    expect(page.get_by_label("Módulo")).to_be_visible()

    goto(page, "/ajustes")
    page.get_by_label("Tipo de proyecto").select_option("certificacion")
    page.get_by_role("button", name="Guardar cambios").click()
    expect(_nav(page).nth(2)).to_have_text("Exámenes")
    goto(page, "/examenes")
    expect(page.locator(".exam-row")).to_have_count(1)
    goto(page, "/contenido")
    expect(page).to_have_url(BASE_URL + "/")


def test_cambiar_de_proyecto_desde_una_seccion_que_no_tiene(page: Page, api):
    api.post("/projects", {"code": "Curso", "kind": "curso"})
    goto(page, "/examenes")
    page.locator(".switcher-btn").click()
    page.locator(".switcher-list").get_by_role("button", name="Curso").click()
    expect(page.locator(".hero .goal")).to_have_text("Curso")
    expect(page.locator(".hero")).to_contain_text("Agrega el temario")


@pytest.mark.parametrize("width", [1366, 390, 360])
def test_curso_sin_desborde(page: Page, api, width: int):
    long = "Una lección con un nombre bastante largo que explica en detalle todo lo que cubre " * 2
    p = _course(api, [{"name": long[:118], "lessons": [long.strip()[:198], "x" * 120]}], exam_date=today())
    page.set_viewport_size({"width": width, "height": 800})
    goto(page, "/practicas")
    page.evaluate(
        """([id, t]) => fetch('/api/practices', {method: 'POST', headers: {'Content-Type': 'application/json', 'X-Project-Id': id},
            body: JSON.stringify({title: t, url: 'https://github.com/' + 'a'.repeat(150)})})""",
        [str(p["id"]), long[:190]],
    )
    for path in COURSE_PAGES:
        goto(page, path)
        assert _overflow(page) <= 0, f"{path} se desborda a {width}px"
    goto(page, "/contenido")
    page.get_by_role("button", name="Editar temario").click()
    assert _overflow(page) <= 0
