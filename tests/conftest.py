import pytest
from app import create_app
import psycopg2, os

TEST_DB = os.environ.get("TEST_DATABASE_URL", "postgresql://localhost/sap_now_agenda_test")

@pytest.fixture(scope="session")
def app():
    os.environ["DATABASE_URL"] = TEST_DB
    application = create_app()
    application.config["TESTING"] = True

    conn = psycopg2.connect(TEST_DB)
    conn.autocommit = True
    cur = conn.cursor()
    with open("db/schema.sql") as f:
        cur.execute(f.read())
    conn.close()

    yield application

@pytest.fixture()
def client(app):
    return app.test_client()

@pytest.fixture(autouse=True)
def clean_tables(app):
    conn = psycopg2.connect(TEST_DB)
    conn.autocommit = True
    cur = conn.cursor()
    cur.execute("TRUNCATE appointments, sessions, people RESTART IDENTITY CASCADE")
    conn.close()
