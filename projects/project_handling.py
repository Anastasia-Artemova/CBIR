from typing import Literal

from fastapi import Depends, Form, HTTPException
from fastapi.responses import StreamingResponse
from psycopg import Connection
from psycopg.rows import dict_row
from urllib.parse import quote

import requests

from auth.helper import get_current_user
from auxilary import get_connection, require_env
from create_project import create_project

from .router import router

base_url = require_env("XNAT_URL").rstrip("/")
username = require_env("XNAT_USERNAME")
password = require_env("XNAT_PASSWORD")

def get_xnat_resources(path: str) -> list[dict]:
    url = f"{base_url}/data/projects/{path}"

    try:
        with requests.Session() as session:
            session.auth = (username, password)

            response = session.get(
                url,
                params={"format": "json"},
                timeout=(30, 300)
            )

            response.raise_for_status()

            return response.json()["ResultSet"]["Result"]

    except requests.HTTPError as exc:
        if exc.response.status_code == 404:
            raise HTTPException(
                status_code=404,
                detail="Requested resource not found"
            ) from exc

        raise HTTPException(
            status_code=502,
            detail="XNAT request failed"
        ) from exc

    except requests.RequestException as exc:
        raise HTTPException(
            status_code=502,
            detail="Failed to communicate with XNAT"
        ) from exc

    except (KeyError, ValueError, TypeError) as exc:
        raise HTTPException(
            status_code=502,
            detail="Unexpected XNAT response"
        ) from exc
    

def encode_identifier(value: str) -> str:
    if not value or value in (".", "..") or "/" in value or "\\" in value:
        raise HTTPException(
            status_code=400,
            detail="Invalid resource identifier"
        )

    return quote(value, safe="")


def verify_xnat_child(parent_path: str, child_id: str, identifier_keys: tuple[str, ...]):
    children = get_xnat_resources(parent_path)

    for child in children:
        if any(
            child.get(key) is not None
            and str(child[key]) == child_id
            for key in identifier_keys
        ):
            return

    raise HTTPException(
        status_code=404,
        detail="Resource not found"
    )

def stream_xnat_file(
    project,
    subject,
    experiment,
    scan,
    resource,
    filename
):
    url = (
        f"{base_url}/data/projects/{quote(project, safe='')}"
        f"/subjects/{quote(subject, safe='')}"
        f"/experiments/{quote(experiment, safe='')}"
        f"/scans/{quote(str(scan), safe='')}"
        f"/resources/{quote(resource, safe='')}"
        f"/files/{quote(filename, safe='')}"
    )

    session = requests.Session()
    session.auth = (username, password)

    try:
        response = session.get(
            url,
            stream=True,
            timeout=(30, 300),
            allow_redirects=False
        )

        if response.status_code == 404:
            response.close()
            raise HTTPException(
                status_code=404,
                detail="File not found in XNAT"
            )

        if response.status_code != 200:
            response.close()
            raise HTTPException(
                status_code=502,
                detail="XNAT file retrieval failed"
            )

    except requests.RequestException as exc:
        session.close()

        raise HTTPException(
            status_code=502,
            detail="Failed to retrieve file from XNAT"
        ) from exc

    except Exception:
        session.close()
        raise

    def generate():
        try:
            yield from response.iter_content(
                chunk_size=1024 * 1024
            )
        finally:
            response.close()
            session.close()

    return StreamingResponse(
        generate(),
        media_type="application/octet-stream",
        headers={
            "Content-Disposition": (
                f"inline; filename*=UTF-8''"
                f"{quote(filename, safe='')}"
            ),
            "Cache-Control": "private, no-store"
        }
    )


def get_project_name(conn, project_id):
    with conn.cursor(row_factory=dict_row) as cur:
        cur.execute("""
            SELECT p.project_name FROM project AS p
            WHERE p.id = %s
        """, (project_id))


def get_owned_project(conn, project_id, user_id):
    with conn.cursor(row_factory=dict_row) as cur:
        cur.execute("""
            SELECT id, project_name, xnat_project_id,
                   user_id, is_shared
            FROM project
            WHERE id = %s AND user_id = %s;
        """, (project_id, user_id))

        project = cur.fetchone()

    if project is None:
        raise HTTPException(
            status_code=404,
            detail="Project not found"
        )

    return project

