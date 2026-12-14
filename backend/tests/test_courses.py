"""Cursos: temario por módulos, prácticas y cambio de tipo."""

import pytest


@pytest.fixture()
def course(client):
    """Curso abierto en todas las peticiones de `client`."""
    p = client.post("/api/projects", json={"code": "Claude Developer", "kind": "curso"}).json()
    client.headers["X-Project-Id"] = str(p["id"])
    return p


def paste(client, *modules):
    r = client.post("/api/lessons/bulk", json={"modules": [{"name": n, "lessons": ls} for n, ls in modules]})
    assert r.status_code == 200, r.text
    return r.json()


def titles(client):
    names = {d["id"]: d["name"] for d in client.get("/api/domains").json()}
    return [(names[x["domain_id"]], x["title"]) for x in client.get("/api/lessons").json()]


def test_paste_syllabus_and_paste_it_again(client, course):
    assert paste(client, ("Inicio", ["Instalar", "Quiz", "Quiz"]), ("API", ["Mensajes"])) == {
        "modules": 2, "lessons": 4, "skipped": 0,
    }
    # El temario creció: lo que ya estaba no se repite y lo nuevo queda al final de su módulo.
    assert paste(client, ("inicio", ["Instalar", "Quiz", "Quiz", "Claves"]), ("Vacío", [])) == {
        "modules": 1, "lessons": 1, "skipped": 3,
    }
    assert titles(client) == [
        ("Inicio", "Instalar"), ("Inicio", "Quiz"), ("Inicio", "Quiz"), ("Inicio", "Claves"), ("API", "Mensajes"),
    ]
    for bad in ([], [{"name": " "}], [{"name": "A", "lessons": ["  "]}]):
        assert client.post("/api/lessons/bulk", json={"modules": bad}).status_code == 422


def test_lessons_crud_and_order(client, course):
    paste(client, ("A", ["a1", "a2"]), ("B", ["b1"]))
    a, b = client.get("/api/domains").json()
    a1, a2, b1 = client.get("/api/lessons").json()

    done = client.patch(f"/api/lessons/{a1['id']}", json={"done": True}).json()
    assert done["done_at"]
    # Marcarla otra vez no cambia cuándo la viste.
    again = client.patch(f"/api/lessons/{a1['id']}", json={"done": True, "title": " a uno "}).json()
    assert again["title"] == "a uno" and again["done_at"][:26] == done["done_at"][:26]  # SQLite no guarda la zona
    assert client.patch(f"/api/lessons/{a1['id']}", json={"done": False}).json()["done_at"] is None

    assert client.post(f"/api/lessons/{a2['id']}/move", json={"delta": -1}).status_code == 204
    assert client.post(f"/api/lessons/{a2['id']}/move", json={"delta": -1}).status_code == 204  # ya es la primera
    assert client.post(f"/api/domains/{b['id']}/move", json={"delta": -1}).status_code == 204
    assert titles(client) == [("B", "b1"), ("A", "a2"), ("A", "a uno")]
    assert client.post(f"/api/lessons/{a2['id']}/move", json={"delta": 5}).status_code == 422

    new = client.post("/api/lessons", json={"domain_id": a["id"], "title": "a3"}).json()
    assert titles(client)[-1] == ("A", "a3")
    assert client.delete(f"/api/lessons/{new['id']}").status_code == 204
    # Borrar el módulo se lleva sus lecciones, y un curso puede quedarse sin módulos.
    for d in (a, b):
        assert client.delete(f"/api/domains/{d['id']}").status_code == 204
    assert client.get("/api/lessons").json() == []


def test_practices(client, course):
    paste(client, ("A", []))
    module = client.get("/api/domains").json()[0]["id"]
    p = client.post("/api/practices", json={"title": "Chatbot", "domain_id": module, "url": "github.com/yo/bot"}).json()
    assert (p["status"], p["url"], p["notes"]) == ("pendiente", "https://github.com/yo/bot", "")
    p = client.patch(f"/api/practices/{p['id']}", json={"status": "en_curso"}).json()
    assert (p["status"], p["url"], p["domain_id"]) == ("en_curso", "https://github.com/yo/bot", module)
    assert client.patch(f"/api/practices/{p['id']}", json={"url": ""}).json()["url"] is None
    for bad in ({"url": "javascript:alert(1)"}, {"status": "x"}, {"title": " "}, {"title": None}, {"domain_id": 99999}):
        assert client.patch(f"/api/practices/{p['id']}", json=bad).status_code == 422, bad
    # Sin módulo, la práctica se conserva.
    client.delete(f"/api/domains/{module}")
    assert client.get("/api/practices").json()[0]["domain_id"] is None
    assert client.delete(f"/api/practices/{p['id']}").status_code == 204
    assert client.get("/api/practices").json() == []


def test_courses_are_isolated(client, course):
    paste(client, ("A", ["a1"]))
    lesson = client.get("/api/lessons").json()[0]
    practice = client.post("/api/practices", json={"title": "P"}).json()
    other = {"X-Project-Id": str(client.get("/api/projects").json()[0]["id"])}
    assert client.get("/api/lessons", headers=other).json() == []
    assert client.get("/api/practices", headers=other).json() == []
    for path in (f"lessons/{lesson['id']}", f"practices/{practice['id']}"):
        assert client.patch(f"/api/{path}", json={"title": "x"}, headers=other).status_code == 404
        assert client.delete(f"/api/{path}", headers=other).status_code == 404
    assert client.post(f"/api/lessons/{lesson['id']}/move", json={"delta": 1}, headers=other).status_code == 404
    assert client.post(f"/api/domains/{lesson['domain_id']}/move", json={"delta": 1}, headers=other).status_code == 404
    for path, body in (("lessons", {"title": "x"}), ("practices", {"title": "x"})):
        r = client.post(f"/api/{path}", json={**body, "domain_id": lesson["domain_id"]}, headers=other)
        assert r.status_code == 422
