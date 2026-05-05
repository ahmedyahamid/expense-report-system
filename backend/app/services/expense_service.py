"""
Core expense report business logic.

Route handlers delegate to these functions so that the HTTP layer stays thin
and the domain rules (state machine, audit trail, notifications) stay testable.
"""
from datetime import datetime, timezone
from decimal import Decimal

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models.audit import AuditLog
from app.models.expense import ExpenseLineItem, ExpenseReport, ExpenseStatus
from app.models.user import User, UserRole
from app.models.workflow import ApprovalStepStatus, ReportApprovalStep
from app.services import notification_service
from app.services.report_number import generate_report_number
from app.services.workflow_service import (
    create_approval_steps,
    get_next_pending_step,
    process_approval,
)
from app.utils.files import save_receipt


# ── Query helpers ────────────────────────────────────────────────────────────

def full_report_options():
    """Eager-load options that satisfy the detailed ExpenseReportOut schema."""
    return [
        selectinload(ExpenseReport.submitter),
        selectinload(ExpenseReport.cost_center),
        selectinload(ExpenseReport.line_items).selectinload(ExpenseLineItem.category),
        selectinload(ExpenseReport.approval_steps).selectinload(ReportApprovalStep.approver),
        selectinload(ExpenseReport.audit_logs).selectinload(AuditLog.user),
    ]


async def get_report_or_404(db: AsyncSession, report_id: int) -> ExpenseReport:
    result = await db.execute(
        select(ExpenseReport)
        .options(*full_report_options())
        .where(ExpenseReport.id == report_id)
    )
    report = result.scalar_one_or_none()
    if not report:
        raise HTTPException(status_code=404, detail="Report not found")
    return report


def assert_can_edit(report: ExpenseReport, user: User) -> None:
    """Raise 403 if the user cannot modify this report in its current state."""
    if report.status not in (ExpenseStatus.draft, ExpenseStatus.rejected):
        raise HTTPException(
            status_code=400,
            detail=f"Report cannot be edited in '{report.status.value}' status",
        )
    if user.role not in (UserRole.super_admin, UserRole.admin) and report.submitter_id != user.id:
        raise HTTPException(status_code=403, detail="Access denied")


def assert_can_read(report: ExpenseReport, user: User) -> None:
    """Raise 403 if the user has no business viewing this report."""
    if user.role in (UserRole.super_admin, UserRole.admin):
        return
    is_submitter = report.submitter_id == user.id
    is_approver = any(s.approver_id == user.id for s in report.approval_steps)
    if not is_submitter and not is_approver:
        raise HTTPException(status_code=403, detail="Access denied")


# ── Write operations ─────────────────────────────────────────────────────────

async def create_report(
    db: AsyncSession,
    *,
    title: str,
    description: str | None,
    cost_center_id: int,
    base_currency: str,
    submitter: User,
) -> ExpenseReport:
    report_number = await generate_report_number(db)
    report = ExpenseReport(
        report_number=report_number,
        title=title,
        description=description,
        submitter_id=submitter.id,
        cost_center_id=cost_center_id,
        base_currency=base_currency,
        status=ExpenseStatus.draft,
    )
    db.add(report)
    await db.flush()

    db.add(AuditLog(
        report_id=report.id,
        user_id=submitter.id,
        action="created",
        new_status=ExpenseStatus.draft.value,
    ))
    await db.commit()
    return await get_report_or_404(db, report.id)


async def add_line_item(
    db: AsyncSession,
    *,
    report: ExpenseReport,
    category_id: int,
    description: str,
    amount: Decimal,
    currency: str,
    exchange_rate: Decimal,
    receipt_file,
    actor: User,
) -> ExpenseReport:
    assert_can_edit(report, actor)

    stored_filename, original_filename = await save_receipt(receipt_file)
    amount_base = amount * exchange_rate

    db.add(ExpenseLineItem(
        report_id=report.id,
        category_id=category_id,
        description=description,
        amount=amount,
        currency=currency,
        exchange_rate=exchange_rate,
        amount_base_currency=amount_base,
        receipt_filename_stored=stored_filename,
        receipt_filename_original=original_filename,
    ))
    report.total_amount = (report.total_amount or Decimal(0)) + amount_base
    await db.commit()
    return await get_report_or_404(db, report.id)


