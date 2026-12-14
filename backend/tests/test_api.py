from datetime import datetime, timedelta, timezone


def test_seed(client, domains, tools):
    assert [d["code"] for d in domains] == ["D1", "D2", "D3", "D4"]
    assert round(sum(d["weight"] for d in domains), 2) == 1.0
    assert tools["Curso SAA (Udemy)"]["default_kind"] == "teoria"
    assert tools["Tutorials Dojo"]["default_kind"] == "evaluacion"


def test_timer_flow_and_kind_from_tool(client, tools, domains):
    udemy = tools["Curso SAA (Udemy)"]["id"]
    r = client.post("/api/sessions/start", json={"tool_id": udemy, "topic": "VPC", "domain_id": domains[0]["id"]})
    assert r.status_code == 201
    s = r.json()
    assert s["kind"] == "teoria" and s["is_running"]

    assert client.post("/api/sessions/start", json={}).status_code == 409
    assert client.get("/api/sessions/active").json()["id"] == s["id"]

    assert client.post(f"/api/sessions/{s['id']}/pause").json()["is_paused"]
    assert not client.post(f"/api/sessions/{s['id']}/resume").json()["is_paused"]
    done = client.post(f"/api/sessions/{s['id']}/stop", json={"notes": "subredes públicas vs privadas"}).json()
    assert not done["is_running"] and done["notes"] == "subredes públicas vs privadas"
    assert client.get("/api/sessions/active").json() is None


def test_stop_fills_in_session_data(client, tools, domains):
    tool = next(iter(tools.values()))
    url = f"/api/sessions/{client.post('/api/sessions/start', json={'topic': 'VPC', 'tool_id': tool['id']}).json()['id']}/stop"
    assert client.post(url, json={"tool_id": 99999}).status_code == 422
    assert client.get("/api/sessions/active").json()["is_running"]  # si falla, no se termina
    done = client.post(url, json={"tool_id": None, "domain_id": domains[0]["id"], "kind": "practica", "notes": None}).json()
    assert (done["topic"], done["tool_id"], done["domain_id"], done["kind"], done["notes"]) == (
        "VPC", None, domains[0]["id"], "practica", "")


def test_manual_session_and_dashboard(client, tools, domains):
    lab = tools["Cuenta AWS con créditos"]["id"]
    start = datetime.now(timezone.utc) - timedelta(hours=2)
    r = client.post(
        "/api/sessions",
        json={"started_at": start.isoformat(), "minutes": 45, "tool_id": lab, "domain_id": domains[1]["id"]},
    )
    assert r.status_code == 201 and r.json()["kind"] == "practica"
    client.post("/api/sessions", json={"started_at": start.isoformat(), "minutes": 30, "kind": "teoria"})

    dash = client.get("/api/stats/dashboard").json()
    assert dash["totals"]["by_kind"]["practica"] == 45
    assert dash["totals"]["by_kind"]["teoria"] == 30
    assert dash["totals"]["minutes"] == 75
    assert dash["by_domain"][1]["minutes"] == 45
    assert any(d["name"] == "Sin dominio" for d in dash["by_domain"])
    assert len(dash["daily"]) == 30


def test_edit_session_duration(client):
    start = datetime.now(timezone.utc) - timedelta(hours=3)
    s = client.post("/api/sessions", json={"started_at": start.isoformat(), "minutes": 20}).json()
    r = client.patch(f"/api/sessions/{s['id']}", json={"minutes": 50, "kind": "practica"})
    assert r.json()["elapsed_seconds"] == 50 * 60 and r.json()["kind"] == "practica"


def _exam(client, day, score, retake=False, **extra):
    return client.post(
        "/api/exams",
        json={"taken_on": day, "questions_total": 65, "score_pct": score, "duration_minutes": 120, "is_retake": retake, **extra},
    )


def test_exam_log_and_overall_confidence(client, tools):
    td = tools["Tutorials Dojo"]["id"]
    r = _exam(client, "2026-12-05", 60, tool_id=td, name="Set 1")
    assert r.status_code == 201, r.text
    e = r.json()
    assert e["correct_estimate"] == 39 and e["weighted_pct"] is None
    _exam(client, "2026-12-10", 70, tool_id=td)
    _exam(client, "2026-12-15", 100, retake=True)  # repetición: no cuenta

    conf = client.get("/api/confidence").json()
    assert abs(conf["readiness"] - (0.7 * 3 + 0.6 * 2) / 5) < 1e-6
    assert conf["overall"]["attempts"] == 2
    assert abs(conf["overall"]["trend"] - 0.1) < 1e-6
    assert conf["domain_readiness"] is None  # sin desglose por dominio
    assert client.get("/api/stats/dashboard").json()["exams_count"] == 2


