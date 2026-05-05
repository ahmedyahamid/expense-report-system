from datetime import datetime, timezone
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from app.models.expense import ExpenseReport


async def generate_report_number(db: AsyncSession) -> str:
    year = datetime.now(timezone.utc).year
    prefix = f"EXP-{year}-"
    result = await db.execute(
        select(func.count(ExpenseReport.id)).where(
            ExpenseReport.report_number.like(f"{prefix}%")
        )
    )
    count = result.scalar() or 0
    return f"{prefix}{count + 1:05d}"
