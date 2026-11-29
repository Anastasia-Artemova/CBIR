from fastapi import Depends
from psycopg import Connection

from .router import router
from schemas import RadiomicsRequest
from auxilary import get_connection
from extract_radiomics import extract_radiomics
from projects.project_handling import (
    get_accessible_segmentation,
    get_accessible_image
)
from auth.helper import get_current_user


@router.post("")
def extract_radiomics_endpoint(
    request: RadiomicsRequest,
    conn: Connection = Depends(get_connection),
    user: dict = Depends(get_current_user)
):
    segmentation = get_accessible_segmentation(
        conn,
        request.segmentation_id,
        user["id"]
    )

    image = get_accessible_image(
        conn,
        segmentation["medical_image_id"],
        user["id"]
    )

    radiomics_id, feature_vector = extract_radiomics(
        conn=conn,
        proxy=None,
        scan_name=image["xnat_file_name"],
        segmentation_name=segmentation["mask_xnat_file_name"],
        segmentation_id=segmentation["id"],
        project=image["xnat_project_id"],
        subject=image["xnat_subject_id"],
        experiment=image["xnat_experiment_id"],
        scan=image["xnat_scan_id"],
        image_resource=image["xnat_resource_label"],
        segmentation_resource=segmentation["mask_xnat_resource_label"]
    )

    return {
        "radiomics_id": radiomics_id,
        "segmentation_id": request.segmentation_id,
        "dimensions": len(feature_vector),
        "feature_vector": [
            float(value) for value in feature_vector
        ]
    }