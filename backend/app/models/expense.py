import enum
from sqlalchemy import (
    Column, DateTime, Enum, ForeignKey, Index, Integer, Numeric, String, Text, func
)
from sqlalchemy.orm import relationship
from app.database import Base


class ExpenseStatus(str, enum.Enum):
    draft = "draft"
    submitted = "submitted"
    under_review = "under_review"
    approved = "approved"
    rejected = "rejected"


class ExpenseReport(Base):
    __tablename__ = "expense_reports"

    id = Column(Integer, primary_key=True, index=True)
    report_number = Column(String(20), unique=True, index=True, nullable=False)
    title = Column(String(255), nullable=False)
    description = Column(Text, nullable=True)
    submitter_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    cost_center_id = Column(Integer, ForeignKey("cost_centers.id"), nullable=False)
    status = Column(Enum(ExpenseStatus), default=ExpenseStatus.draft, nullable=False)
    total_amount = Column(Numeric(15, 2), default=0, nullable=False)
    base_currency = Column(String(3), default="USD", nullable=False)
    rejection_reason = Column(Text, nullable=True)
    submitted_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

    __table_args__ = (
        # Frequently filtered/sorted columns
        Index("ix_expense_reports_submitter_id", "submitter_id"),
        Index("ix_expense_reports_cost_center_id", "cost_center_id"),
        Index("ix_expense_reports_status", "status"),
        Index("ix_expense_reports_created_at", "created_at"),
        # Composite: most list queries filter by submitter + status
        Index("ix_expense_reports_submitter_status", "submitter_id", "status"),
    )

    # Relationships
    submitter = relationship("User", back_populates="submitted_reports", foreign_keys=[submitter_id])
    cost_center = relationship("CostCenter", back_populates="expense_reports")
    line_items = relationship("ExpenseLineItem", back_populates="report", cascade="all, delete-orphan")
    approval_steps = relationship(
        "ReportApprovalStep", back_populates="report",
        cascade="all, delete-orphan", order_by="ReportApprovalStep.step_order",
    )
    notifications = relationship("Notification", back_populates="report")
    audit_logs = relationship("AuditLog", back_populates="report", order_by="AuditLog.created_at")


class ExpenseLineItem(Base):
    __tablename__ = "expense_line_items"

    id = Column(Integer, primary_key=True, index=True)
    report_id = Column(Integer, ForeignKey("expense_reports.id", ondelete="CASCADE"), nullable=False)
    category_id = Column(Integer, ForeignKey("expense_categories.id"), nullable=False)
    description = Column(Text, nullable=False)
    amount = Column(Numeric(15, 2), nullable=False)
    currency = Column(String(3), nullable=False)
    exchange_rate = Column(Numeric(10, 6), default=1.0, nullable=False)
    amount_base_currency = Column(Numeric(15, 2), nullable=False)
    # Stores only the UUID filename, not the full filesystem path
    receipt_filename_stored = Column(String(255), nullable=False)
    receipt_filename_original = Column(String(255), nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    __table_args__ = (
        Index("ix_expense_line_items_report_id", "report_id"),
    )

    # Relationships
    report = relationship("ExpenseReport", back_populates="line_items")
    category = relationship("ExpenseCategory", back_populates="line_items")
