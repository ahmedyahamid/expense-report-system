from datetime import datetime
from decimal import Decimal
from typing import Optional
from pydantic import BaseModel


class WorkflowCreate(BaseModel):
    cost_center_id: int
    approver_id: int
    threshold_amount: Optional[Decimal] = None
    step_order: int


class WorkflowOut(BaseModel):
    id: int
    cost_center_id: int
    approver_id: int
    approver_name: str
    threshold_amount: Optional[Decimal]
    step_order: int
    is_active: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class WorkflowStepOut(BaseModel):
    id: int
    report_id: int
    approver_id: int
    approver_name: str
    step_order: int
    status: str
    comments: Optional[str]
    acted_at: Optional[datetime]

    model_config = {"from_attributes": True}
