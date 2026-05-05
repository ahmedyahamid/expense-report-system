from decimal import Decimal
from typing import Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from fastapi.responses import Response
from sqlalchemy import select, func, or_
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.database import get_db
from app.dependencies import get_current_user
from app.models.expense import ExpenseReport, ExpenseStatus
from app.models.user import User, UserRole
from app.models.workflow import ReportApprovalStep
from app.schemas.expense import (
    ApprovalAction,
    ExpenseReportCreate,
    ExpenseReportOut,
    ExpenseReportUpdate,
    PaginatedReportsOut,
)
from app.services import expense_service
from app.services.export_service import export_excel, export_pdf
from app.services.mappers import map_report, map_report_list_item

router = APIRouter(prefix="/expenses", tags=["expenses"])

_MAX_LIMIT = 200


# ── Reports list ─────────────────────────────────────────────────────────────

@router.get(
    "",
    response_model=PaginatedReportsOut,
    summary="List expense reports",
    description=(
        "Admins see all reports. Other roles see reports they submitted or are "
        "an approver on. Supports filtering by status and cost center."
    ),
)
async def list_reports(
    status_filter: Optional[str] = None,
    cost_center_id: Optional[int] = None,
    skip: int = 0,
    limit: int = 50,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    limit = min(limit, _MAX_LIMIT)

    q = select(ExpenseReport).options(
        selectinload(ExpenseReport.submitter),
        selectinload(ExpenseReport.cost_center),
    )

    if current_user.role not in (UserRole.super_admin, UserRole.admin):
        approver_subq = (
            select(ReportApprovalStep.report_id)
            .where(ReportApprovalStep.approver_id == current_user.id)
            .scalar_subquery()
        )
        q = q.where(or_(
            ExpenseReport.submitter_id == current_user.id,
            ExpenseReport.id.in_(approver_subq),
        ))

    if status_filter:
        q = q.where(ExpenseReport.status == status_filter)
    if cost_center_id:
        q = q.where(ExpenseReport.cost_center_id == cost_center_id)

    total = (await db.execute(
        select(func.count()).select_from(q.subquery())
    )).scalar() or 0

    reports = (await db.execute(
        q.order_by(ExpenseReport.created_at.desc()).offset(skip).limit(limit)
    )).scalars().all()

    return PaginatedReportsOut(
        items=[map_report_list_item(r) for r in reports],
        total=total,
        skip=skip,
        limit=limit,
    )


# ── Report CRUD ───────────────────────────────────────────────────────────────

@router.post(
    "",
    response_model=ExpenseReportOut,
    status_code=status.HTTP_201_CREATED,
    summary="Create a draft expense report",
)
async def create_report(
    payload: ExpenseReportCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    report = await expense_service.create_report(
        db,
        title=payload.title,
        description=payload.description,
        cost_center_id=payload.cost_center_id,
        base_currency=payload.base_currency,
        submitter=current_user,
    )
    return map_report(report)


@router.get(
    "/{report_id}",
    response_model=ExpenseReportOut,
    summary="Get a single expense report",
)
async def get_report(
    report_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    report = await expense_service.get_report_or_404(db, report_id)
    expense_service.assert_can_read(report, current_user)
    return map_report(report)


@router.patch(
    "/{report_id}",
    response_model=ExpenseReportOut,
    summary="Update a draft or rejected report's header fields",
)
async def update_report(
    report_id: int,
    payload: ExpenseReportUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    report = await expense_service.get_report_or_404(db, report_id)
    expense_service.assert_can_edit(report, current_user)

    for field, value in payload.model_dump(exclude_none=True).items():
        setattr(report, field, value)
    await db.commit()

    return map_report(await expense_service.get_report_or_404(db, report.id))


@router.delete(
    "/{report_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete a draft or rejected report",
)
async def delete_report(
    report_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    report = await expense_service.get_report_or_404(db, report_id)
    if report.status not in (ExpenseStatus.draft, ExpenseStatus.rejected):
        raise HTTPException(status_code=400, detail="Only draft or rejected reports can be deleted")
    if report.submitter_id != current_user.id and current_user.role not in (UserRole.super_admin, UserRole.admin):
        raise HTTPException(status_code=403, detail="Access denied")
    await db.delete(report)
    await db.commit()


# ── Line items ────────────────────────────────────────────────────────────────

@router.post(
    "/{report_id}/line-items",
    response_model=ExpenseReportOut,
    summary="Add a line item with a mandatory receipt attachment",
)
async def add_line_item(
    report_id: int,
    category_id: int = Form(...),
    description: str = Form(...),
    amount: Decimal = Form(...),
    currency: str = Form(...),
    exchange_rate: Decimal = Form(Decimal("1.0")),
    receipt: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if amount <= 0:
        raise HTTPException(status_code=400, detail="Amount must be greater than zero")
    if exchange_rate <= 0:
        raise HTTPException(status_code=400, detail="Exchange rate must be greater than zero")

    report = await expense_service.get_report_or_404(db, report_id)
    updated = await expense_service.add_line_item(
        db,
        report=report,
        category_id=category_id,
        description=description.strip(),
        amount=amount,
        currency=currency.strip().upper(),
        exchange_rate=exchange_rate,
        receipt_file=receipt,
        actor=current_user,
    )
    return map_report(updated)


@router.delete(
    "/{report_id}/line-items/{item_id}",
    response_model=ExpenseReportOut,
    summary="Remove a line item from a draft or rejected report",
)
async def remove_line_item(
    report_id: int,
    item_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    report = await expense_service.get_report_or_404(db, report_id)
    updated = await expense_service.remove_line_item(
        db, report=report, item_id=item_id, actor=current_user
    )
    return map_report(updated)


# ── Workflow actions ──────────────────────────────────────────────────────────

@router.post(
    "/{report_id}/submit",
    response_model=ExpenseReportOut,
    summary="Submit a draft or rejected report for approval",
)
async def submit_report(
    report_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    report = await expense_service.get_report_or_404(db, report_id)
    updated = await expense_service.submit_report(db, report=report, actor=current_user)
    return map_report(updated)


@router.post(
    "/{report_id}/approve",
    response_model=ExpenseReportOut,
    summary="Approve or reject the current pending approval step",
    description=(
        "The acting user must be the named approver for the current step, "
        "or be an admin/super-admin (who can act on any pending step)."
    ),
)
async def approve_or_reject(
    report_id: int,
    payload: ApprovalAction,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if payload.action == "reject" and not (payload.comments or "").strip():
        raise HTTPException(status_code=400, detail="A rejection reason is required")

    report = await expense_service.get_report_or_404(db, report_id)
    updated = await expense_service.approve_or_reject_report(
        db,
        report=report,
        action=payload.action,
        comments=payload.comments,
        actor=current_user,
    )
    return map_report(updated)


# ── Exports ───────────────────────────────────────────────────────────────────

@router.get("/{report_id}/export/pdf", summary="Download report as PDF")
async def export_report_pdf(
    report_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    report = await expense_service.get_report_or_404(db, report_id)
    expense_service.assert_can_read(report, current_user)
    try:
        pdf_bytes = export_pdf(report)
    except Exception as exc:
        raise HTTPException(status_code=500, detail="PDF generation failed") from exc
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{report.report_number}.pdf"'},
    )


@router.get("/{report_id}/export/excel", summary="Download report as Excel workbook")
async def export_report_excel(
    report_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    report = await expense_service.get_report_or_404(db, report_id)
    expense_service.assert_can_read(report, current_user)
    try:
        xlsx_bytes = export_excel(report)
    except Exception as exc:
        raise HTTPException(status_code=500, detail="Excel generation failed") from exc
    return Response(
        content=xlsx_bytes,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{report.report_number}.xlsx"'},
    )
