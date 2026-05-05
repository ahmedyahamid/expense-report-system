from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from sqlalchemy.orm import selectinload
from app.database import get_db
from app.models.workflow import ApprovalWorkflow
from app.models.user import User
from app.schemas.workflow import WorkflowCreate, WorkflowOut
from app.dependencies import require_admin

router = APIRouter(prefix="/workflows", tags=["workflows"])


def _serialize(wf: ApprovalWorkflow) -> WorkflowOut:
    return WorkflowOut(
        id=wf.id,
        cost_center_id=wf.cost_center_id,
        approver_id=wf.approver_id,
        approver_name=wf.approver.full_name,
        threshold_amount=wf.threshold_amount,
        step_order=wf.step_order,
        is_active=wf.is_active,
        created_at=wf.created_at,
    )


@router.get("", response_model=list[WorkflowOut])
async def list_workflows(
    cost_center_id: int | None = None,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin),
):
    q = select(ApprovalWorkflow).options(selectinload(ApprovalWorkflow.approver))
    if cost_center_id:
        q = q.where(ApprovalWorkflow.cost_center_id == cost_center_id)
    result = await db.execute(q.order_by(ApprovalWorkflow.cost_center_id, ApprovalWorkflow.step_order))
    return [_serialize(wf) for wf in result.scalars()]


@router.post("", response_model=WorkflowOut, status_code=status.HTTP_201_CREATED)
async def create_workflow_step(
    payload: WorkflowCreate,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin),
):
    wf = ApprovalWorkflow(**payload.model_dump())
    db.add(wf)
    await db.commit()
    await db.refresh(wf)

    # Re-query with approver loaded
    result = await db.execute(
        select(ApprovalWorkflow)
        .options(selectinload(ApprovalWorkflow.approver))
        .where(ApprovalWorkflow.id == wf.id)
    )
    wf = result.scalar_one()
    return _serialize(wf)


@router.delete("/{wf_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_workflow_step(
    wf_id: int,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin),
):
    wf = (await db.execute(select(ApprovalWorkflow).where(ApprovalWorkflow.id == wf_id))).scalar_one_or_none()
    if not wf:
        raise HTTPException(status_code=404, detail="Workflow step not found")
    wf.is_active = False
    await db.commit()
