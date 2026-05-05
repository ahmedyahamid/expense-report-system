"""
Schema mapping helpers: convert ORM objects to response schemas.

Centralising these conversions means the router stays thin and the mapping
logic is easy to test independently.
"""
from app.models.audit import AuditLog
from app.models.expense import ExpenseLineItem, ExpenseReport
from app.models.workflow import ReportApprovalStep
from app.schemas.cost_center import CostCenterOut
from app.schemas.expense import (
    ApprovalStepSummary,
    AuditLogOut,
    ExpenseReportListOut,
    ExpenseReportOut,
    LineItemOut,
)
from app.schemas.user import UserOut
from app.utils.files import receipt_url


def map_line_item(item: ExpenseLineItem) -> LineItemOut:
    return LineItemOut(
        id=item.id,
        category_id=item.category_id,
        category=item.category,
        description=item.description,
        amount=item.amount,
        currency=item.currency,
        exchange_rate=item.exchange_rate,
        amount_base_currency=item.amount_base_currency,
        # Public URL — never the raw filesystem path
        receipt_url=receipt_url(item.receipt_filename_stored),
        receipt_filename_original=item.receipt_filename_original,
    )


def map_approval_step(step: ReportApprovalStep) -> ApprovalStepSummary:
    return ApprovalStepSummary(
        id=step.id,
        approver_id=step.approver_id,
        approver_name=step.approver.full_name,
        step_order=step.step_order,
        status=step.status.value,
        comments=step.comments,
        acted_at=step.acted_at,
    )


def map_audit_log(log: AuditLog) -> AuditLogOut:
    return AuditLogOut(
        id=log.id,
        user_id=log.user_id,
        user_name=log.user.full_name,
        action=log.action,
        old_status=log.old_status,
        new_status=log.new_status,
        comments=log.comments,
        created_at=log.created_at,
    )


def map_report(report: ExpenseReport) -> ExpenseReportOut:
    """Full detail view — requires submitter, cost_center, line_items, steps, and logs to be loaded."""
    return ExpenseReportOut(
        id=report.id,
        report_number=report.report_number,
        title=report.title,
        description=report.description,
        submitter=UserOut.model_validate(report.submitter),
        cost_center=CostCenterOut.model_validate(report.cost_center),
        status=report.status,
        total_amount=report.total_amount,
        base_currency=report.base_currency,
        rejection_reason=report.rejection_reason,
        submitted_at=report.submitted_at,
        created_at=report.created_at,
        updated_at=report.updated_at,
        line_items=[map_line_item(i) for i in report.line_items],
        approval_steps=[map_approval_step(s) for s in report.approval_steps],
        audit_logs=[map_audit_log(lg) for lg in report.audit_logs],
    )


def map_report_list_item(report: ExpenseReport) -> ExpenseReportListOut:
    """Lightweight list view — only requires submitter and cost_center to be loaded."""
    return ExpenseReportListOut(
        id=report.id,
        report_number=report.report_number,
        title=report.title,
        submitter_id=report.submitter_id,
        submitter_name=report.submitter.full_name,
        cost_center_id=report.cost_center_id,
        cost_center_name=report.cost_center.name,
        status=report.status,
        total_amount=report.total_amount,
        base_currency=report.base_currency,
        submitted_at=report.submitted_at,
        created_at=report.created_at,
    )
