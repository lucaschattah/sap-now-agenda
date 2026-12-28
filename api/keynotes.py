from flask import Blueprint, jsonify, request, current_app
import psycopg2

bp = Blueprint("keynotes", __name__)

def _conn():
    return psycopg2.connect(current_app.config["DB_URL"])

@bp.route("/api/keynotes")
def list_keynotes():
    day = request.args.get("day", 1, type=int)
    conn = _conn()
    cur = conn.cursor()
    cur.execute("SELECT id, day, start_time, end_time, title FROM keynotes WHERE day=%s ORDER BY start_time", (day,))
    rows = [{"id": r[0], "day": r[1], "start_time": r[2], "end_time": r[3], "title": r[4]} for r in cur.fetchall()]
    conn.close()
    return jsonify(rows)

@bp.route("/api/keynotes", methods=["POST"])
def create_keynote():
    data = request.get_json()
    required = ("day", "start_time", "end_time", "title")
    missing = [f for f in required if not data.get(f)]
    if missing:
        return jsonify({"error": "missing fields", "fields": missing}), 422
    conn = _conn()
    cur = conn.cursor()
    cur.execute(
        "INSERT INTO keynotes (day, start_time, end_time, title) VALUES (%s,%s,%s,%s) RETURNING id",
        (data["day"], data["start_time"], data["end_time"], data["title"])
    )
    new_id = cur.fetchone()[0]
    conn.commit()
    conn.close()
    return jsonify({"id": new_id}), 201

@bp.route("/api/keynotes/<int:kid>", methods=["DELETE"])
def delete_keynote(kid):
    conn = _conn()
    cur = conn.cursor()
    cur.execute("DELETE FROM keynotes WHERE id=%s", (kid,))
    conn.commit()
    conn.close()
    return "", 204
