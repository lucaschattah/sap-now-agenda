import os
from flask import Flask, redirect, request, session, render_template_string, jsonify
from config import get_db_url

_LOGIN_HTML = """<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>SAP Now Agenda</title>
<style>body{font-family:'72',Arial,sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;background:#f5f6f7}
.box{background:#fff;border-radius:.5rem;padding:2rem 2.5rem;box-shadow:0 2px 12px rgba(0,0,0,.1);width:320px}
h2{color:#0070f2;margin:0 0 1.5rem}input{width:100%;padding:.5rem .75rem;border:1px solid #bcc3ca;border-radius:.25rem;font-size:1rem;box-sizing:border-box;margin-bottom:1rem}
button{width:100%;padding:.6rem;background:#0070f2;color:#fff;border:none;border-radius:.25rem;font-size:1rem;cursor:pointer}
button:hover{background:#0057a8}.error{color:#bb0000;font-size:.875rem;margin-bottom:.75rem}</style>
</head><body><div class="box"><h2>SAP Now Agenda</h2>
{% if error %}<div class="error">{{ error }}</div>{% endif %}
<form method="POST"><input type="password" name="password" placeholder="Senha de acesso" autofocus>
<button type="submit">Entrar</button></form></div></body></html>"""

def create_app():
    app = Flask(__name__, static_folder="webapp", static_url_path="")
    app.config["DB_URL"] = get_db_url()
    app.config["SEND_FILE_MAX_AGE_DEFAULT"] = 0
    app.secret_key = os.environ.get("FLASK_SECRET_KEY", os.urandom(24))

    DEMO_PASSWORD = os.environ.get("DEMO_PASSWORD")
    ADMIN_TOKEN   = os.environ.get("ADMIN_TOKEN")

    @app.after_request
    def add_security_headers(response):
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["X-Content-Type-Options"] = "nosniff"
        return response

    @app.before_request
    def require_auth():
        if not DEMO_PASSWORD:
            return
        if request.path in ("/login", "/logout"):
            return
        if not session.get("authenticated"):
            if request.path.startswith("/api/"):
                return jsonify({"error": "unauthorized"}), 401
            return redirect("/login")

    @app.route("/login", methods=["GET", "POST"])
    def login():
        if request.method == "POST":
            if request.form.get("password") == DEMO_PASSWORD:
                session["authenticated"] = True
                return redirect("/")
            return render_template_string(_LOGIN_HTML, error="Senha incorreta")
        return render_template_string(_LOGIN_HTML, error=None)

    @app.route("/logout")
    def logout():
        session.clear()
        return redirect("/login")

    def _admin_check():
        if not ADMIN_TOKEN or request.args.get("token") != ADMIN_TOKEN:
            from flask import abort
            abort(403)

    try:
        import psycopg2
        _conn = psycopg2.connect(app.config["DB_URL"])
        _conn.autocommit = True
        _cur = _conn.cursor()
        with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "db", "migrate_keynotes.sql")) as _f:
            _cur.execute(_f.read())
        _cur.execute("""
            ALTER TABLE appointments
                ADD COLUMN IF NOT EXISTS confirmed          BOOLEAN DEFAULT false,
                ADD COLUMN IF NOT EXISTS invites_sent       BOOLEAN DEFAULT false,
                ADD COLUMN IF NOT EXISTS registered_system  BOOLEAN DEFAULT false,
                ADD COLUMN IF NOT EXISTS post_status        VARCHAR(30) DEFAULT 'pending',
                ADD COLUMN IF NOT EXISTS post_note          TEXT
        """)
        _conn.close()
    except Exception as _e:
        print("Startup migration warning:", _e)

    from api.sessions import bp as sessions_bp
    from api.people import bp as people_bp
    from api.appointments import bp as appointments_bp
    from api.keynotes import bp as keynotes_bp
    app.register_blueprint(sessions_bp)
    app.register_blueprint(people_bp)
    app.register_blueprint(appointments_bp)
    app.register_blueprint(keynotes_bp)

    @app.route("/")
    def index():
        return app.send_static_file("index.html")

    @app.route("/api/export")
    def export_excel():
        import io, json
        import openpyxl
        from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
        from flask import make_response

        conn = psycopg2.connect(app.config["DB_URL"])
        cur  = conn.cursor()

        cur.execute("""
            SELECT a.id, a.day, a.start_time::text, a.end_time::text,
                   a.title, a.type, a.meeting_type, a.location,
                   a.responsible, a.company, a.acceleration_type, a.opp_id,
                   a.sap_participants, a.client_participants, a.description,
                   a.confirmed, a.invites_sent, a.registered_system,
                   a.post_status, a.post_note
            FROM appointments a
            ORDER BY a.day, a.start_time
        """)
        rows = {}
        for r in cur.fetchall():
            if r[0] not in rows:
                rows[r[0]] = r

        cur.execute("""
            SELECT ap.appointment_id,
                   string_agg(p.name, ', ' ORDER BY p.name) AS names
            FROM appointment_persons ap
            JOIN people p ON p.id = ap.person_id
            GROUP BY ap.appointment_id
        """)
        participants = {r[0]: r[1] for r in cur.fetchall()}
        conn.close()

        wb = openpyxl.Workbook()
        ws = wb.active
        ws.title = "Appointments"

        headers = [
            "Dia", "Início", "Fim", "Título",
            "Tipo", "Sub-tipo", "Local",
            "Participantes SAP",
            "Empresa", "Responsável SAP",
            "Tipo Reunião", "Opp ID",
            "Descrição",
            "Reunião Confirmada", "Invites Enviados", "Registrado no Sistema",
            "Status Pós-Reunião", "Nota Pós-Reunião"
        ]

        sap_blue    = "0070F2"
        header_bg   = PatternFill("solid", fgColor=sap_blue)
        header_font = Font(bold=True, color="FFFFFF", size=10)
        thin = Border(
            left=Side(style="thin", color="DDDDDD"),
            right=Side(style="thin", color="DDDDDD"),
            bottom=Side(style="thin", color="DDDDDD")
        )

        for col, h in enumerate(headers, 1):
            cell = ws.cell(row=1, column=col, value=h)
            cell.font      = header_font
            cell.fill      = header_bg
            cell.alignment = Alignment(horizontal="center", vertical="center")
        ws.row_dimensions[1].height = 22

        def type_label(tipo, mt):
            if mt == "meeting_room":   return "Meeting Room"
            if mt == "expert_bar":     return "Expert Bar"
            if mt == "other_location": return "Outro local"
            if tipo == "session":      return "Sessão"
            if tipo == "meeting":      return "Meeting"
            return tipo or ""

        def sub_label(mt):
            if mt == "meeting_room":   return "Meeting Room"
            if mt == "expert_bar":     return "Expert Bar"
            if mt == "other_location": return "Outro local"
            return ""

        def acc_label(acc):
            if acc == "acceleration": return "Aceleração"
            if acc == "demand_gen":   return "Geração de Demanda"
            return ""

        POST_LABELS = {
            "pending": "Pendente", "happened": "Aconteceu",
            "cancelled": "Cancelada", "no_show": "No-show", "rescheduled": "Reagendada"
        }

        fill_even = PatternFill("solid", fgColor="F0F7FF")
        fill_odd  = PatternFill("solid", fgColor="FFFFFF")
        data_font = Font(size=9)

        for row_idx, (appt_id, r) in enumerate(
            sorted(rows.items(), key=lambda x: (x[1][1], x[1][2])), start=2
        ):
            sap_p_raw = r[12]
            if isinstance(sap_p_raw, str):
                try:    sap_p_raw = json.loads(sap_p_raw)
                except: sap_p_raw = []
            parts = participants.get(appt_id, "") or ", ".join(sap_p_raw or [])

            row_data = [
                f"Dia {r[1]}",
                str(r[2])[:5],
                str(r[3])[:5],
                r[4] or "",
                type_label(r[5], r[6]),
                sub_label(r[6]),
                r[7] or "",
                parts,
                r[9] or "",
                r[8] or "",
                acc_label(r[10]),
                r[11] or "",
                r[14] or "",
                "Sim" if r[15] else "Não",
                "Sim" if r[16] else "Não",
                "Sim" if r[17] else "Não",
                POST_LABELS.get(r[18] or "pending", r[18] or "Pendente"),
                r[19] or ""
            ]

            fill = fill_even if row_idx % 2 == 0 else fill_odd
            for col, val in enumerate(row_data, 1):
                cell = ws.cell(row=row_idx, column=col, value=val)
                cell.font      = data_font
                cell.fill      = fill
                cell.border    = thin
                cell.alignment = Alignment(vertical="center",
                                           wrap_text=(col in (4, 13, 18)))
            ws.row_dimensions[row_idx].height = 16

        col_widths = [7, 7, 7, 36, 14, 14, 16, 32, 20, 18, 20, 14, 30, 12, 12, 14, 14, 30]
        for col, w in enumerate(col_widths, 1):
            ws.column_dimensions[openpyxl.utils.get_column_letter(col)].width = w

        ws.freeze_panes = "A2"

        output = io.BytesIO()
        wb.save(output)
        output.seek(0)

        response = make_response(output.read())
        response.headers["Content-Disposition"] = \
            "attachment; filename=sap-now-appointments.xlsx"
        response.headers["Content-Type"] = \
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        return response

    @app.route("/admin/migrate")
    def migrate():
        _admin_check()
        import psycopg2
        conn = psycopg2.connect(app.config["DB_URL"])
        conn.autocommit = True
        cur = conn.cursor()
        with open("db/migrate_meeting_room.sql") as f:
            cur.execute(f.read())
        conn.close()
        return "Migration aplicada.", 200

    @app.route("/admin/migrate-participants")
    def migrate_participants():
        _admin_check()
        import psycopg2
        conn = psycopg2.connect(app.config["DB_URL"])
        conn.autocommit = True
        cur = conn.cursor()
        with open("db/migrate_participants.sql") as f:
            cur.execute(f.read())
        conn.close()
        return "Migration participants aplicada.", 200

    @app.route("/admin/migrate-keynotes")
    def migrate_keynotes():
        _admin_check()
        import psycopg2
        conn = psycopg2.connect(app.config["DB_URL"])
        conn.autocommit = True
        cur = conn.cursor()
        with open("db/migrate_keynotes.sql") as f:
            cur.execute(f.read())
        conn.close()
        return "Migration keynotes aplicada.", 200

    @app.route("/admin/init-db")
    def init_db():
        _admin_check()
        import psycopg2
        conn = psycopg2.connect(app.config["DB_URL"])
        conn.autocommit = True
        cur = conn.cursor()
        with open("db/schema.sql") as f:
            cur.execute(f.read())
        conn.close()
        return "Schema aplicado.", 200

    @app.route("/admin/seed")
    def seed():
        _admin_check()
        import psycopg2
        from db.seed_sessions import PEOPLE, excel_time_to_str
        from openpyxl import load_workbook
        import os

        xlsx_path = os.environ.get(
            "SESSIONS_DATA_XLSX",
            os.path.join(os.path.dirname(__file__), "db", "sessions_data.xlsx"),
        )
        if not os.path.exists(xlsx_path):
            return "Arquivo sessions_data.xlsx não encontrado. Defina SESSIONS_DATA_XLSX.", 404

        wb = load_workbook(xlsx_path, data_only=True)
        ws = wb["Sessions"]

        conn = psycopg2.connect(app.config["DB_URL"])
        cur = conn.cursor()

        cur.execute("DELETE FROM appointments")
        cur.execute("DELETE FROM sessions")
        cur.execute("DELETE FROM people")

        for name, role in PEOPLE:
            cur.execute("INSERT INTO people (name, role_group) VALUES (%s,%s)", (name, role))

        count = 0
        for row in ws.iter_rows(min_row=4, values_only=True):
            code, title, stype, dias, ini_d1, fim_d1, ini_d2, fim_d2, room, track, _, _, speakers, desc = row[:14]
            if not code:
                continue
            if ini_d1 and fim_d1:
                cur.execute("""INSERT INTO sessions (code,title,type,day,start_time,end_time,room,track,speakers,description)
                    VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)""",
                    (code, title, stype, 1, excel_time_to_str(ini_d1), excel_time_to_str(fim_d1), room, track, speakers, desc))
                count += 1
            if ini_d2 and fim_d2:
                cur.execute("""INSERT INTO sessions (code,title,type,day,start_time,end_time,room,track,speakers,description)
                    VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)""",
                    (code, title, stype, 2, excel_time_to_str(ini_d2), excel_time_to_str(fim_d2), room, track, speakers, desc))
                count += 1

        conn.commit()
        conn.close()
        return f"Seeded {len(PEOPLE)} people, {count} sessions.", 200

    @app.route("/admin/sync-people")
    def sync_people():
        _admin_check()
        import psycopg2
        from db.seed_sessions import PEOPLE
        conn = psycopg2.connect(app.config["DB_URL"])
        conn.autocommit = True
        cur = conn.cursor()
        inserted = []
        for name, role in PEOPLE:
            cur.execute(
                "INSERT INTO people (name, role_group) "
                "SELECT %s, %s WHERE NOT EXISTS "
                "(SELECT 1 FROM people WHERE name = %s)",
                (name, role, name)
            )
            if cur.rowcount > 0:
                inserted.append(name)
        conn.close()
        if inserted:
            return f"Inseridos: {', '.join(inserted)}", 200
        return "Nenhuma pessoa nova para inserir.", 200

    return app

app = create_app()

if __name__ == "__main__":
    port = int(os.environ.get("PORT", 5000))
    app.run(host="0.0.0.0", port=port, debug=os.environ.get("FLASK_ENV") != "production")
