"""Proyectos: cada certificación ve solo lo suyo."""

from datetime import datetime, timedelta

import pytest

from app.db import SessionLocal
from app.seed import seed


@pytest.fixture()
def saa(client):
    return client.get("/api/projects").json()[0]


def from_template(client, code):
    """Lo mismo que hace el formulario: la plantilla solo rellena los campos."""
    t = next(t for t in client.get("/api/projects/templates").json() if t["code"] == code)
    return {k: v for k, v in t.items() if k != "provider"}


@pytest.fixture()
def dop(client, saa):
    r = client.post(
        "/api/projects",
        json={**from_template(client, "DOP-C02"), "code": " DOP-C02 ", "copy_tools_from": saa["id"]},
    )
    assert r.status_code == 201, r.text
    return r.json()


def in_project(p):
    return {"X-Project-Id": str(p["id"])}


SESSION = {"started_at": "2026-12-01T15:00:00Z", "minutes": 60, "kind": "teoria"}
EXAM = {"taken_on": "2026-12-05", "questions_total": 65, "score_pct": 70}


def test_create_from_template(client, saa, dop):
    assert dop["days_to_exam"] is None
    assert dop["code"] == "DOP-C02" and not dop["is_active"]
    assert (dop["exam_questions"], dop["exam_minutes"]) == (75, 180)
    assert len(dop["domains"]) == 6 and round(sum(d["weight"] for d in dop["domains"]), 2) == 1
    mine = client.get("/api/tools", headers=in_project(saa)).json()
    copied = client.get("/api/tools", headers=in_project(dop)).json()
    assert [t["name"] for t in copied] == [t["name"] for t in mine]
    assert {t["id"] for t in copied}.isdisjoint(t["id"] for t in mine)
    assert all(t["phase"] == "" for t in copied)


def test_templates(client):
    templates = client.get("/api/projects/templates").json()
    assert len({t["provider"] for t in templates}) >= 3  # no solo AWS
    for i, t in enumerate(templates):
        assert round(sum(d["weight"] for d in t["domains"]), 6) == 1
        # El nombre es libre, y de una misma plantilla pueden salir varios proyectos.
        for n in range(2):
            r = client.post("/api/projects", json={**from_template(client, t["code"]), "code": f"Intento {i}-{n}"})
            assert r.status_code == 201 and len(r.json()["domains"]) == len(t["domains"])


def test_free_name_and_own_domains(client):
    body = {"code": "Inglés C1 para la entrevista de marzo", "domains": [{"name": "Listening", "weight": 0.5}, {"name": "Writing"}]}
    p = client.post("/api/projects", json=body).json()
    assert p["code"] == body["code"] and p["name"] == ""
    assert [(d["code"], d["name"], d["weight"]) for d in p["domains"]] == [("D1", "Listening", 0.5), ("D2", "Writing", 0)]
    assert client.patch(f"/api/projects/{p['id']}", json={"name": "Cambridge"}).json()["name"] == "Cambridge"
    assert client.patch(f"/api/projects/{p['id']}", json={"name": ""}).json()["name"] == ""


def test_create_validation(client, dop):
    bad = lambda **b: client.post("/api/projects", json={"code": "X", **b}).status_code  # noqa: E731
    assert bad(code="dop-c02") == 409
    assert bad(code="  ") == 422
    assert bad(code="x" * 61) == 422
    assert bad(domains=[{"name": "Redes"}, {"name": " redes "}]) == 422
    assert bad(domains=[{"name": "  "}]) == 422
    assert bad(domains=[{"name": "Redes", "weight": 2}]) == 422
    assert bad(copy_tools_from=999) == 404
    assert len(client.get("/api/projects").json()) == 2


def test_blank_project_works_empty(client, saa):
    p = client.post("/api/projects", json={"code": "B2", "name": "Inglés B2"}).json()
    h = in_project(p)
    assert p["domains"] == [] and p["exam_questions"] is None
    assert client.get("/api/stats/dashboard", headers=h).json()["certification"]["code"] == "B2"
    assert client.get("/api/confidence", headers=h).json()["readiness"] is None
    assert client.get("/api/tools", headers=h).json() == []
    assert client.post("/api/domains", headers=h, json={"name": "Listening"}).json()["code"] == "D1"


def test_data_is_isolated(client, saa, dop):
    a, b = in_project(saa), in_project(dop)
    today = datetime.now().date()
    client.post("/api/sessions", headers=b, json=SESSION)
    client.post("/api/exams", headers=b, json=EXAM)
    client.post("/api/mistakes", headers=b, json={"question": "q"})
    client.post("/api/deadlines", headers=b, json={"label": "x", "due_on": str(today + timedelta(days=9))})

    for path in ("sessions", "exams", "mistakes", "deadlines"):
        assert client.get(f"/api/{path}", headers=a).json() == [], path
        assert len(client.get(f"/api/{path}", headers=b).json()) == 1, path
    da, db = (client.get("/api/stats/dashboard", headers=h).json() for h in (a, b))
    assert (da["totals"]["minutes"], da["exams_count"], da["mistakes_total"], da["upcoming"]) == (0, 0, 0, [])
    assert (db["totals"]["minutes"], db["exams_count"], db["mistakes_total"], len(db["upcoming"])) == (60, 1, 1, 1)
    assert da["readiness"] is None and db["readiness"] == pytest.approx(0.7)

    out = {p["code"]: p for p in client.get("/api/projects").json()}
    assert (out["DOP-C02"]["minutes"], out["DOP-C02"]["exams_count"], out["DOP-C02"]["questions_count"]) == (60, 1, 1)
    assert out["SAA-C03"]["sessions_count"] == 0


