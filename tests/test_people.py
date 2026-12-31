import psycopg2, os

def _insert_person(name, role_group):
    conn = psycopg2.connect(os.environ["DATABASE_URL"])
    conn.autocommit = True
    cur = conn.cursor()
    cur.execute("INSERT INTO people (name, role_group) VALUES (%s, %s)", (name, role_group))
    conn.close()

def test_get_people_empty(client):
    r = client.get("/api/people")
    assert r.status_code == 200
    assert r.json == []

def test_get_people_returns_all(client):
    _insert_person("Ana F.", "SSE")
    _insert_person("Gabriela O.", "SDE")
    r = client.get("/api/people")
    assert r.status_code == 200
    assert len(r.json) == 2
    names = [p["name"] for p in r.json]
    assert "Ana F." in names

def test_get_people_grouped_by_role(client):
    _insert_person("Ana F.", "SSE")
    _insert_person("Gabriela O.", "SDE")
    _insert_person("Natalia B.", "Exec. Sponsors")
    r = client.get("/api/people")
    groups = {p["role_group"] for p in r.json}
    assert groups == {"SSE", "SDE", "Exec. Sponsors"}
