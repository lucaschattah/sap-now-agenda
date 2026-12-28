import os, json

def get_db_url():
    vcap = os.environ.get("VCAP_SERVICES")
    if vcap:
        svc = json.loads(vcap)
        pg = svc.get("postgresql", svc.get("postgresql-db", []))[0]
        return pg["credentials"]["uri"]
    return os.environ.get("DATABASE_URL", "postgresql://localhost/sap_now_agenda")
