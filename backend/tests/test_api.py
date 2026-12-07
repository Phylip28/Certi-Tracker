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


def test_exam_confidence_ignores_retakes(client, domains):
    d = [x["id"] for x in domains]

    def exam(day, pct_list, retake=False):
        return client.post(
            "/api/exams",
            json={
                "taken_on": day,
                "name": "Simulacro",
                "is_retake": retake,
                "results": [{"domain_id": i, "correct": p, "total": 10} for i, p in zip(d, pct_list)],
            },
        )

    r = exam("2026-12-05", [5, 6, 7, 8])
    assert r.status_code == 201
    assert r.json()["correct"] == 26 and r.json()["total"] == 40
    exam("2026-12-20", [10, 10, 10, 10], retake=True)

    conf = client.get("/api/confidence").json()
    assert conf["domains"][0]["recent"] == 0.5
    assert conf["coverage"] == 1.0
    expected = 0.5 * 0.3 + 0.6 * 0.26 + 0.7 * 0.24 + 0.8 * 0.2
    assert abs(conf["readiness"] - expected) < 1e-9


def test_exam_validation(client, domains):
    bad = client.post(
        "/api/exams",
        json={"taken_on": "2026-12-05", "name": "x", "results": [{"domain_id": domains[0]["id"], "correct": 11, "total": 10}]},
    )
    assert bad.status_code == 422


def test_mistakes_review_cycle(client, domains):
    m = client.post(
        "/api/mistakes",
        json={
            "domain_id": domains[0]["id"],
            "service": "RDS",
            "question": "Cifrar una RDS existente sin cifrar",
            "my_answer": "Activar Multi-AZ",
            "pattern": "Snapshot → copia cifrada con KMS → restaurar",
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
    dump = client.get("/api/data/export").json()
    assert len(dump["study_sessions"]) == 1

    client.post("/api/sessions", json={"started_at": "2026-12-02T15:00:00Z", "minutes": 10, "kind": "teoria"})
    r = client.post("/api/data/import", json=dump)
    assert r.status_code == 200, r.text
    assert len(client.get("/api/sessions").json()) == 1
    assert len(client.get("/api/mistakes").json()) == 1
    assert client.post("/api/data/import", json={"format": "otro"}).status_code == 422


def test_delete_tool_keeps_sessions(client, tools):
    tid = tools["Emulador de AWS"]["id"]
    s = client.post("/api/sessions", json={"started_at": "2026-12-01T15:00:00Z", "minutes": 15, "tool_id": tid}).json()
    assert client.delete(f"/api/tools/{tid}").status_code == 204
    sessions = client.get("/api/sessions").json()
    assert sessions[0]["id"] == s["id"] and sessions[0]["tool_id"] is None
