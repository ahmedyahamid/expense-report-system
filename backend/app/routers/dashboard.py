from datetime import datetime, timezone
from decimal import Decimal

from fastapi import APIRouter, Depends
from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.dependencies import get_current_user
from app.models.cost_center import CostCenter
from app.models.expense import ExpenseReport, ExpenseStatus
from app.models.user import User, UserRole
from app.models.workflow import ApprovalStepStatus, ReportApprovalStep
from app.schemas.dashboard import DashboardStats, StatusCount

router = APIRouter(prefix="/dashboard", tags=["dashboard"])

_MAX_LIMIT = 200


@router.get("", response_model=DashboardStats, summary="Role-scoped dashboard statistics")
async def get_dashboard(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    now = datetime.now(timezone.utc)
    month_start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    is_admin = current_user.role in (UserRole.super_admin, UserRole.admin)

    # Build the base report scope once so every subsequent query reuses it.
    # Admins see all reports; others see only their own.
    def _scope(q):
        if not is_admin:
            q = q.where(ExpenseReport.submitter_id == current_user.id)
        return q

    total = (await db.execute(_scope(select(func.count(ExpenseReport.id))))).scalar() or 0

    pending = (await db.execute(
        _scope(select(func.count(ExpenseReport.id))).where(
            ExpenseReport.status.in_([ExpenseStatus.submitted, ExpenseStatus.under_review])
        )
    )).scalar() or 0

    approved_month = (await db.execute(
        _scope(select(func.count(ExpenseReport.id))).where(
            ExpenseReport.status == ExpenseStatus.approved,
            ExpenseReport.updated_at >= month_start,
        )
    )).scalar() or 0

    total_amount_month = (await db.execute(
        _scope(
            select(func.coalesce(func.sum(ExpenseReport.total_amount), 0))
        ).where(
            ExpenseReport.status == ExpenseStatus.approved,
            ExpenseReport.updated_at >= month_start,
        )
    )).scalar() or Decimal(0)

    by_status_rows = (await db.execute(
        _scope(
            select(
                ExpenseReport.status,
                func.count(ExpenseReport.id).label("count"),
                func.coalesce(func.sum(ExpenseReport.total_amount), 0).label("total"),
            )
        ).group_by(ExpenseReport.status)
    )).all()
    by_status = [
        StatusCount(status=r.status.value, count=r.count, total_amount=r.total)
        for r in by_status_rows
    ]

    # Steps pending this user's approval (shown to all roles — anyone can be an approver)
    pending_my_approval = (await db.execute(
        select(func.count(ReportApprovalStep.id)).where(
            ReportApprovalStep.approver_id == current_user.id,
            ReportApprovalStep.status == ApprovalStepStatus.pending,
        )
    )).scalar() or 0

    total_users = None
    total_cost_centers = None
    if is_admin:
        total_users = (await db.execute(
            select(func.count(User.id)).where(User.is_active == True)  # noqa: E712
        )).scalar() or 0
        total_cost_centers = (await db.execute(
            select(func.count(CostCenter.id)).where(CostCenter.is_active == True)  # noqa: E712
        )).scalar() or 0

    return DashboardStats(
        total_reports=total,
        pending_approval=pending,
        approved_this_month=approved_month,
        total_amount_this_month=total_amount_month,
        by_status=by_status,
        pending_my_approval=pending_my_approval,
        total_users=total_users,
        total_cost_centers=total_cost_centers,
    )
