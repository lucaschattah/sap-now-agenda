import psycopg2, os, json

def _seed(client):
    conn = psycopg2.connect(os.environ["DATABASE_URL"])
    conn.autocommit = True
    cur = conn.cursor()
    cur.execute("INSERT INTO people (name, role_group) VALUES ('Ana F.', 'SSE') RETURNING id")
    pid1 = cur.fetchone()[0]
    cur.execute("INSERT INTO people (name, role_group) VALUES ('Rafael D.', 'Exec. Sponsors') RETURNING id")
    pid2 = cur.fetchone()[0]
    conn.close()
    return pid1, pid2

def test_get_appointments_empty(client):
    r = client.get("/api/appointments")
    assert r.status_code == 200
    assert r.json == []

def test_create_appointment_single_person(client):
    pid, _ = _seed(client)
    r = client.post("/api/appointments", json={
        "person_ids": [pid], "title": "Horizonte Energia", "type": "meeting",
        "day": 1, "start_time": "11:20", "end_time": "12:20", "location": "MR-01"
    })
    assert r.status_code == 201
    assert r.json["id"] is not None
    assert r.json["title"] == "Horizonte Energia"
    assert r.json["person_id"] == pid
    assert pid in r.json["participants"]

def test_create_appointment_multi_person(client):
    pid1, pid2 = _seed(client)
    r = client.post("/api/appointments", json={
        "person_ids": [pid1, pid2], "title": "Joint Meeting", "type": "meeting",
        "day": 1, "start_time": "09:00", "end_time": "10:00"
    })
    assert r.status_code == 201
    appt_id = r.json["id"]
    r2 = client.get("/api/appointments")
    ids = [a["id"] for a in r2.json]
    assert ids.count(appt_id) == 2  # one row per participant
    persons = {a["person_id"] for a in r2.json if a["id"] == appt_id}
    assert persons == {pid1, pid2}

def test_delete_appointment_removes_for_all(client):
    pid1, pid2 = _seed(client)
    r = client.post("/api/appointments", json={
        "person_ids": [pid1, pid2], "title": "Del", "type": "meeting",
        "day": 1, "start_time": "09:00", "end_time": "10:00"
    })
    appt_id = r.json["id"]
    r2 = client.delete(f"/api/appointments/{appt_id}")
    assert r2.status_code == 204
    r3 = client.get("/api/appointments")
    assert r3.json == []

def test_get_appointments_filter_by_day(client):
    pid, _ = _seed(client)
    client.post("/api/appointments", json={"person_ids": [pid], "title": "A", "type": "meeting",
                "day": 1, "start_time": "09:00", "end_time": "10:00"})
    client.post("/api/appointments", json={"person_ids": [pid], "title": "B", "type": "meeting",
                "day": 2, "start_time": "09:00", "end_time": "10:00"})
    r = client.get("/api/appointments?day=1")
    assert len(r.json) == 1
    assert r.json[0]["title"] == "A"

def test_update_appointment(client):
    pid, _ = _seed(client)
    r = client.post("/api/appointments", json={"person_ids": [pid], "title": "Old",
                "type": "meeting", "day": 1, "start_time": "09:00", "end_time": "10:00"})
    appt_id = r.json["id"]
    r2 = client.put(f"/api/appointments/{appt_id}",
                    json={"title": "New", "start_time": "10:00", "end_time": "11:00"})
    assert r2.status_code == 200
    assert r2.json["title"] == "New"
    assert r2.json["start_time"] == "10:00:00"

def test_create_appointment_missing_required_fields(client):
    r = client.post("/api/appointments", json={"title": "No person"})
    assert r.status_code == 400

def test_start_after_end_rejected(client):
    pid, _ = _seed(client)
    r = client.post("/api/appointments", json={"person_ids": [pid], "title": "Bad",
                "type": "meeting", "day": 1, "start_time": "11:00", "end_time": "09:00"})
    assert r.status_code == 400

def test_update_rejects_end_before_start(client):
    pid = client.post("/api/appointments", json={
        "person_ids": [_seed(client)[0]], "title": "X", "type": "session",
        "day": 1, "start_time": "10:00", "end_time": "11:00"}).json["id"]
    assert client.put(f"/api/appointments/{pid}", json={"start_time": "15:00", "end_time": "11:00"}).status_code == 400
    assert client.put(f"/api/appointments/{pid}", json={"end_time": "09:00"}).status_code == 400
    assert client.put(f"/api/appointments/{pid}", json={"end_time": "12:00"}).status_code == 200

def test_keynotes_available_on_new_database(client):
    r = client.post("/api/keynotes", json={"day": 1, "start_time": "09:00", "end_time": "10:00", "title": "Abertura"})
    assert r.status_code == 201
    assert any(k["id"] == r.json["id"] for k in client.get("/api/keynotes?day=1").json)
