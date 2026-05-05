"""
Approval workflow engine.

Responsible for instantiating per-report approval steps from a cost-center's
workflow template and advancing/rejecting those steps as approvers act.
"""
from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.audit import AuditLog
from app.models.expense import ExpenseReport, ExpenseStatus
from app.models.user import User
from app.models.workflow import ApprovalWorkflow, ApprovalStepStatus, ReportApprovalStep
from app.services import notification_service


async def create_approval_steps(db: AsyncSession, report: ExpenseReport) -> None:
    """
    Instantiate ReportApprovalStep rows for a newly submitted report.

    Steps are copied from the cost-center's ApprovalWorkflow, skipping any step
    whose threshold_amount exceeds the report's total (threshold = minimum amount
    required to trigger that step; NULL means always triggered).
    """
    result = await db.execute(
        select(ApprovalWorkflow)
        .where(
            ApprovalWorkflow.cost_center_id == report.cost_center_id,
            ApprovalWorkflow.is_active == True,  # noqa: E712
        )
        .order_by(ApprovalWorkflow.step_order)
    )
    workflows = result.scalars().all()

    for wf in workflows:
        if wf.threshold_amount is not None and report.total_amount < wf.threshold_amount:
            continue
        db.add(ReportApprovalStep(
            report_id=report.id,
            workflow_id=wf.id,
            approver_id=wf.approver_id,
            step_order=wf.step_order,
            status=ApprovalStepStatus.pending,
        ))

    await db.flush()


async def get_next_pending_step(db: AsyncSession, report_id: int) -> ReportApprovalStep | None:
    """Return the lowest-ordered pending step for the report, or None if none exist."""
    result = await db.execute(
        select(ReportApprovalStep)
        .where(
            ReportApprovalStep.report_id == report_id,
            ReportApprovalStep.status == ApprovalStepStatus.pending,
        )
        .order_by(ReportApprovalStep.step_order)
        .limit(1)
    )
    return result.scalar_one_or_none()


async def process_approval(
    db: AsyncSession,
    report: ExpenseReport,
    step: ReportApprovalStep,
    action: str,
    comments: str | None,
    actor_id: int,
) -> None:
    """
    Record an approve/reject decision on a single workflow step and advance the report.

    On approve:
      - If further pending steps exist → keep status Under Review, notify next approver.
      - If this was the last step → mark Approved, notify submitter.
    On reject:
      - Mark all remaining steps Skipped, set report to Rejected, notify submitter.
    """
    old_status = report.status.value
    step.status = ApprovalStepStatus.approved if action == "approve" else ApprovalStepStatus.rejected
    step.comments = comments
    step.acted_at = datetime.now(timezone.utc)

    if action == "reject":
        report.status = ExpenseStatus.rejected
        report.rejection_reason = comments

        # Mark every remaining pending step as skipped so the history stays consistent
        remaining = (await db.execute(
            select(ReportApprovalStep).where(
                ReportApprovalStep.report_id == report.id,
                ReportApprovalStep.status == ApprovalStepStatus.pending,
            )
        )).scalars().all()
        for s in remaining:
            s.status = ApprovalStepStatus.skipped

        db.add(AuditLog(
            report_id=report.id, user_id=actor_id,
            action="rejected", old_status=old_status,
            new_status=report.status.value, comments=comments,
        ))
        await db.flush()
        await db.refresh(report, ["submitter"])
        await notification_service.notify_rejected(db, report, report.submitter, comments or "No reason provided")

    else:
        next_step = await _next_pending_step_after(db, report.id, step.step_order)

        if next_step:
            report.status = ExpenseStatus.under_review
            db.add(AuditLog(
                report_id=report.id, user_id=actor_id,
                action="step_approved", old_status=old_status,
                new_status=report.status.value, comments=comments,
            ))
            await db.flush()
            next_approver = (await db.execute(
                select(User).where(User.id == next_step.approver_id)
            )).scalar_one()
            await db.refresh(report, ["submitter"])
            await notification_service.notify_submitted(db, report, next_approver)
        else:
            report.status = ExpenseStatus.approved
            db.add(AuditLog(
                report_id=report.id, user_id=actor_id,
                action="approved", old_status=old_status,
                new_status=report.status.value, comments=comments,
            ))
            await db.flush()
            await db.refresh(report, ["submitter"])
            await notification_service.notify_approved(db, report, report.submitter)


async def _next_pending_step_after(
    db: AsyncSession, report_id: int, current_order: int
) -> ReportApprovalStep | None:
    """Return the next pending step with step_order > current_order, or None."""
    result = await db.execute(
        select(ReportApprovalStep)
        .where(
            ReportApprovalStep.report_id == report_id,
            ReportApprovalStep.step_order > current_order,
            ReportApprovalStep.status == ApprovalStepStatus.pending,
        )
        .order_by(ReportApprovalStep.step_order)
        .limit(1)
    )
    return result.scalar_one_or_none()
