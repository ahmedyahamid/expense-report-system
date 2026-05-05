from decimal import Decimal
from typing import Optional
from pydantic import BaseModel


class StatusCount(BaseModel):
    status: str
    count: int
    total_amount: Decimal


class DashboardStats(BaseModel):
    total_reports: int
    pending_approval: int
    approved_this_month: int
    total_amount_this_month: Decimal
    by_status: list[StatusCount]
    # For approvers
    pending_my_approval: Optional[int] = None
    # For admins
    total_users: Optional[int] = None
    total_cost_centers: Optional[int] = None
