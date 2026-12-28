#!/usr/bin/env python3
"""
Seed sessions and people from the SAP Now Brazil 2026 xlsx.
Run: python db/seed_sessions.py <path-to-xlsx>

Sheet layout:
  Row 1: Title banner
  Row 2: Subtitle / event info
  Row 3: Column headers
  Row 4+: Data rows

Columns (A–N):
  A=Codigo  B=Titulo  C=Tipo  D=Dia(s)
  E=Inicio D1  F=Fim D1  G=Inicio D2  H=Fim D2
  I=Local/Sala  J=Trilha(s)  K=Industria  L=Publico-Alvo
  M=Speakers  N=Descricao
"""
import sys, os
import psycopg2
from openpyxl import load_workbook
from config import get_db_url

PEOPLE = [
    ("Ana F.",       "SSE"),
    ("Bruno C.",     "SSE"),
    ("Carla S.",     "SSE"),
    ("Diego M.",     "SSE"),
    ("Eduardo L.",   "SSE"),
    ("Fernanda R.",  "SSE"),
    ("Gabriela O.",  "SDE"),
    ("Henrique A.",  "SDE"),
    ("Isabel T.",    "SDE"),
    ("João P.",      "Solution Adv."),
    ("Larissa N.",   "Solution Adv."),
    ("Marcos V.",    "Solution Adv."),
    ("Natalia B.",   "Exec. Sponsors"),
    ("Pedro K.",     "Exec. Sponsors"),
    ("Rafael D.",    "Exec. Sponsors"),
    ("Sofia G.",     "Exec. Sponsors"),
]

# Header row in the xlsx (1-based). Rows 1-2 are title/subtitle banners.
HEADER_ROW = 3
DATA_START_ROW = 4


def excel_time_to_str(val):
    """Convert Excel time value to 'HH:MM' string.

    Handles:
      - None / empty
      - str already in 'HH:MM' or 'HH:MM:SS' format
      - datetime.time objects (openpyxl returns these for time cells)
      - float fractions of a day (rare legacy case)
    """
    if val is None:
        return None
    if isinstance(val, str):
        stripped = val.strip()
        return stripped[:5] if stripped else None
    if hasattr(val, "hour"):          # datetime.time or datetime.datetime
        return f"{val.hour:02d}:{val.minute:02d}"
    # float fraction of day
    total = int(round(float(val) * 24 * 60))
    h, m = divmod(total, 60)
    return f"{h:02d}:{m:02d}"


def main():
    if len(sys.argv) < 2:
        print("Usage: python db/seed_sessions.py <path-to-xlsx>")
        sys.exit(1)

    xlsx_path = sys.argv[1]
    if not os.path.isfile(xlsx_path):
        print(f"File not found: {xlsx_path}")
        sys.exit(1)

    print(f"Loading workbook: {xlsx_path}")
    wb = load_workbook(xlsx_path, data_only=True)

    if "Sessions" not in wb.sheetnames:
        print(f"Sheet 'Sessions' not found. Available sheets: {wb.sheetnames}")
        sys.exit(1)

    ws = wb["Sessions"]
    print(f"Sheet 'Sessions' has {ws.max_row - DATA_START_ROW + 1} data rows.")

    conn = psycopg2.connect(get_db_url())
    cur = conn.cursor()

    # ── Seed people (idempotent) ──────────────────────────────────────────
    cur.execute("DELETE FROM people")
    for name, role in PEOPLE:
        cur.execute(
            "INSERT INTO people (name, role_group) VALUES (%s, %s)",
            (name, role),
        )
    conn.commit()
    print(f"Seeded {len(PEOPLE)} people.")

    # ── Seed sessions ─────────────────────────────────────────────────────
    cur.execute("DELETE FROM appointments")
    cur.execute("DELETE FROM sessions")

    session_count = 0
    skipped = 0

    for row in ws.iter_rows(min_row=DATA_START_ROW, values_only=True):
        # Pad to 14 columns and slice — handles sheets with more or fewer columns
        (
            code, title, stype, dias,
            ini_d1, fim_d1, ini_d2, fim_d2,
            room, track, industry, audience,
            speakers, desc,
        ) = (list(row) + [None] * 14)[:14]

        if not code:
            skipped += 1
            continue

        if ini_d1 and fim_d1:
            cur.execute(
                """
                INSERT INTO sessions
                    (code, title, type, day, start_time, end_time,
                     room, track, speakers, description)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                """,
                (
                    code, title, stype, 1,
                    excel_time_to_str(ini_d1), excel_time_to_str(fim_d1),
                    room, track, speakers, desc,
                ),
            )
            session_count += 1

        if ini_d2 and fim_d2:
            cur.execute(
                """
                INSERT INTO sessions
                    (code, title, type, day, start_time, end_time,
                     room, track, speakers, description)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                """,
                (
                    code, title, stype, 2,
                    excel_time_to_str(ini_d2), excel_time_to_str(fim_d2),
                    room, track, speakers, desc,
                ),
            )
            session_count += 1

    conn.commit()
    conn.close()
    print(f"Seeded {session_count} sessions ({skipped} empty rows skipped).")


if __name__ == "__main__":
    main()