async def remove_line_item(
    db: AsyncSession,
    *,
    report: ExpenseReport,
    item_id: int,
    actor: User,
) -> ExpenseReport:
    assert_can_edit(report, actor)

    item = (await db.execute(
        select(ExpenseLineItem).where(
            ExpenseLineItem.id == item_id,
            ExpenseLineItem.report_id == report.id,
        )
    )).scalar_one_or_none()
    if not item:
        raise HTTPException(status_code=404, detail="Line item not found")

    report.total_amount = (report.total_amount or Decimal(0)) - item.amount_base_currency
    await db.delete(item)
    await db.commit()
    return await get_report_or_404(db, report.id)


async def submit_report(
    db: AsyncSession,
    *,
    report: ExpenseReport,
    actor: User,
) -> ExpenseReport:
    """
    Transition a report from Draft (or Rejected) → Submitted → Under Review.

    Steps:
      1. Guards: only the submitter can submit; report must be in a submittable state.
      2. If resubmitting after rejection, delete the previous approval steps.
      3. Update status to Submitted and record the submission timestamp.
      4. Instantiate approval steps from the cost-center workflow.
      5. Immediately advance to Under Review and notify the first approver.
      6. If no workflow steps are configured, auto-approve and notify the submitter.
    """
    if report.submitter_id != actor.id:
        raise HTTPException(status_code=403, detail="Only the submitter can submit this report")
    if report.status not in (ExpenseStatus.draft, ExpenseStatus.rejected):
        raise HTTPException(status_code=400, detail="Report is not in a submittable state")
    if not report.line_items:
        raise HTTPException(status_code=400, detail="Add at least one line item before submitting")

    # Remove previous approval steps when resubmitting after rejection
    if report.status == ExpenseStatus.rejected:
        for step in report.approval_steps:
            await db.delete(step)
        await db.flush()

    old_status = report.status.value
    report.status = ExpenseStatus.submitted
    report.submitted_at = datetime.now(timezone.utc)
    report.rejection_reason = None
    await db.flush()

    await create_approval_steps(db, report)
    db.add(AuditLog(
        report_id=report.id, user_id=actor.id,
        action="submitted", old_status=old_status,
        new_status=ExpenseStatus.submitted.value,
    ))

    next_step = await get_next_pending_step(db, report.id)
    if next_step:
        report.status = ExpenseStatus.under_review
        next_approver = (await db.execute(
            select(User).where(User.id == next_step.approver_id)
        )).scalar_one()
        await db.refresh(report, ["submitter"])
        await notification_service.notify_submitted(db, report, next_approver)
    else:
        # No workflow configured — auto-approve
        report.status = ExpenseStatus.approved
        db.add(AuditLog(
            report_id=report.id, user_id=actor.id,
            action="auto_approved", old_status=ExpenseStatus.submitted.value,
            new_status=ExpenseStatus.approved.value,
            comments="No approval workflow configured for this cost center",
        ))
        await db.refresh(report, ["submitter"])
        await notification_service.notify_approved(db, report, report.submitter)

    await db.commit()
    return await get_report_or_404(db, report.id)


async def approve_or_reject_report(
    db: AsyncSession,
    *,
    report: ExpenseReport,
    action: str,
    comments: str | None,
    actor: User,
) -> ExpenseReport:
    """
    An approver (or admin) approves or rejects the current pending step.

    Admins can act on any pending step even without being the named approver,
    so they can unblock stalled reports.
    """
    if report.status not in (ExpenseStatus.submitted, ExpenseStatus.under_review):
        raise HTTPException(status_code=400, detail="Report is not pending approval")

    # Find a pending step assigned to this actor
    step = (await db.execute(
        select(ReportApprovalStep).where(
            ReportApprovalStep.report_id == report.id,
            ReportApprovalStep.approver_id == actor.id,
            ReportApprovalStep.status == ApprovalStepStatus.pending,
        ).order_by(ReportApprovalStep.step_order).limit(1)
    )).scalar_one_or_none()

    # Admins may act on any pending step even if not the named approver
    if step is None and actor.role in (UserRole.super_admin, UserRole.admin):
        step = (await db.execute(
            select(ReportApprovalStep).where(
                ReportApprovalStep.report_id == report.id,
                ReportApprovalStep.status == ApprovalStepStatus.pending,
            ).order_by(ReportApprovalStep.step_order).limit(1)
        )).scalar_one_or_none()

    if step is None:
        raise HTTPException(status_code=403, detail="You are not an approver for this report at this stage")

    await process_approval(db, report, step, action, comments, actor.id)
    await db.commit()
    return await get_report_or_404(db, report.id)
