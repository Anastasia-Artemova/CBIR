from fastapi import Depends, File, Form, UploadFile
from psycopg import Connection

from .router import router
from auxilary import get_connection
from auth.helper import get_current_user
from projects.project_handling import get_owned_project
from upload_scan import upload_scan


@router.post("")
def upload_scan_endpoint(
    image_file: UploadFile = File(...),
    project_id: int = Form(...),
    subject: str = Form(...),
    experiment: str = Form(...),
    conn: Connection = Depends(get_connection),
    current_user: dict = Depends(get_current_user)
):
    project = get_owned_project(conn, project_id, current_user["id"])

    return upload_scan(
        conn=conn,
        image_file=image_file,
        project=project["xnat_project_id"],
        project_id=project["id"],
        subject=subject,
        experiment=experiment,
        proxy=None,
        user_id=current_user["id"]
    )