def test_exam_optional_domain_breakdown(client, domains):
    d = [x["id"] for x in domains]
    r = _exam(client, "2026-12-05", 65, results=[{"domain_id": i, "correct": c, "total": 10} for i, c in zip(d, [5, 6, 7, 8])])
    assert r.status_code == 201
    conf = client.get("/api/confidence").json()
    assert conf["domains"][0]["recent"] == 0.5 and conf["coverage"] == 1.0
    expected = 0.5 * 0.3 + 0.6 * 0.26 + 0.7 * 0.24 + 0.8 * 0.2
    assert abs(conf["domain_readiness"] - expected) < 1e-9
    # el desglose no puede sumar más preguntas que el examen
    bad = _exam(client, "2026-12-05", 65, results=[{"domain_id": d[0], "correct": 50, "total": 70}])
    assert bad.status_code == 422


def test_exam_validation(client):
    assert client.post("/api/exams", json={"taken_on": "2026-12-05", "questions_total": 65, "score_pct": 120}).status_code == 422
    assert client.post("/api/exams", json={"taken_on": "2026-12-05", "questions_total": 0, "score_pct": 50}).status_code == 422


def test_exam_questions(client, tools, domains):
    td = tools["Tutorials Dojo"]["id"]
    exam = _exam(client, "2026-12-05", 72, tool_id=td).json()
    base = {"exam_id": exam["id"], "question": "q", "domain_id": domains[0]["id"]}
    client.post("/api/mistakes", json={**base, "question_number": 12, "status": "fallada", "correct_answer": "B"})
    client.post("/api/mistakes", json={**base, "question_number": 3, "status": "dudosa"})
    client.post("/api/mistakes", json={**base, "status": "fallada"})

    qs = client.get(f"/api/mistakes?exam_id={exam['id']}").json()
    assert [q["question_number"] for q in qs] == [3, 12, None]
    assert all(q["tool_id"] == td for q in qs)  # hereda la fuente del examen
    assert len(client.get("/api/mistakes?status=dudosa").json()) == 1

    e = client.get(f"/api/exams/{exam['id']}").json()
    assert e["wrong_logged"] == 2 and e["unsure_logged"] == 1

    # borrar el examen conserva las preguntas, salvo que se pida lo contrario
    client.delete(f"/api/exams/{exam['id']}")
    assert len(client.get("/api/mistakes").json()) == 3
    assert client.get("/api/mistakes").json()[0]["exam_id"] is None


def test_mistakes_review_cycle(client, domains):
    m = client.post(
        "/api/mistakes",
        json={
            "domain_id": domains[0]["id"],
            "service": "RDS",
            "question": "Cifrar una RDS existente sin cifrar",
            "my_answer": "Activar Multi-AZ",
            "correct_answer": "Snapshot → copia cifrada con KMS → restaurar",
        },
    ).json()
    assert m["box"] == 1
    assert client.get("/api/mistakes?due=true").json() == []  # sale mañana, no hoy

    r = client.post(f"/api/mistakes/{m['id']}/review", json={"correct": True}).json()
    assert r["box"] == 2 and r["review_count"] == 1
    r = client.post(f"/api/mistakes/{m['id']}/review", json={"correct": False}).json()
    assert r["box"] == 1


def test_deadlines_and_tool_expiry_in_dashboard(client, tools):
    today = datetime.now().date()
    client.post("/api/deadlines", json={"label": "Vence el voucher", "due_on": str(today + timedelta(days=40))})
    t = tools["Curso SAA (Udemy)"]
    client.put(f"/api/tools/{t['id']}", json={**{k: t[k] for k in ("name", "purpose", "phase", "default_kind", "url", "is_active")}, "expires_on": str(today + timedelta(days=20))})
    up = client.get("/api/stats/dashboard").json()["upcoming"]
    assert [u["source"] for u in up] == ["tool", "deadline"]


def test_export_import_roundtrip(client, domains):
    client.post("/api/sessions", json={"started_at": "2026-12-01T15:00:00Z", "minutes": 60, "kind": "teoria"})
    client.post("/api/mistakes", json={"question": "q", "pattern": "p"})
    _exam(client, "2026-12-01", 70)
    dump = client.get("/api/data/export").json()
    assert len(dump["study_sessions"]) == 1

    client.post("/api/sessions", json={"started_at": "2026-12-02T15:00:00Z", "minutes": 10, "kind": "teoria"})
    r = client.post("/api/data/import", json=dump)
    assert r.status_code == 200, r.text
    assert len(client.get("/api/sessions").json()) == 1
    assert len(client.get("/api/mistakes").json()) == 1
    assert len(client.get("/api/exams").json()) == 1
    assert client.post("/api/data/import", json={"format": "otro"}).status_code == 422


