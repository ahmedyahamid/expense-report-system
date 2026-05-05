from datetime import datetime, timezone
from decimal import Decimal
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from sqlalchemy.orm import aliased

from app.database import get_db
from app.models.cost_center import CostCenter
from app.models.cost_center_budget import CostCenterBudget
from app.models.expense_category import ExpenseCategory
from app.models.expense import ExpenseReport, ExpenseLineItem, ExpenseStatus
from app.models.user import User, UserRole
from app.schemas.cost_center import (
    CostCenterCreate, CostCenterUpdate, CostCenterOut,
    BudgetSetRequest, BudgetOut,
    MemberOut, ReportCountsOut, CostCenterOverviewOut,
    StatusAmountOut, CategorySpendingOut, MonthlyTrendOut,
)
from app.dependencies import require_admin, get_current_user

router = APIRouter(prefix="/cost-centers", tags=["cost-centers"])

MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun",
               "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]


def _member_out(u: User) -> MemberOut:
    return MemberOut(id=u.id, full_name=u.full_name, email=u.email, role=u.role.value)


async def _get_cc_or_404(db: AsyncSession, cc_id: int) -> CostCenter:
    cc = (await db.execute(select(CostCenter).where(CostCenter.id == cc_id))).scalar_one_or_none()
    if not cc:
        raise HTTPException(status_code=404, detail="Cost center not found")
    return cc


def _assert_cc_access(cc: CostCenter, current_user: User) -> None:
    if current_user.role in (UserRole.super_admin, UserRole.admin):
        return
    if current_user.cost_center_id != cc.id:
        raise HTTPException(status_code=403, detail="Access denied")


def _row_to_out(cc: CostCenter, owner_name, owner_email, total_budget, total_spent) -> CostCenterOut:
    return CostCenterOut(
        id=cc.id,
        name=cc.name,
        code=cc.code,
        description=cc.description,
        is_active=cc.is_active,
        created_at=cc.created_at,
        owner_id=cc.owner_id,
        owner_name=owner_name,
        owner_email=owner_email,
        total_budget=Decimal(str(total_budget)) if total_budget is not None else Decimal('0'),
        total_spent=Decimal(str(total_spent)) if total_spent is not None else Decimal('0'),
    )


# ── Standard CRUD ──────────────────────────────────────────────────────────────

@router.get("", response_model=list[CostCenterOut], summary="List cost centers")
async def list_cost_centers(
    active_only: bool = False,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    year = datetime.now(timezone.utc).year
    OwnerAlias = aliased(User, flat=True)

    budget_subq = (
        select(func.coalesce(func.sum(CostCenterBudget.annual_budget), 0))
        .where(CostCenterBudget.cost_center_id == CostCenter.id, CostCenterBudget.year == year)
        .correlate(CostCenter)
        .scalar_subquery()
    )
    spent_subq = (
        select(func.coalesce(func.sum(ExpenseReport.total_amount), 0))
        .where(
            ExpenseReport.cost_center_id == CostCenter.id,
            ExpenseReport.status == ExpenseStatus.approved,
        )
        .correlate(CostCenter)
        .scalar_subquery()
    )

    q = (
        select(
            CostCenter,
            OwnerAlias.full_name.label("owner_name"),
            OwnerAlias.email.label("owner_email"),
            budget_subq.label("total_budget"),
            spent_subq.label("total_spent"),
        )
        .outerjoin(OwnerAlias, OwnerAlias.id == CostCenter.owner_id)
    )

    if active_only:
        q = q.where(CostCenter.is_active == True)  # noqa: E712
    if current_user.role not in (UserRole.super_admin, UserRole.admin):
        q = q.where(CostCenter.id == current_user.cost_center_id)

    result = await db.execute(q.order_by(CostCenter.name))
    return [
        _row_to_out(cc, owner_name, owner_email, total_budget, total_spent)
        for cc, owner_name, owner_email, total_budget, total_spent in result.all()
    ]


@router.post("", response_model=CostCenterOut, status_code=status.HTTP_201_CREATED, summary="Create cost center (admin)")
async def create_cost_center(
    payload: CostCenterCreate,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin),
):
    existing = (await db.execute(select(CostCenter).where(CostCenter.code == payload.code))).scalar_one_or_none()
    if existing:
        raise HTTPException(status_code=400, detail="Cost center code already exists")
    cc = CostCenter(**payload.model_dump())
    db.add(cc)
    await db.commit()
    await db.refresh(cc)

    owner_name = owner_email = None
    if cc.owner_id:
        owner = (await db.execute(select(User).where(User.id == cc.owner_id))).scalar_one_or_none()
        if owner:
            owner_name, owner_email = owner.full_name, owner.email

    return _row_to_out(cc, owner_name, owner_email, Decimal('0'), Decimal('0'))