def get_accessible_projects(conn, user_id):
    with conn.cursor(row_factory=dict_row) as cur:
        cur.execute("""
            SELECT id, project_name, created_at, is_shared
            FROM project
            WHERE user_id = %s OR is_shared = TRUE
            ORDER BY is_shared DESC, created_at DESC;
        """, (user_id,))

        return cur.fetchall()

def get_owned_image(conn, image_id, user_id):
    with conn.cursor(row_factory=dict_row) as cur:
        cur.execute("""
            SELECT mi.*
            FROM medical_image AS mi
            JOIN project AS p ON mi.project_id = p.id
            WHERE mi.id = %s AND p.user_id = %s;
        """, (image_id, user_id))

        image = cur.fetchone()

    if image is None:
        raise HTTPException(
            status_code=404,
            detail="Medical image not found"
        )

    return image

def get_owned_segmentation(conn, segmentation_id, user_id):
    with conn.cursor(row_factory=dict_row) as cur:
        cur.execute("""
            SELECT s.* FROM segmentation AS s
            JOIN medical_image AS mi ON mi.id = s.medical_image_id
            JOIN project AS p ON mi.project_id = p.id
            WHERE p.user_id = %s AND s.id = %s
        """, (user_id, segmentation_id))

        segmentation = cur.fetchone()

    if segmentation is None:
        raise HTTPException(
            status_code=404,
            detail="Segmentation not found"
        )
    
    return segmentation


def get_accessible_image(conn, image_id, user_id):
    with conn.cursor(row_factory=dict_row) as cur:
        cur.execute("""
            SELECT mi.*
            FROM medical_image AS mi
            JOIN project AS p
                ON mi.project_id = p.id
            WHERE mi.id = %s
              AND (
                  p.user_id = %s
                  OR p.is_shared = TRUE
              );
        """, (image_id, user_id))

        image = cur.fetchone()

    if image is None:
        raise HTTPException(
            status_code=404,
            detail="Medical image not found"
        )

    return image


def get_accessible_segmentation(
    conn, segmentation_id, user_id
):
    with conn.cursor(row_factory=dict_row) as cur:
        cur.execute("""
            SELECT s.*
            FROM segmentation AS s
            JOIN medical_image AS mi
                ON mi.id = s.medical_image_id
            JOIN project AS p
                ON mi.project_id = p.id
            WHERE s.id = %s
              AND (
                  p.user_id = %s
                  OR p.is_shared = TRUE
              );
        """, (segmentation_id, user_id))

        segmentation = cur.fetchone()

    if segmentation is None:
        raise HTTPException(
            status_code=404,
            detail="Segmentation not found"
        )

    return segmentation


@router.post("/create_project", status_code=201)
def create_project_endpoint(
    project: str = Form(...),
    subject: str = Form(...),
    experiment: str = Form(...),
    conn: Connection = Depends(get_connection),
    current_user: dict = Depends(get_current_user)
):
    return create_project(
        conn=conn,
        proxy=None,
        user=current_user,
        project_name=project,
        subject=subject,
        experiment=experiment
    )


@router.get("/user_projects")
def get_user_projects(
    conn: Connection = Depends(get_connection),
    current_user: dict = Depends(get_current_user)
):
    return get_accessible_projects(
        conn,
        current_user["id"]
    )


@router.get("/get_project_subjects")
def get_project_subjects(
    project_id: int,
    conn: Connection = Depends(get_connection),
    current_user: dict = Depends(get_current_user)
):
    project = get_owned_project(conn, project_id, current_user["id"])

    xnat_project_id = encode_identifier(project["xnat_project_id"])

    path = f"{xnat_project_id}/subjects"

    return get_xnat_resources(path)


