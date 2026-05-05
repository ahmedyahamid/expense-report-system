from datetime import datetime
from typing import Optional
from pydantic import BaseModel


class CostCenterCreate(BaseModel):
    name: str
    code: str
    description: Optional[str] = None


class CostCenterUpdate(BaseModel):
    name: Optional[str] = None
    code: Optional[str] = None
    description: Optional[str] = None
    is_active: Optional[bool] = None


class CostCenterOut(BaseModel):
    id: int
    name: str
    code: str
    description: Optional[str]
    is_active: bool
    created_at: datetime

    model_config = {"from_attributes": True}