@router.patch("/{cc_id}", response_model=CostCenterOut, summary="Update cost center (admin)")
async def update_cost_center(
    cc_id: int,
    payload: CostCenterUpdate,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin),
):
    cc = await _get_cc_or_404(db, cc_id)
    for field, value in payload.model_dump(exclude_none=True).items():
        setattr(cc, field, value)
    await db.commit()
    await db.refresh(cc)

    owner_name = owner_email = None
    if cc.owner_id:
        owner = (await db.execute(select(User).where(User.id == cc.owner_id))).scalar_one_or_none()
        if owner:
            owner_name, owner_email = owner.full_name, owner.email

    return _row_to_out(cc, owner_name, owner_email, Decimal('0'), Decimal('0'))


@router.delete("/{cc_id}", status_code=status.HTTP_204_NO_CONTENT, summary="Deactivate cost center (admin)")
async def delete_cost_center(
    cc_id: int,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin),
):
    cc = await _get_cc_or_404(db, cc_id)
    cc.is_active = False
    await db.commit()


# ── Overview ───────────────────────────────────────────────────────────────────

@router.get("/{cc_id}/overview", response_model=CostCenterOverviewOut, summary="Cost center overview")
async def get_overview(
    cc_id: int,
    year: int = None,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    cc = await _get_cc_or_404(db, cc_id)
    _assert_cc_access(cc, current_user)

    budget_year = year or datetime.now(timezone.utc).year

    # Owner
    owner_user = None
    if cc.owner_id:
        owner_user = (await db.execute(select(User).where(User.id == cc.owner_id))).scalar_one_or_none()

    # Budgets
    budgets_result = await db.execute(
        select(CostCenterBudget, ExpenseCategory.name)
        .join(ExpenseCategory, CostCenterBudget.category_id == ExpenseCategory.id)
        .where(CostCenterBudget.cost_center_id == cc_id, CostCenterBudget.year == budget_year)
        .order_by(ExpenseCategory.name)
    )
    budgets = [
        BudgetOut(
            category_id=b.category_id,
            category_name=cat_name,
            annual_budget=b.annual_budget,
            year=b.year,
        )
        for b, cat_name in budgets_result
    ]
    total_budget = sum(b.annual_budget for b in budgets)

    # Report counts and amounts by status
    status_rows = (await db.execute(
        select(
            ExpenseReport.status,
            func.count(ExpenseReport.id).label("cnt"),
            func.coalesce(func.sum(ExpenseReport.total_amount), 0).label("amount"),
        )
        .where(ExpenseReport.cost_center_id == cc_id)
        .group_by(ExpenseReport.status)
    )).all()

    counts_map = {row.status: row.cnt for row in status_rows}
    report_counts = ReportCountsOut(
        draft=counts_map.get(ExpenseStatus.draft, 0),
        submitted=counts_map.get(ExpenseStatus.submitted, 0),
        under_review=counts_map.get(ExpenseStatus.under_review, 0),
        approved=counts_map.get(ExpenseStatus.approved, 0),
        rejected=counts_map.get(ExpenseStatus.rejected, 0),
    )
    total_reports = sum(counts_map.values())
    total_submitted = total_reports - counts_map.get(ExpenseStatus.draft, 0)

    status_amounts = [
        StatusAmountOut(status=row.status.value, count=row.cnt, amount=Decimal(str(row.amount)))
        for row in status_rows
    ]

    # Aggregates for gauge
    amounts_map = {row.status: Decimal(str(row.amount)) for row in status_rows}
    total_spent = amounts_map.get(ExpenseStatus.approved, Decimal('0'))
    total_pending = (
        amounts_map.get(ExpenseStatus.submitted, Decimal('0'))
        + amounts_map.get(ExpenseStatus.under_review, Decimal('0'))
    )

    # Category spending via line items
    approved_by_cat_rows = (await db.execute(
        select(
            ExpenseLineItem.category_id,
            ExpenseCategory.name,
            func.coalesce(func.sum(ExpenseLineItem.amount_base_currency), 0).label("spent"),
        )
        .join(ExpenseReport, ExpenseReport.id == ExpenseLineItem.report_id)
        .join(ExpenseCategory, ExpenseCategory.id == ExpenseLineItem.category_id)
        .where(
            ExpenseReport.cost_center_id == cc_id,
            ExpenseReport.status == ExpenseStatus.approved,
        )
        .group_by(ExpenseLineItem.category_id, ExpenseCategory.name)
    )).all()

    pending_by_cat_rows = (await db.execute(
        select(
            ExpenseLineItem.category_id,
            func.coalesce(func.sum(ExpenseLineItem.amount_base_currency), 0).label("pending"),
        )
        .join(ExpenseReport, ExpenseReport.id == ExpenseLineItem.report_id)
        .where(
            ExpenseReport.cost_center_id == cc_id,
            ExpenseReport.status.in_([ExpenseStatus.submitted, ExpenseStatus.under_review]),
        )
        .group_by(ExpenseLineItem.category_id)
    )).all()

    budget_map = {b.category_id: b.annual_budget for b in budgets}
    budget_names = {b.category_id: b.category_name for b in budgets}
    approved_map = {r.category_id: (r.name, Decimal(str(r.spent))) for r in approved_by_cat_rows}
    pending_map = {r.category_id: Decimal(str(r.pending)) for r in pending_by_cat_rows}

    all_cat_ids = set(budget_map.keys()) | set(approved_map.keys()) | set(pending_map.keys())
    category_spending = sorted([
        CategorySpendingOut(
            category_id=cid,
            category_name=budget_names.get(cid) or approved_map.get(cid, ('Unknown',))[0],
            budget=budget_map.get(cid, Decimal('0')),
            spent=approved_map.get(cid, ('', Decimal('0')))[1],
            pending=pending_map.get(cid, Decimal('0')),
        )
        for cid in all_cat_ids
    ], key=lambda x: x.category_name)

    # Monthly trend (approved spending, current year)
    monthly_rows = (await db.execute(
        select(
            func.extract("month", ExpenseReport.created_at).label("month"),
            func.coalesce(func.sum(ExpenseReport.total_amount), 0).label("spent"),
        )
        .where(
            ExpenseReport.cost_center_id == cc_id,
            ExpenseReport.status == ExpenseStatus.approved,
            func.extract("year", ExpenseReport.created_at) == budget_year,
        )
        .group_by(func.extract("month", ExpenseReport.created_at))
    )).all()

    monthly_spent_map = {int(r.month): Decimal(str(r.spent)) for r in monthly_rows}
    monthly_budget_target = (total_budget / 12).quantize(Decimal('0.01')) if total_budget else Decimal('0')
    monthly_trend = [
        MonthlyTrendOut(
            month=m,
            spent=monthly_spent_map.get(m, Decimal('0')),
            budget_target=monthly_budget_target,
        )
        for m in range(1, 13)
    ]

    return CostCenterOverviewOut(
        id=cc.id,
        name=cc.name,
        code=cc.code,
        description=cc.description,
        is_active=cc.is_active,
        created_at=cc.created_at,
        owner=_member_out(owner_user) if owner_user else None,
        budgets=budgets,
        report_counts=report_counts,
        total_reports=total_reports,
        total_submitted=total_submitted,
        total_budget=total_budget,
        total_spent=total_spent,
        total_pending=total_pending,
        status_amounts=status_amounts,
        category_spending=category_spending,
        monthly_trend=monthly_trend,
    )


# ── Budget management (admin only) ─────────────────────────────────────────────

@router.put(
    "/{cc_id}/budgets",
    response_model=list[BudgetOut],
    summary="Set annual budgets per category for a cost center (admin)",
)
async def set_budgets(
    cc_id: int,
    payload: BudgetSetRequest,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin),
):
    cc = await _get_cc_or_404(db, cc_id)

    for item in payload.budgets:
        existing = (await db.execute(
            select(CostCenterBudget).where(
                CostCenterBudget.cost_center_id == cc.id,
                CostCenterBudget.category_id == item.category_id,
                CostCenterBudget.year == payload.year,
            )
        )).scalar_one_or_none()

        if existing:
            existing.annual_budget = item.annual_budget
        else:
            db.add(CostCenterBudget(
                cost_center_id=cc.id,
                category_id=item.category_id,
                annual_budget=item.annual_budget,
                year=payload.year,
            ))

    await db.commit()

    result = await db.execute(
        select(CostCenterBudget, ExpenseCategory.name)
        .join(ExpenseCategory, CostCenterBudget.category_id == ExpenseCategory.id)
        .where(CostCenterBudget.cost_center_id == cc_id, CostCenterBudget.year == payload.year)
        .order_by(ExpenseCategory.name)
    )
    return [
        BudgetOut(category_id=b.category_id, category_name=cat_name,
                  annual_budget=b.annual_budget, year=b.year)
        for b, cat_name in result
    ]
