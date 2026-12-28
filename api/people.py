from flask import Blueprint, jsonify, current_app
import psycopg2

bp = Blueprint("people", __name__)

def get_conn():
    return psycopg2.connect(current_app.config["DB_URL"])

@bp.get("/api/people")
def list_people():
    conn = get_conn()
    try:
        cur = conn.cursor()
        cur.execute("SELECT id, name, role_group FROM people ORDER BY role_group, id")
        rows = cur.fetchall()
    finally:
        conn.close()
    return jsonify([{"id": r[0], "name": r[1], "role_group": r[2]} for r in rows])
