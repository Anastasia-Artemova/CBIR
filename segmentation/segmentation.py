from fastapi import Depends, HTTPException

from .router import router
from schemas import SegmentationRequest
from auxilary import get_connection
from psycopg import Connection
from run_segmentation import run_segmentation
from projects.project_handling import get_accessible_image
from auth.helper import get_current_user

@router.post("")
def run_segmentation_endpoint(
    request: SegmentationRequest,
    conn: Connection = Depends(get_connection),
    current_user: dict = Depends(get_current_user)
):
    image = get_accessible_image(conn, request.image_id, current_user["id"])
    
    result = run_segmentation(
        project=image["xnat_project_id"],
        subject=image["xnat_subject_id"],
        experiment=image["xnat_experiment_id"],
        scan=image["xnat_scan_id"],
        input_file=image["xnat_file_name"],
        image_id=image["id"],
        conn=conn,
        segmentation_model_name=request.segmentation_model_name,
        segmentation_model_version=request.segmentation_model_version,
        model_configuration=request.model_configuration
    )

    if result.get("status") != "COMPLETED":
        raise HTTPException(
            status_code=502,
            detail="Segmentation job did not complete successfully"
        )

    return result