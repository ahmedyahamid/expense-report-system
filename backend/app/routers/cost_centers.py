from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from app.database import get_db
from app.models.cost_center import CostCenter
from app.models.user import User
from app.schemas.cost_center import CostCenterCreate, CostCenterUpdate, CostCenterOut
from app.dependencies import require_admin, get_current_user

router = APIRouter(prefix="/cost-centers", tags=["cost-centers"])


@router.get("", response_model=list[CostCenterOut])
async def list_cost_centers(
    active_only: bool = False,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_user),
):
    q = select(CostCenter)
    if active_only:
        q = q.where(CostCenter.is_active == True)
    result = await db.execute(q.order_by(CostCenter.name))
    return [CostCenterOut.model_validate(cc) for cc in result.scalars()]


@router.post("", response_model=CostCenterOut, status_code=status.HTTP_201_CREATED)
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
    return CostCenterOut.model_validate(cc)


@router.patch("/{cc_id}", response_model=CostCenterOut)
async def update_cost_center(
    cc_id: int,
    payload: CostCenterUpdate,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin),
):
    cc = (await db.execute(select(CostCenter).where(CostCenter.id == cc_id))).scalar_one_or_none()
    if not cc:
        raise HTTPException(status_code=404, detail="Cost center not found")
    for field, value in payload.model_dump(exclude_none=True).items():
        setattr(cc, field, value)
    await db.commit()
    await db.refresh(cc)
    return CostCenterOut.model_validate(cc)


@router.delete("/{cc_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_cost_center(
    cc_id: int,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin),
):
    cc = (await db.execute(select(CostCenter).where(CostCenter.id == cc_id))).scalar_one_or_none()
    if not cc:
        raise HTTPException(status_code=404, detail="Cost center not found")
    cc.is_active = False
    await db.commit()