def test_cannot_touch_or_reference_other_project(client, saa, dop):
    a, b = in_project(saa), in_project(dop)
    s = client.post("/api/sessions", headers=b, json=SESSION).json()
    e = client.post("/api/exams", headers=b, json=EXAM).json()
    tool = client.get("/api/tools", headers=b).json()[0]
    domain = dop["domains"][0]

    assert client.patch(f"/api/sessions/{s['id']}", headers=a, json={"topic": "x"}).status_code == 404
    assert client.delete(f"/api/sessions/{s['id']}", headers=a).status_code == 404
    assert client.get(f"/api/exams/{e['id']}", headers=a).status_code == 404
    assert client.put(f"/api/exams/{e['id']}", headers=a, json=EXAM).status_code == 404
    assert client.delete(f"/api/tools/{tool['id']}", headers=a).status_code == 404
    assert client.delete(f"/api/domains/{domain['id']}", headers=a).status_code == 404

    assert client.post("/api/sessions", headers=a, json={**SESSION, "tool_id": tool["id"]}).status_code == 422
    assert client.post("/api/sessions", headers=a, json={**SESSION, "domain_id": domain["id"]}).status_code == 422
    assert client.post("/api/mistakes", headers=a, json={"question": "q", "exam_id": e["id"]}).status_code == 422
    assert client.get("/api/sessions", headers={"X-Project-Id": "999"}).status_code == 404


def test_single_timer_across_projects(client, saa, dop):
    s = client.post("/api/sessions/start", headers=in_project(dop), json={"topic": "CI/CD"}).json()
    r = client.post("/api/sessions/start", headers=in_project(saa), json={})
    assert r.status_code == 409 and "DOP-C02" in r.json()["detail"]
    # Se ve desde cualquier proyecto, y dice de cuál es.
    active = client.get("/api/sessions/active", headers=in_project(saa)).json()
    assert (active["id"], active["certification_id"]) == (s["id"], dop["id"])
    assert client.delete(f"/api/projects/{dop['id']}").status_code == 409


def test_activate_sets_default(client, saa, dop):
    assert client.get("/api/domains").json() == saa["domains"]
    assert client.post(f"/api/projects/{dop['id']}/activate").status_code == 204
    assert [p["is_active"] for p in client.get("/api/projects").json()] == [False, True]
    assert client.get("/api/domains").json() == dop["domains"]


def test_update(client, saa, dop):
    url = f"/api/projects/{saa['id']}"
    r = client.patch(url, json={"code": "SAA", "exam_date": "2027-01-20", "exam_questions": None}).json()
    assert (r["code"], r["exam_date"], r["exam_questions"], r["name"]) == ("SAA", "2027-01-20", None, saa["name"])
    assert client.patch(url, json={"code": "DOP-C02"}).status_code == 409
    assert client.patch(url, json={"name": None}).status_code == 422


def test_delete_project_takes_only_its_data(client, saa, dop):
    a, b = in_project(saa), in_project(dop)
    for h, domains in ((a, saa["domains"]), (b, dop["domains"])):
        client.post("/api/sessions", headers=h, json={**SESSION, "domain_id": domains[0]["id"]})
        e = client.post("/api/exams", headers=h, json={**EXAM, "results": [{"domain_id": domains[0]["id"], "correct": 1, "total": 2}]}).json()
        client.post("/api/mistakes", headers=h, json={"question": "q", "exam_id": e["id"]})
        client.post("/api/deadlines", headers=h, json={"label": "x", "due_on": "2030-01-01"})

    assert client.delete(f"/api/projects/{saa['id']}").status_code == 204
    rest = client.get("/api/projects").json()
    assert [(p["id"], p["is_active"]) for p in rest] == [(dop["id"], True)]  # el que queda pasa a ser el activo
    dump = client.get("/api/data/export").json()
    for table in ("study_sessions", "exams", "mistakes", "deadlines"):
        assert [r["certification_id"] for r in dump[table]] == [dop["id"]], table
    assert len(dump["exam_domain_results"]) == 1
    assert client.delete(f"/api/projects/{dop['id']}").status_code == 409  # el último no

    # Reiniciar la API no resucita el proyecto borrado.
    with SessionLocal() as db:
        seed(db)
    assert len(client.get("/api/projects").json()) == 1


def test_backup_keeps_projects_apart(client, saa, dop):
    client.post("/api/sessions", headers=in_project(dop), json=SESSION)
    dump = client.get("/api/data/export").json()
    assert client.post("/api/data/import", json=dump).status_code == 200
    assert client.get("/api/sessions", headers=in_project(saa)).json() == []
    assert len(client.get("/api/sessions", headers=in_project(dop)).json()) == 1


def test_import_v2_backup_goes_to_its_only_project(client, saa):
    client.post("/api/sessions", json=SESSION)
    v2 = client.get("/api/data/export").json()
    v2["version"] = 2
    for key in ("exam_questions", "exam_minutes"):
        v2["certifications"][0].pop(key)
    for table in ("tools", "study_sessions"):
        for row in v2[table]:
            row.pop("certification_id")
    assert client.post("/api/data/import", json=v2).status_code == 200
    p = client.get("/api/projects").json()[0]
    assert (p["exam_questions"], p["exam_minutes"], p["sessions_count"]) == (65, 130, 1)
    assert len(client.get("/api/tools").json()) == 8


def test_import_without_projects_is_rejected(client, saa):
    r = client.post("/api/data/import", json={"format": "certi-tracker", "version": 3})
    assert r.status_code == 422
    assert len(client.get("/api/projects").json()) == 1
