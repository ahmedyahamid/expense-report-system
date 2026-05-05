from datetime import datetime
from decimal import Decimal
from typing import Optional
from pydantic import BaseModel


class CostCenterCreate(BaseModel):
    name: str
    code: str
    description: Optional[str] = None
    owner_id: Optional[int] = None


class CostCenterUpdate(BaseModel):
    name: Optional[str] = None
    code: Optional[str] = None
    description: Optional[str] = None
    is_active: Optional[bool] = None
    owner_id: Optional[int] = None


class CostCenterOut(BaseModel):
    id: int
    name: str
    code: str
    description: Optional[str]
    is_active: bool
    created_at: datetime
    owner_id: Optional[int] = None
    owner_name: Optional[str] = None
    owner_email: Optional[str] = None
    total_budget: Decimal = Decimal('0')
    total_spent: Decimal = Decimal('0')

    model_config = {"from_attributes": True}


# ── Budget schemas ─────────────────────────────────────────────────────────────

class BudgetItem(BaseModel):
    category_id: int
    annual_budget: Decimal


class BudgetSetRequest(BaseModel):
    year: int
    budgets: list[BudgetItem]


class BudgetOut(BaseModel):
    category_id: int
    category_name: str
    annual_budget: Decimal
    year: int


# ── Overview schemas ───────────────────────────────────────────────────────────

class MemberOut(BaseModel):
    id: int
    full_name: str
    email: str
    role: str


class ReportCountsOut(BaseModel):
    draft: int = 0
    submitted: int = 0
    under_review: int = 0
    approved: int = 0
    rejected: int = 0


class StatusAmountOut(BaseModel):
    status: str
    count: int
    amount: Decimal


class CategorySpendingOut(BaseModel):
    category_id: int
    category_name: str
    budget: Decimal
    spent: Decimal
    pending: Decimal


class MonthlyTrendOut(BaseModel):
    month: int
    spent: Decimal
    budget_target: Decimal


class CostCenterOverviewOut(BaseModel):
    id: int
    name: str
    code: str
    description: Optional[str]
    is_active: bool
    created_at: datetime
    owner: Optional[MemberOut]
    budgets: list[BudgetOut]
    report_counts: ReportCountsOut
    total_reports: int
    total_submitted: int
    total_budget: Decimal
    total_spent: Decimal
    total_pending: Decimal
    status_amounts: list[StatusAmountOut]
    category_spending: list[CategorySpendingOut]
    monthly_trend: list[MonthlyTrendOut]
