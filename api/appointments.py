from flask import Blueprint, jsonify, request, current_app
import psycopg2
import json

bp = Blueprint("appointments", __name__)

REQUIRED = {"title", "type", "day", "start_time", "end_time"}

MR_REQUIRED = {"responsible", "company", "acceleration_type"}

COLS = ["id","person_id","title","type","session_id","day","start_time","end_time",
        "location","notes","meeting_type","responsible","company",
        "client_participants","sap_participants","acceleration_type","opp_id","description","group_id",
        "confirmed","invites_sent","registered_system","post_status","post_note"]

def get_conn():
    return psycopg2.connect(current_app.config["DB_URL"])

def _row_to_dict(row):
    d = dict(zip(COLS, row))
    d["start_time"] = str(d["start_time"])
    d["end_time"]   = str(d["end_time"])
    if d.get("group_id"):
        d["group_id"] = str(d["group_id"])
    for f in ("client_participants", "sap_participants"):
        if isinstance(d.get(f), str):
            try: d[f] = json.loads(d[f])
            except Exception: pass
    return d

def _validate_meeting_room(data):
    errors = {}
    for f in MR_REQUIRED:
        if not data.get(f, "").strip():
            errors[f] = f"Campo obrigatório: {f}"
    if data.get("acceleration_type") == "acceleration" and not data.get("opp_id", "").strip():
        errors["opp_id"] = "Opp ID obrigatório para Aceleração"
    client_p = data.get("client_participants") or []
    if not client_p:
        errors["client_participants"] = "Ao menos um participante cliente é obrigatório"
    return errors


@bp.get("/api/appointments")
def list_appointments():
    day = request.args.get("day", type=int)
    conn = get_conn()
    try:
        cur = conn.cursor()
        base = f"""
            SELECT a.id, ap.person_id, a.title, a.type, a.session_id, a.day,
                   a.start_time::text, a.end_time::text,
                   a.location, a.notes, a.meeting_type, a.responsible, a.company,
                   a.client_participants, a.sap_participants, a.acceleration_type,
                   a.opp_id, a.description, a.group_id,
                   a.confirmed, a.invites_sent, a.registered_system,
                   a.post_status, a.post_note
            FROM appointments a
            JOIN appointment_persons ap ON ap.appointment_id = a.id
        """
        if day:
            cur.execute(base + " WHERE a.day = %s ORDER BY ap.person_id, a.start_time", (day,))
        else:
            cur.execute(base + " ORDER BY a.day, ap.person_id, a.start_time")
        rows = [_row_to_dict(r) for r in cur.fetchall()]
        # Attach participants list to each row
        appt_ids = list({r["id"] for r in rows})
        participants = {}
        if appt_ids:
            cur.execute(
                "SELECT appointment_id, person_id FROM appointment_persons WHERE appointment_id = ANY(%s)",
                (appt_ids,)
            )
            for aid, pid in cur.fetchall():
                participants.setdefault(aid, []).append(pid)
        for r in rows:
            r["participants"] = participants.get(r["id"], [r["person_id"]])
    finally:
        conn.close()
    return jsonify(rows)


@bp.post("/api/appointments")
def create_appointment():
    data = request.json or {}
    missing = REQUIRED - data.keys()
    if missing:
        return jsonify({"error": f"Missing fields: {missing}"}), 400

    # Accept person_ids array or legacy person_id singular
    person_ids = data.get("person_ids") or ([data["person_id"]] if data.get("person_id") else None)
    if not person_ids:
        return jsonify({"error": "Missing fields: person_ids"}), 400

    if data["start_time"] >= data["end_time"]:
        return jsonify({"error": "start_time must be before end_time"}), 400

    if data.get("meeting_type") == "meeting_room":
        errors = _validate_meeting_room(data)
        if errors:
            return jsonify({"errors": errors}), 422

    conn = get_conn()
    try:
        cur = conn.cursor()
        cur.execute("""
            INSERT INTO appointments
                (person_id, title, type, session_id, day, start_time, end_time, location, notes,
                 meeting_type, responsible, company, client_participants, sap_participants,
                 acceleration_type, opp_id, description, confirmed, invites_sent, registered_system,
                 post_status, post_note)
            VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)
            RETURNING id, group_id
        """, (
            person_ids[0], data["title"], data["type"],
            data.get("session_id"), data["day"],
            data["start_time"], data["end_time"],
            data.get("location"), data.get("notes"),
            data.get("meeting_type"),
            data.get("responsible"), data.get("company"),
            json.dumps(data["client_participants"]) if data.get("client_participants") else None,
            json.dumps(data["sap_participants"])    if data.get("sap_participants")    else None,
            data.get("acceleration_type"), data.get("opp_id"),
            data.get("description"),
            bool(data.get("confirmed", False)),
            bool(data.get("invites_sent", False)),
            bool(data.get("registered_system", False)),
            data.get("post_status", "pending"),
            data.get("post_note")
        ))
        appt_id, group_id = cur.fetchone()
        for pid in person_ids:
            cur.execute(
                "INSERT INTO appointment_persons (appointment_id, person_id) VALUES (%s, %s) ON CONFLICT DO NOTHING",
                (appt_id, pid)
            )
        conn.commit()
        cur.execute(f"""
            SELECT a.id, ap.person_id, a.title, a.type, a.session_id, a.day,
                   a.start_time::text, a.end_time::text,
                   a.location, a.notes, a.meeting_type, a.responsible, a.company,
                   a.client_participants, a.sap_participants, a.acceleration_type,
                   a.opp_id, a.description, a.group_id,
                   a.confirmed, a.invites_sent, a.registered_system,
                   a.post_status, a.post_note
            FROM appointments a
            JOIN appointment_persons ap ON ap.appointment_id = a.id
            WHERE a.id = %s AND ap.person_id = %s
        """, (appt_id, person_ids[0]))
        row = _row_to_dict(cur.fetchone())
        row["participants"] = person_ids
    finally:
        conn.close()
    return jsonify(row), 201


