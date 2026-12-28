from flask import Blueprint, jsonify, request, current_app
import psycopg2

bp = Blueprint("sessions", __name__)

def get_conn():
    return psycopg2.connect(current_app.config["DB_URL"])

@bp.get("/api/sessions")
def list_sessions():
    day = request.args.get("day", type=int)
    conn = get_conn()
    try:
        cur = conn.cursor()
        if day:
            cur.execute("""
                SELECT id, code, title, type, day,
                       start_time::text, end_time::text,
                       room, track, speakers, description
                FROM sessions WHERE day = %s ORDER BY start_time
            """, (day,))
        else:
            cur.execute("""
                SELECT id, code, title, type, day,
                       start_time::text, end_time::text,
                       room, track, speakers, description
                FROM sessions ORDER BY day, start_time
            """)
        cols = ["id","code","title","type","day","start_time","end_time","room","track","speakers","description"]
        rows = [dict(zip(cols, r)) for r in cur.fetchall()]
    finally:
        conn.close()
    return jsonify(rows)
