import re
from datetime import datetime
from decimal import Decimal
from typing import Optional
from pydantic import BaseModel, field_validator
from app.models.expense import ExpenseStatus
from app.schemas.user import UserOut
from app.schemas.cost_center import CostCenterOut
from app.schemas.expense_category import CategoryOut

# ISO 4217 currency code: exactly 3 uppercase letters
_CURRENCY_RE = re.compile(r"^[A-Z]{3}$")


def _validate_currency(v: str) -> str:
    v = v.strip().upper()
    if not _CURRENCY_RE.match(v):
        raise ValueError("Currency must be a 3-letter ISO 4217 code (e.g. USD, EUR)")
    return v


def _validate_positive_amount(v: Decimal) -> Decimal:
    if v <= 0:
        raise ValueError("Amount must be greater than zero")
    return v


class LineItemOut(BaseModel):
    id: int
    category_id: int
    category: CategoryOut
    description: str
    amount: Decimal
    currency: str
    exchange_rate: Decimal
    amount_base_currency: Decimal
    # Public URL — never the raw filesystem path
    receipt_url: str
    receipt_filename_original: str

    model_config = {"from_attributes": True}


class ExpenseReportCreate(BaseModel):
    title: str
    description: Optional[str] = None
    cost_center_id: int
    # Default is populated from settings at runtime; USD is a safe fallback
    base_currency: str = "USD"

    @field_validator("title")
    @classmethod
    def title_not_empty(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("Title cannot be blank")
        if len(v) > 255:
            raise ValueError("Title must be 255 characters or fewer")
        return v

    @field_validator("base_currency")
    @classmethod
    def validate_currency(cls, v: str) -> str:
        return _validate_currency(v)


class ExpenseReportUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    cost_center_id: Optional[int] = None
    base_currency: Optional[str] = None

    @field_validator("title")
    @classmethod
    def title_not_empty(cls, v: Optional[str]) -> Optional[str]:
        if v is not None:
            v = v.strip()
            if not v:
                raise ValueError("Title cannot be blank")
            if len(v) > 255:
                raise ValueError("Title must be 255 characters or fewer")
        return v

    @field_validator("base_currency")
    @classmethod
    def validate_currency(cls, v: Optional[str]) -> Optional[str]:
        return _validate_currency(v) if v is not None else v


class ApprovalAction(BaseModel):
    action: str  # "approve" | "reject"
    comments: Optional[str] = None

    @field_validator("action")
    @classmethod
    def validate_action(cls, v: str) -> str:
        if v not in ("approve", "reject"):
            raise ValueError("action must be 'approve' or 'reject'")
        return v

    @field_validator("comments")
    @classmethod
    def strip_comments(cls, v: Optional[str]) -> Optional[str]:
        return v.strip() if v else v


class ExpenseReportListOut(BaseModel):
    id: int
    report_number: str
    title: str
    submitter_id: int
    submitter_name: str
    cost_center_id: int
    cost_center_name: str
    status: ExpenseStatus
    total_amount: Decimal
    base_currency: str
    submitted_at: Optional[datetime]
    created_at: datetime

    model_config = {"from_attributes": True}


class PaginatedReportsOut(BaseModel):
    items: list[ExpenseReportListOut]
    total: int
    skip: int
    limit: int


class ApprovalStepSummary(BaseModel):
    id: int
    approver_id: int
    approver_name: str
    step_order: int
    status: str
    comments: Optional[str]
    acted_at: Optional[datetime]


class AuditLogOut(BaseModel):
    id: int
    user_id: int
    user_name: str
    action: str
    old_status: Optional[str]
    new_status: Optional[str]
    comments: Optional[str]
    created_at: datetime


class ExpenseReportOut(BaseModel):
    id: int
    report_number: str
    title: str
    description: Optional[str]
    submitter: UserOut
    cost_center: CostCenterOut
    status: ExpenseStatus
    total_amount: Decimal
    base_currency: str
    rejection_reason: Optional[str]
    submitted_at: Optional[datetime]
    created_at: datetime
    updated_at: Optional[datetime]
    line_items: list[LineItemOut] = []
    approval_steps: list[ApprovalStepSummary] = []
    audit_logs: list[AuditLogOut] = []

    model_config = {"from_attributes": True}
