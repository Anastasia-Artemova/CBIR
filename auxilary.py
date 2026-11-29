import os
from pathlib import Path
from dotenv import load_dotenv
import psycopg
from urllib.parse import quote

load_dotenv(Path(__file__).resolve().parent / ".env")


def require_env(name):
    value = os.environ.get(name)
    if not value:
        raise RuntimeError(f"Missing environmental variable {name}")
    return value


def connect_db():
    return psycopg.connect(
        host=require_env("DB_HOST"),
        port=int(os.getenv("DB_PORT", "5432")),
        dbname=require_env("DB_NAME"),
        user=require_env("DB_USER"),
        password=require_env("DB_PASSWORD"),
        connect_timeout=10,
        autocommit=True,
        keepalives=1,
        keepalives_idle=30,
        keepalives_interval=10,
        keepalives_count=5
    )

def get_connection():
    conn = connect_db()

    try:
        yield conn
    finally:
        conn.close()


def build_xnat_file_url(
    project: str,
    subject: str,
    experiment: str,
    scan: str,
    resource: str,
    filename: str
):
    base_url = require_env("XNAT_URL").rstrip("/")

    return (
        f"{base_url}/data/projects/{quote(project, safe='')}"
        f"/subjects/{quote(subject, safe='')}"
        f"/experiments/{quote(experiment, safe='')}"
        f"/scans/{quote(scan, safe='')}"
        f"/resources/{quote(resource, safe='')}"
        f"/files/{quote(filename, safe='')}"
    )
