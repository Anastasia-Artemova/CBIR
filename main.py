from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware

from auth.helper import get_current_user
from auth.router import router as auth_router

from similarity_search.similarity_search import (
    router as similarity_search_router
)
from upload.upload import router as upload_router
from segmentation.segmentation import (
    router as segmentation_router
)
from radiomics_extractor.radiomics_extractor import (
    router as radiomics_router
)
from projects.project_handling import (
    router as projects_router
)


app = FastAPI(
    title="CBIR Radiomics Retrieval API",
    version="1.0.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://localhost:5173",
        "http://localhost:4200",
        "http://127.0.0.1:3000",
        "http://127.0.0.1:5173",
        "http://127.0.0.1:4200"
    ],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"]
)

app.include_router(auth_router)

app.include_router(
    upload_router,
    dependencies=[Depends(get_current_user)]
)

app.include_router(
    segmentation_router,
    dependencies=[Depends(get_current_user)]
)

app.include_router(
    radiomics_router,
    dependencies=[Depends(get_current_user)]
)

app.include_router(
    similarity_search_router,
    dependencies=[Depends(get_current_user)]
)

app.include_router(
    projects_router,
    dependencies=[Depends(get_current_user)]
)


@app.get("/health")
def health_check():
    return {"status": "healthy"}