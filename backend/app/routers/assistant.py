from datetime import timedelta

from fastapi import APIRouter, BackgroundTasks
from sqlalchemy import select

from app.ai.assistant import run_assistant
from app.ai.client import is_configured
from app.db import now
from app.deps import Db, OwnedStore
from app.errors import AppError, not_found
from app.models import Approval, AssistantMessage, ProductImage
from app.schemas import ApprovalOut, AssistantIn, AssistantMessageOut
from app.services.approvals import decide

router = APIRouter(prefix="/stores/{store_id}/assistant", tags=["assistant"])
STUCK_AFTER = timedelta(minutes=15)


@router.get("", response_model=list[AssistantMessageOut])
def list_messages(store: OwnedStore, db: Db):
    rows = db.scalars(
        select(AssistantMessage)
        .where(AssistantMessage.store_id == store.id)
        .order_by(AssistantMessage.created_at.desc())
        .limit(60)
    ).all()
    approvals: dict[str, list] = {}
    for approval in db.scalars(
        select(Approval)
        .where(Approval.message_id.in_([row.id for row in rows]))
        .order_by(Approval.created_at)
    ):
        approvals.setdefault(approval.message_id, []).append(ApprovalOut.model_validate(approval))
    messages = []
    for row in reversed(rows):
        message = AssistantMessageOut.model_validate(row)
        message.approvals = approvals.get(row.id, [])
        if message.status == "working" and message.created_at < now() - STUCK_AFTER:
            message.status, message.error = "failed", "interrupted"
        messages.append(message)
    return messages


@router.post("", response_model=AssistantMessageOut, status_code=202)
def send(data: AssistantIn, store: OwnedStore, db: Db, background: BackgroundTasks):
    if not is_configured():
        raise AppError(503, "ai_not_configured", "AI is not set up on this server yet")
    busy = db.scalar(
        select(AssistantMessage.id).where(
            AssistantMessage.store_id == store.id,
            AssistantMessage.status == "working",
            AssistantMessage.created_at > now() - STUCK_AFTER,
        )
    )
    if busy:
        raise AppError(409, "assistant_busy", "The assistant is still working on the last request")
    if data.image_id:
        image = db.get(ProductImage, data.image_id)
        if image is None or image.store_id != store.id:
            raise not_found("Photo")
    db.add(
        AssistantMessage(store_id=store.id, role="merchant", text=data.text, image_id=data.image_id)
    )
    db.flush()
    reply = AssistantMessage(store_id=store.id, role="assistant", status="working")
    db.add(reply)
    db.commit()
    background.add_task(run_assistant, reply.id)
    return reply


def _decide(approval_id: str, store: OwnedStore, db: Db, approve: bool) -> Approval:
    approval = db.scalar(
        select(Approval).where(Approval.id == approval_id, Approval.store_id == store.id)
    )
    if approval is None:
        raise not_found("Request")
    decide(db, store, approval, approve)
    return approval


@router.post("/approvals/{approval_id}/approve", response_model=ApprovalOut)
def approve(approval_id: str, store: OwnedStore, db: Db):
    return _decide(approval_id, store, db, True)


@router.post("/approvals/{approval_id}/decline", response_model=ApprovalOut)
def decline(approval_id: str, store: OwnedStore, db: Db):
    return _decide(approval_id, store, db, False)
