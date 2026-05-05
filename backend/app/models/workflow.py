import enum
from sqlalchemy import Boolean, Column, DateTime, Enum, ForeignKey, Index, Integer, Numeric, Text, func
from sqlalchemy.orm import relationship
from app.database import Base


class ApprovalStepStatus(str, enum.Enum):
    pending = "pending"
    approved = "approved"
    rejected = "rejected"
    skipped = "skipped"


class ApprovalWorkflow(Base):
    """Defines the approval chain for a cost center."""
    __tablename__ = "approval_workflows"

    id = Column(Integer, primary_key=True, index=True)
    cost_center_id = Column(Integer, ForeignKey("cost_centers.id"), nullable=False)
    approver_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    # NULL threshold means this step applies to all amounts
    threshold_amount = Column(Numeric(15, 2), nullable=True)
    step_order = Column(Integer, nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    __table_args__ = (
        Index("ix_approval_workflows_cost_center_id", "cost_center_id"),
        Index("ix_approval_workflows_approver_id", "approver_id"),
    )

    # Relationships
    cost_center = relationship("CostCenter", back_populates="approval_workflows")
    approver = relationship("User")
    report_steps = relationship("ReportApprovalStep", back_populates="workflow")


class ReportApprovalStep(Base):
    """One instance of a workflow step for a specific report."""
    __tablename__ = "report_approval_steps"

    id = Column(Integer, primary_key=True, index=True)
    report_id = Column(Integer, ForeignKey("expense_reports.id", ondelete="CASCADE"), nullable=False)
    workflow_id = Column(Integer, ForeignKey("approval_workflows.id"), nullable=False)
    approver_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    step_order = Column(Integer, nullable=False)
    status = Column(Enum(ApprovalStepStatus), default=ApprovalStepStatus.pending, nullable=False)
    comments = Column(Text, nullable=True)
    acted_at = Column(DateTime(timezone=True), nullable=True)

    __table_args__ = (
        Index("ix_report_approval_steps_report_id", "report_id"),
        Index("ix_report_approval_steps_approver_id", "approver_id"),
        Index("ix_report_approval_steps_status", "status"),
        # The most common query: find pending steps for a specific approver
        Index("ix_report_approval_steps_approver_pending", "approver_id", "status"),
    )

    # Relationships
    report = relationship("ExpenseReport", back_populates="approval_steps")
    workflow = relationship("ApprovalWorkflow", back_populates="report_steps")
    approver = relationship("User", back_populates="approval_steps", foreign_keys=[approver_id])
