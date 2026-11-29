import logging

from fastapi import HTTPException
from psycopg.rows import dict_row

LOG = logging.getLogger("similarity_search")


def get_query_vector(conn, segmentation_id, user_id):
    with conn.cursor(row_factory=dict_row) as cur:
        cur.execute("""
            SELECT
                r.id AS radiomics_id,
                r.feature_vector::text AS feature_vector,
                r.feature_schema_version
            FROM radiomics AS r
            JOIN segmentation AS s
                ON r.segmentation_id = s.id
            JOIN medical_image AS mi
                ON s.medical_image_id = mi.id
            JOIN project AS p
                ON mi.project_id = p.id
            WHERE s.id = %s
              AND (
                  p.user_id = %s
                  OR p.is_shared = TRUE
              )
              AND r.feature_vector IS NOT NULL;
        """, (segmentation_id, user_id))

        query = cur.fetchone()

    if query is None:
        raise HTTPException(
            status_code=404,
            detail="Query radiomics vector not found"
        )

    return query


def perform_similarity_search(segmentation_id, conn, user_id, k=5):
    query = get_query_vector(conn, segmentation_id, user_id)

    with conn.cursor(row_factory=dict_row) as cur:
        cur.execute("""
            SELECT
                mi.id AS image_id,
                p.id AS project_id,
                p.project_name,
                p.is_shared,
                mi.xnat_subject_id,
                mi.xnat_experiment_id,
                mi.xnat_scan_id,
                mi.xnat_resource_label,
                mi.xnat_file_name,
                s.id AS segmentation_id,
                s.mask_xnat_resource_label,
                s.mask_xnat_file_name,
                r.id AS radiomics_id,
                r.feature_vector <-> %s::vector AS distance
            FROM radiomics AS r
            JOIN segmentation AS s
                ON s.id = r.segmentation_id
            JOIN medical_image AS mi
                ON mi.id = s.medical_image_id
            JOIN project AS p
                ON p.id = mi.project_id
            WHERE r.id <> %s
              AND (
                  p.user_id = %s
                  OR p.is_shared = TRUE
              )
              AND r.feature_vector IS NOT NULL
              AND r.feature_schema_version = %s
            ORDER BY distance, r.id
            LIMIT %s;
        """, (
            query["feature_vector"],
            query["radiomics_id"],
            user_id,
            query["feature_schema_version"],
            k
        ))

        results = cur.fetchall()

    LOG.info(
        "Similarity search completed: %d results",
        len(results)
    )

    return results