@router.get("/get_subject_experiments")
def get_subject_experiments(
    project_id: int,
    subject: str,
    conn: Connection = Depends(get_connection),
    current_user: dict = Depends(get_current_user)
):
    project = get_owned_project(conn, project_id, current_user["id"])

    xnat_project_id = encode_identifier(project["xnat_project_id"])

    subject_id = encode_identifier(subject)

    verify_xnat_child(
        f"{xnat_project_id}/subjects",
        subject,
        ("ID", "label")
    )

    path = (
        f"{xnat_project_id}"
        f"/subjects/{subject_id}/experiments"
    )

    return get_xnat_resources(path)


@router.get("/get_experiment_scans")
def get_experiment_scans(
    project_id: int,
    subject: str,
    experiment: str,
    conn: Connection = Depends(get_connection),
    current_user: dict = Depends(get_current_user)
):
    project = get_owned_project(
        conn,
        project_id,
        current_user["id"]
    )

    xnat_project_id = encode_identifier(project["xnat_project_id"])

    subject_id = encode_identifier(subject)
    experiment_id = encode_identifier(experiment)

    verify_xnat_child(
        f"{xnat_project_id}/subjects",
        subject,
        ("ID", "label")
    )

    subject_path = f"{xnat_project_id}/subjects/{subject_id}"

    verify_xnat_child(
        f"{subject_path}/experiments",
        experiment,
        ("ID", "label")
    )

    path = (
        f"{subject_path}"
        f"/experiments/{experiment_id}/scans"
    )

    return get_xnat_resources(path)


@router.get("/get_scan_resources")
def get_scan_resources(
    project_id: int,
    subject: str,
    experiment: str,
    scan: str,
    conn: Connection = Depends(get_connection),
    current_user: dict = Depends(get_current_user)
):
    project = get_owned_project(
        conn,
        project_id,
        current_user["id"]
    )

    xnat_project_id = encode_identifier(project["xnat_project_id"])

    subject_id = encode_identifier(subject)
    experiment_id = encode_identifier(experiment)
    scan_id = encode_identifier(scan)

    verify_xnat_child(
        f"{xnat_project_id}/subjects",
        subject,
        ("ID", "label")
    )

    subject_path = f"{xnat_project_id}/subjects/{subject_id}"

    verify_xnat_child(
        f"{subject_path}/experiments",
        experiment,
        ("ID", "label")
    )

    experiment_path = f"{subject_path}/experiments/{experiment_id}"

    verify_xnat_child(f"{experiment_path}/scans", scan, ("ID",))

    path = f"{experiment_path}/scans/{scan_id}/resources"

    return get_xnat_resources(path)


@router.get("/get_resource_files")
def get_resource_files(
    project_id: int,
    subject: str,
    experiment: str,
    scan: str,
    resource: str,
    conn: Connection = Depends(get_connection),
    current_user: dict = Depends(get_current_user)
):
    project = get_owned_project(conn, project_id, current_user["id"])

    xnat_project_id = encode_identifier(project["xnat_project_id"])

    subject_id = encode_identifier(subject)
    experiment_id = encode_identifier(experiment)
    scan_id = encode_identifier(scan)
    resource_id = encode_identifier(resource)

    verify_xnat_child(f"{xnat_project_id}/subjects", subject,("ID", "label"))

    subject_path = f"{xnat_project_id}/subjects/{subject_id}"

    verify_xnat_child(
        f"{subject_path}/experiments",
        experiment,
        ("ID", "label")
    )

    experiment_path = f"{subject_path}/experiments/{experiment_id}"

    verify_xnat_child(f"{experiment_path}/scans", scan, ("ID",))

    scan_path = f"{experiment_path}/scans/{scan_id}"

    verify_xnat_child(
        f"{scan_path}/resources",
        resource,
        ("label",)
    )

    path = f"{scan_path}/resources/{resource_id}/files"

    return get_xnat_resources(path)


