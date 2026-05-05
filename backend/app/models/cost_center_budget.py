from sqlalchemy import Column, DateTime, ForeignKey, Index, Integer, Numeric, UniqueConstraint, func
from sqlalchemy.orm import relationship
from app.database import Base


class CostCenterBudget(Base):
    __tablename__ = "cost_center_budgets"

    id = Column(Integer, primary_key=True, index=True)
    cost_center_id = Column(Integer, ForeignKey("cost_centers.id"), nullable=False)
    category_id = Column(Integer, ForeignKey("expense_categories.id"), nullable=False)
    annual_budget = Column(Numeric(15, 2), default=0, nullable=False)
    year = Column(Integer, nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

    __table_args__ = (
        UniqueConstraint("cost_center_id", "category_id", "year", name="uq_cc_budget_per_year"),
        Index("ix_cc_budgets_cost_center_id", "cost_center_id"),
    )

    cost_center = relationship("CostCenter", back_populates="budgets")
    category = relationship("ExpenseCategory")
