import sys
import os
import time
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def test_health_and_seed_data():
    r = client.get("/api/health")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"

    years = client.get("/api/academic-years").json()
    assert len(years) >= 1
    session_id = years[0]["sessions"][0]["id"]

    feas = client.post(f"/api/sessions/{session_id}/feasibility")
    assert feas.status_code == 200
    assert feas.json()["is_feasible"] is True


def test_full_generation_validation_and_exports():
    years = client.get("/api/academic-years").json()
    session_id = years[0]["sessions"][0]["id"]

    job = client.post(f"/api/sessions/{session_id}/generate", json={"time_limit_seconds": 20, "random_seed": 42}).json()
    job_id = job["id"]

    for _ in range(40):
        status_res = client.get(f"/api/jobs/{job_id}").json()
        if status_res["status"] in ("completed", "infeasible", "failed", "cancelled"):
            break
        time.sleep(0.25)

    assert status_res["status"] == "completed"
    version_id = status_res["timetable_version_id"]
    assert version_id is not None

    val = client.post(f"/api/versions/{version_id}/validate").json()
    assert val["is_valid"] is True
    assert val["total_violations"] == 0

    sections = client.get(f"/api/sessions/{session_id}/sections").json()
    pdf_res = client.get(f"/api/versions/{version_id}/export/pdf/{sections[0]['id']}")
    assert pdf_res.status_code == 200
    assert pdf_res.headers["content-type"] == "application/pdf"

    xlsx_res = client.get(f"/api/versions/{version_id}/export/excel")
    assert xlsx_res.status_code == 200