def test_import_v1_backup_backfills_exams(client, domains):
    d = domains[0]["id"]
    v1 = client.get("/api/data/export").json()
    v1["version"] = 1
    v1["exams"] = [{"id": 1, "taken_on": "2026-12-01", "name": "Viejo", "tool_id": None, "is_retake": False,
                    "duration_minutes": None, "notes": "", "created_at": "2026-12-01T00:00:00+00:00"}]
    v1["exam_domain_results"] = [{"id": 1, "exam_id": 1, "domain_id": d, "correct": 15, "total": 20}]
    v1["mistakes"] = [{"id": 1, "source": "", "exam_id": 1, "tool_id": None, "domain_id": None, "service": "",
                       "question": "q", "my_answer": "", "pattern": "p", "box": 1, "next_review_on": "2026-12-02",
                       "last_reviewed_on": None, "review_count": 0, "created_at": "2026-12-01T00:00:00+00:00"}]
    for t in v1["tools"]:
        t.pop("image", None)
    assert client.post("/api/data/import", json=v1).status_code == 200
    e = client.get("/api/exams").json()[0]
    assert e["questions_total"] == 20 and e["score_pct"] == 75
    assert client.get("/api/mistakes").json()[0]["status"] == "fallada"


def test_tool_image_must_be_data_url(client, tools):
    t = tools["Claude"]
    body = {k: t[k] for k in ("name", "purpose", "phase", "default_kind", "url", "expires_on", "is_active")}
    assert client.put(f"/api/tools/{t['id']}", json={**body, "image": "https://x/y.png"}).status_code == 422
    ok = client.put(f"/api/tools/{t['id']}", json={**body, "image": "data:image/png;base64,AAAA"})
    assert ok.status_code == 200 and ok.json()["image"].startswith("data:image/png")


def test_delete_tool_keeps_sessions(client, tools):
    tid = tools["Emulador de AWS"]["id"]
    s = client.post("/api/sessions", json={"started_at": "2026-12-01T15:00:00Z", "minutes": 15, "tool_id": tid}).json()
    assert client.delete(f"/api/tools/{tid}").status_code == 204
    sessions = client.get("/api/sessions").json()
    assert sessions[0]["id"] == s["id"] and sessions[0]["tool_id"] is None


def test_domains_crud(client, domains):
    r = client.post("/api/domains", json={"name": "Redes híbridas", "weight": 0.1})
    assert r.status_code == 201 and r.json()["code"] == "D5"
    new = r.json()
    assert [d["code"] for d in client.get("/api/domains").json()][-1] == "D5"
    assert client.post("/api/domains", json={"name": "redes HÍBRIDAS"}).status_code == 409
    assert client.post("/api/domains", json={"name": "Redes híbridas"}).status_code == 409
    assert client.put(f"/api/domains/{new['id']}", json={"name": "x", "code": "D1"}).status_code == 409

    upd = client.put(f"/api/domains/{new['id']}", json={"name": "Redes", "weight": 0.15, "code": "EXTRA"}).json()
    assert upd["name"] == "Redes" and upd["code"] == "EXTRA" and upd["weight"] == 0.15

    # un examen con desglose en el dominio nuevo; al borrarlo, el resultado se va y el examen queda
    client.post("/api/exams", json={"taken_on": "2026-12-05", "questions_total": 65, "score_pct": 70,
                                     "results": [{"domain_id": new["id"], "correct": 5, "total": 10},
                                                 {"domain_id": domains[0]["id"], "correct": 6, "total": 10}]})
    s = client.post("/api/sessions", json={"started_at": "2026-12-01T15:00:00Z", "minutes": 20, "domain_id": new["id"]}).json()
    assert client.delete(f"/api/domains/{new['id']}").status_code == 204
    exam = client.get("/api/exams").json()[0]
    assert [r["domain_id"] for r in exam["results"]] == [domains[0]["id"]]
    assert client.get("/api/sessions").json()[0]["domain_id"] is None
    assert s["id"]

    for d in domains[1:]:
        assert client.delete(f"/api/domains/{d['id']}").status_code == 204
    assert client.delete(f"/api/domains/{domains[0]['id']}").status_code == 409  # queda al menos uno


def test_week_chart_pages_back(client):
    from app.services.timeutil import today_local

    today = today_local()

    def add(days_ago, hour, minutes):
        day = today - timedelta(days=days_ago)
        # Hora de Bogotá (UTC-5): de noche, en UTC ya es el día siguiente.
        r = client.post("/api/sessions", json={"started_at": f"{day}T{hour}:00:00-05:00", "minutes": minutes, "kind": "teoria"})
        assert r.status_code == 201

    empty = client.get("/api/stats/week").json()
    assert [d["date"] for d in empty["days"]] == [str(today - timedelta(days=i)) for i in range(6, -1, -1)]
    assert empty["has_older"] is False

    add(6, "00", 10)  # primer día del tramo
    add(7, "23", 20)  # último día del anterior
    add(20, "12", 30)
    this, prev, third = (client.get(f"/api/stats/week?back={n}").json() for n in range(3))
    assert [d["teoria"] for d in this["days"]] == [10, 0, 0, 0, 0, 0, 0] and this["has_older"]
    assert [d["teoria"] for d in prev["days"]] == [0, 0, 0, 0, 0, 0, 20] and prev["has_older"]
    assert third["days"][0]["teoria"] == 30 and not third["has_older"]