@bp.put("/api/appointments/<int:appt_id>")
def update_appointment(appt_id):
    data = request.json or {}
    updatable = {"title","type","session_id","day","start_time","end_time","location","notes",
                 "meeting_type","responsible","company","client_participants","sap_participants",
                 "acceleration_type","opp_id","description",
                 "confirmed","invites_sent","registered_system",
                 "post_status","post_note"}
    fields = {k: v for k, v in data.items() if k in updatable}
    if not fields and "person_ids" not in data:
        return jsonify({"error": "No updatable fields provided"}), 400

    for f in ("client_participants", "sap_participants"):
        if f in fields and isinstance(fields[f], (list, dict)):
            fields[f] = json.dumps(fields[f])

    for f in ("confirmed", "invites_sent", "registered_system"):
        if f in fields and isinstance(fields[f], str):
            fields[f] = fields[f].lower() in ("true", "1", "yes")

    if data.get("meeting_type") == "meeting_room":
        errors = _validate_meeting_room(data)
        if errors:
            return jsonify({"errors": errors}), 422

    conn = get_conn()
    try:
        cur = conn.cursor()
        if "start_time" in fields or "end_time" in fields:
            cur.execute("SELECT start_time::text, end_time::text FROM appointments WHERE id = %s", (appt_id,))
            current = cur.fetchone()
            if current:
                start = str(fields.get("start_time") or current[0])[:5]
                end   = str(fields.get("end_time")   or current[1])[:5]
                if start >= end:
                    return jsonify({"error": "start_time must be before end_time"}), 400
        if fields:
            set_clause = ", ".join(f"{k} = %s" for k in fields)
            values = list(fields.values()) + [appt_id]
            cur.execute(f"UPDATE appointments SET {set_clause} WHERE id = %s", values)

        if "person_ids" in data:
            cur.execute("DELETE FROM appointment_persons WHERE appointment_id = %s", (appt_id,))
            for pid in data["person_ids"]:
                cur.execute(
                    "INSERT INTO appointment_persons (appointment_id, person_id) VALUES (%s,%s) ON CONFLICT DO NOTHING",
                    (appt_id, pid)
                )

        conn.commit()
        cur.execute(f"""
            SELECT a.id, ap.person_id, a.title, a.type, a.session_id, a.day,
                   a.start_time::text, a.end_time::text,
                   a.location, a.notes, a.meeting_type, a.responsible, a.company,
                   a.client_participants, a.sap_participants, a.acceleration_type,
                   a.opp_id, a.description, a.group_id,
                   a.confirmed, a.invites_sent, a.registered_system,
                   a.post_status, a.post_note
            FROM appointments a
            JOIN appointment_persons ap ON ap.appointment_id = a.id
            WHERE a.id = %s LIMIT 1
        """, (appt_id,))
        row = cur.fetchone()
    finally:
        conn.close()
    if not row:
        return jsonify({"error": "Not found"}), 404
    result = _row_to_dict(row)
    result["participants"] = data.get("person_ids", [result["person_id"]])
    return jsonify(result)


@bp.delete("/api/appointments/<int:appt_id>")
def delete_appointment(appt_id):
    conn = get_conn()
    try:
        cur = conn.cursor()
        cur.execute("DELETE FROM appointments WHERE id = %s", (appt_id,))
        conn.commit()
        deleted = cur.rowcount
    finally:
        conn.close()
    if not deleted:
        return jsonify({"error": "Not found"}), 404
    return "", 204


@bp.post("/api/appointments/check-conflict")
def check_conflict():
    data = request.json or {}
    day        = data.get("day")
    start      = data.get("start")
    end        = data.get("end")
    person_ids = data.get("person_ids", [])
    location   = data.get("location", "")
    exclude_id = data.get("exclude_event_id")

    if not (day and start and end and person_ids):
        return jsonify({"conflicts": []}), 200

    conn = get_conn()
    try:
        cur = conn.cursor()
        conflicts = []
        for pid in person_ids:
            query = """
                SELECT a.id, a.title, a.start_time, a.end_time, p.name
                FROM appointments a
                JOIN appointment_persons ap ON ap.appointment_id = a.id
                JOIN people p ON p.id = ap.person_id
                WHERE ap.person_id = %s AND a.day = %s
                  AND a.start_time < %s AND a.end_time > %s
            """
            params = [pid, day, end, start]
            if exclude_id:
                query += " AND a.id != %s"
                params.append(exclude_id)
            cur.execute(query, params)
            for row in cur.fetchall():
                conflicts.append({"person": row[4], "event_title": row[1],
                                  "start": str(row[2]), "end": str(row[3])})
        if location and location.strip():
            query = """
                SELECT a.id, a.title, a.start_time, a.end_time
                FROM appointments a
                WHERE a.location = %s AND a.day = %s
                  AND a.start_time < %s AND a.end_time > %s
            """
            params = [location.strip(), day, end, start]
            if exclude_id:
                query += " AND a.id != %s"
                params.append(exclude_id)
            cur.execute(query, params)
            for row in cur.fetchall():
                conflicts.append({"person": location.strip(), "event_title": row[1],
                                  "start": str(row[2]), "end": str(row[3])})
    finally:
        conn.close()
    return jsonify({"conflicts": conflicts}), 200
