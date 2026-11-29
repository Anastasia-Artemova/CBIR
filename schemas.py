from typing import Any
from pydantic import BaseModel, Field


class SegmentationRequest(BaseModel):
    image_id: int = Field(gt=0)

    segmentation_model_name: str = "CLIP-Driven-Universal-Model"
    segmentation_model_version: str = "1.0"
    model_configuration: dict[str, Any] | None = None


class RadiomicsRequest(BaseModel):
    segmentation_id: int = Field(gt=0)


class SimilaritySearchRequest(BaseModel):
    segmentation_id: int = Field(gt=0)
    k: int = Field(default=5, ge=1, le=100)