@router.get("/get_scan_images")
def get_scan_images(
    project_id: int,
    subject: str,
    experiment: str,
    scan: str,
    conn: Connection = Depends(get_connection),
    current_user: dict = Depends(get_current_user)
):
    project = get_owned_project(
        conn,
        project_id,
        current_user["id"]
    )

    with conn.cursor(row_factory=dict_row) as cur:
        cur.execute("""
            SELECT
                mi.id AS image_id,
                mi.xnat_file_name AS filename,
                mi.xnat_resource_label AS resource,
                mi.modality,
                mi.image_format,
                mi.created_at
            FROM medical_image AS mi
            JOIN project AS p
                ON mi.project_id = p.id
            WHERE mi.project_id = %s
              AND (p.user_id = %s OR p.is_shared = TRUE)
              AND mi.xnat_subject_id = %s
              AND mi.xnat_experiment_id = %s
              AND mi.xnat_scan_id = %s
            ORDER BY mi.created_at;
        """, (
            project["id"],
            current_user["id"],
            subject,
            experiment,
            scan
        ))

        return cur.fetchall()


@router.get("/get_image_segmentations")
def get_image_segmentations(
    image_id: int,
    conn: Connection = Depends(get_connection),
    current_user: dict = Depends(get_current_user)
):
    image = get_owned_image(
        conn,
        image_id,
        current_user["id"]
    )

    with conn.cursor(row_factory=dict_row) as cur:
        cur.execute("""
            SELECT
                s.id AS segmentation_id,
                s.medical_image_id AS image_id,
                s.mask_xnat_resource_label AS resource,
                s.mask_xnat_file_name AS filename,
                s.tumor_label,
                s.component_index,
                sm.name AS model_name,
                sm.version AS model_version,
                s.created_at,
                EXISTS (
                    SELECT 1
                    FROM radiomics AS r
                    WHERE r.segmentation_id = s.id
                ) AS radiomics_extracted
            FROM segmentation AS s
            JOIN segmentation_model AS sm
                ON s.segmentation_model_id = sm.id
            WHERE s.medical_image_id = %s
            ORDER BY s.created_at;
        """, (image["id"],))

        return cur.fetchall()

@router.get(
    "/get_image_file",
    response_class=StreamingResponse,
    responses={
        200: {
            "description": "Original NIfTI image",
            "content": {
                "application/octet-stream": {
                    "schema": {
                        "type": "string",
                        "format": "binary"
                    }
                }
            }
        }
    }
)
def get_image_file(
    image_id: int,
    resolution: Literal["full", "preview"] = "full",
    conn: Connection = Depends(get_connection),
    current_user: dict = Depends(get_current_user)
):
    image = get_accessible_image(
        conn,
        image_id,
        current_user["id"]
    )

    if resolution == "preview":
        resource = "NIFTI_PREVIEW"
        if image["xnat_file_name"].endswith(".nii.gz"):
            filename = image["xnat_file_name"][:-7] + "-preview.nii.gz"

        elif image["xnat_file_name"].endswith(".nii"):
            filename = image["xnat_file_name"][:-4] + "-preview.nii.gz"

    else:
        resource = image["xnat_resource_label"]
        filename = image["xnat_file_name"]


    return stream_xnat_file(
        project=image["xnat_project_id"],
        subject=image["xnat_subject_id"],
        experiment=image["xnat_experiment_id"],
        scan=image["xnat_scan_id"],
        resource=resource,
        filename=filename
    )

@router.get(
    "/get_segmentation_file",
    response_class=StreamingResponse,
    responses={
        200: {
            "description": "NIfTI segmentation mask",
            "content": {
                "application/octet-stream": {
                    "schema": {
                        "type": "string",
                        "format": "binary"
                    }
                }
            }
        }
    }
)
def get_segmentation_file(
    segmentation_id: int,
    conn: Connection = Depends(get_connection),
    current_user: dict = Depends(get_current_user)
):
    segmentation = get_accessible_segmentation(
        conn,
        segmentation_id,
        current_user["id"]
    )

    image = get_accessible_image(
        conn,
        segmentation["medical_image_id"],
        current_user["id"]
    )

    return stream_xnat_file(
        project=image["xnat_project_id"],
        subject=image["xnat_subject_id"],
        experiment=image["xnat_experiment_id"],
        scan=image["xnat_scan_id"],
        resource=segmentation["mask_xnat_resource_label"],
        filename=segmentation["mask_xnat_file_name"]
    )