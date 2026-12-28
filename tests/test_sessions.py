import psycopg2, os

def _insert_session(code="KEY001", title="Keynote", type="Keynote", day=1,
                    start="09:30", end="10:30", room="Plenária", track="", speakers="", description=""):
    conn = psycopg2.connect(os.environ["DATABASE_URL"])
    conn.autocommit = True
    cur = conn.cursor()
    cur.execute("""
        INSERT INTO sessions (code, title, type, day, start_time, end_time, room, track, speakers, description)
        VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)
    """, (code, title, type, day, start, end, room, track, speakers, description))
    conn.close()

def test_get_sessions_empty(client):
    r = client.get("/api/sessions")
    assert r.status_code == 200
    assert r.json == []

def test_get_sessions_returns_all(client):
    _insert_session("KEY001", "Keynote Geral", day=1)
    _insert_session("BTR201", "Acelere ERP", type="Meet the Expert", day=1, start="11:20", end="12:20", room="EB-101")
    r = client.get("/api/sessions")
    assert len(r.json) == 2

def test_get_sessions_filter_by_day(client):
    _insert_session("KEY001", "Keynote", day=1)
    _insert_session("KEY002", "Keynote D2", day=2)
    r = client.get("/api/sessions?day=1")
    assert len(r.json) == 1
    assert r.json[0]["code"] == "KEY001"

def test_session_has_required_fields(client):
    _insert_session("KEY001", "Keynote Geral", room="Plenária", track="Cloud ERP", speakers="John Doe")
    r = client.get("/api/sessions")
    s = r.json[0]
    for field in ["id","code","title","type","day","start_time","end_time","room","track","speakers"]:
        assert field in s, f"missing field: {field}"
