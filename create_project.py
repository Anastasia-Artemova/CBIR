import re
import requests

from urllib.parse import quote
from fastapi import HTTPException
from psycopg.rows import dict_row
from psycopg.errors import UniqueViolation

from auxilary import require_env


username = require_env("XNAT_USERNAME")
password = require_env("XNAT_PASSWORD")
base_url = require_env("XNAT_URL").rstrip("/")


def validate_identifier(value: str) -> str:

    if (
        not re.fullmatch(r"[A-Za-z0-9_-]+", value)
        or "__" in value
        or value.startswith("_")
        or value.endswith("_")
    ):
        raise HTTPException(
            status_code=400,
            detail="Invalid identifier"
        )

    return value


def generate_xnat_project_id(
    username: str,
    project_name: str
) -> str:

    validate_identifier(username)
    validate_identifier(project_name)

    return f"{username}__{project_name}"


def create_project(conn, proxy, user, project_name, subject, experiment):
    xnat_project_id = generate_xnat_project_id(
        user["username"],
        project_name
    )

    validate_identifier(subject)
    validate_identifier(experiment)

    with conn.cursor() as cur:
        cur.execute("""
            SELECT id
            FROM project
            WHERE user_id = %s
              AND project_name = %s;
        """, (user["id"], project_name))

        if cur.fetchone() is not None:
            raise HTTPException(
                status_code=409,
                detail="Project already exists"
            )

    project_url = (
        f"{base_url}/data/projects/"
        f"{quote(xnat_project_id, safe='')}"
    )

    subject_url = (
        f"{project_url}/subjects/"
        f"{quote(subject, safe='')}"
    )

    experiment_url = (
        f"{subject_url}/experiments/"
        f"{quote(experiment, safe='')}"
    )

    try:
        with requests.Session() as session:

            session.auth = (username, password)

            if proxy:
                session.proxies.update({
                    "http": proxy,
                    "https": proxy
                })

            # Create project
            response = session.put(
                project_url,
                params={
                    "name": xnat_project_id
                },
                timeout=(30, 300)
            )
            response.raise_for_status()

            # Create subject
            response = session.put(
                subject_url,
                params={
                    "xsiType": "xnat:subjectData"
                },
                timeout=(30, 300)
            )
            response.raise_for_status()

            # Create experiment
            response = session.put(
                experiment_url,
                params={
                    "xsiType": "xnat:ctSessionData"
                },
                timeout=(30, 300)
            )
            response.raise_for_status()

    except requests.RequestException as exc:
        raise HTTPException(
            status_code=502,
            detail="XNAT resource creation failed"
        ) from exc

    try:
        with conn.cursor(row_factory=dict_row) as cur:
            cur.execute("""
                INSERT INTO project (
                    project_name,
                    xnat_project_id,
                    user_id
                )
                VALUES (%s, %s, %s)
                RETURNING id, project_name, created_at;
            """, (
                project_name,
                xnat_project_id,
                user["id"]
            ))

            return cur.fetchone()

    except UniqueViolation as exc:
        raise HTTPException(
            status_code=409,
            detail="Project already exists"
        ) from exc