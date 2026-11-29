from fastapi import Depends
from psycopg import Connection

from .router import router
from schemas import SimilaritySearchRequest
from auxilary import get_connection
from auth.helper import get_current_user
from perform_similarity_search import perform_similarity_search


@router.post("")
def similarity_search_endpoint(
    request: SimilaritySearchRequest,
    conn: Connection = Depends(get_connection),
    current_user: dict = Depends(get_current_user)
):
    results = perform_similarity_search(
        segmentation_id=request.segmentation_id,
        conn=conn,
        user_id=current_user["id"],
        k=request.k
    )

    return {
        "count": len(results),
        "results": results
    }