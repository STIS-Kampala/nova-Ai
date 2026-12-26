"""The only file that talks to OpenAI: credits, safe errors and token counts live here."""

import base64
import hashlib
import json
import logging
from collections.abc import Callable
from datetime import UTC
from functools import lru_cache

import openai
from openai import OpenAI
from openai.lib._pydantic import to_strict_json_schema
from pydantic import BaseModel, ValidationError
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.config import settings
from app.db import now
from app.errors import AppError
from app.models import AiUsage, Store, User
from app.services.insights import CAIRO

log = logging.getLogger("nova.ai")

CREDITS = {
    "store_builder": 5,
    "product_listing": 2,
    "photo": 8,
    "campaign": 3,
    "assistant": 3,
    "insight": 2,
    "support": 0,
}


@lru_cache
def get_client() -> OpenAI:
    return OpenAI(api_key=settings.openai_api_key, timeout=180, max_retries=1)


def is_configured() -> bool:
    return bool(settings.openai_api_key)


def credits_used(db: Session, user_id: str) -> int:
    month_start = now().astimezone(CAIRO).replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    return db.scalar(
        select(func.coalesce(func.sum(AiUsage.credits), 0)).where(
            AiUsage.user_id == user_id, AiUsage.created_at >= month_start.astimezone(UTC)
        )
    )


def reserve(db: Session, user_id: str, store: Store | None, feature: str) -> AiUsage:
    """Take the credits before calling, so parallel requests cannot overspend."""
    if not is_configured():
        raise AppError(503, "ai_not_configured", "AI is not set up on this server yet")
    cost = CREDITS[feature]
    user = db.scalar(select(User).where(User.id == user_id).with_for_update())
    if cost and credits_used(db, user_id) + cost > user.monthly_ai_credits:
        db.rollback()
        raise AppError(402, "no_credits", "This month's AI credits are used up")
    usage = AiUsage(
        user_id=user_id, store_id=store.id if store else None, feature=feature, credits=cost
    )
    db.add(usage)
    db.commit()
    return usage


def refund(db: Session, usage: AiUsage) -> None:
    db.rollback()
    db.delete(usage)
    db.commit()


def _translate(error: Exception) -> AppError:
    # OpenAI's own messages are never logged or shown: a bad-key error quotes part of the key.
    status = getattr(error, "status_code", None)
    code = getattr(error, "code", None)
    log.warning("OpenAI call failed: %s status=%s code=%s", type(error).__name__, status, code)
    if isinstance(error, (openai.AuthenticationError, openai.PermissionDeniedError)):
        return AppError(503, "ai_key_rejected", "The AI provider rejected this server's key")
    if isinstance(error, openai.RateLimitError):
        if code in (None, "rate_limit_exceeded", "slow_down"):
            return AppError(503, "ai_busy", "The AI service is busy, try again shortly")
        # Every other code here is about money: no credit left, or a spending limit reached.
        return AppError(503, "ai_no_balance", "The AI account is out of credit or at its limit")
    if isinstance(error, openai.APIConnectionError):
        return AppError(504, "ai_unreachable", "The AI service did not respond")
    if code in ("moderation_blocked", "content_policy_violation"):
        return AppError(422, "ai_refused", "The AI service refused this request")
    return AppError(502, "ai_failed", "The AI service could not complete this")


def call[T](
    db: Session, user_id: str, store: Store | None, feature: str, request: Callable[[OpenAI], T]
) -> T:
    """Run one OpenAI request, charging credits only when it works."""
    usage = reserve(db, user_id, store, feature)
    try:
        result = request(get_client())
    except (openai.OpenAIError, ValidationError) as error:
        refund(db, usage)
        raise _translate(error) from None
    except Exception:
        refund(db, usage)
        raise
    record_tokens(db, usage, result)
    return result


def record_tokens(db: Session, usage: AiUsage, result: object) -> None:
    tokens = getattr(result, "usage", None)
    usage.model = getattr(result, "model", None) or ""
    usage.input_tokens += getattr(tokens, "input_tokens", 0) or 0
    usage.output_tokens += getattr(tokens, "output_tokens", 0) or 0
    db.commit()


def user_tag(user_id: str) -> str:
    return hashlib.sha256(user_id.encode()).hexdigest()


def image_part(data: bytes) -> dict:
    encoded = base64.b64encode(data).decode()
    return {
        "type": "input_image",
        "detail": "high",
        "image_url": f"data:image/jpeg;base64,{encoded}",
    }


def write[Draft: BaseModel](
    db: Session,
    user_id: str,
    store: Store | None,
    feature: str,
    instructions: str,
    data: dict,
    shape: type[Draft],
    images: list[bytes] = (),
) -> Draft:
    """Ask for an answer that must match `shape`."""
    content = [
        {"type": "input_text", "text": json.dumps(data, ensure_ascii=False, default=str)},
        *(image_part(image) for image in images),
    ]

    def request(client: OpenAI):
        response = client.responses.parse(
            model=settings.openai_text_model,
            instructions=instructions,
            input=[{"role": "user", "content": content}],
            text_format=shape,
            max_output_tokens=12_000,
            store=False,
            safety_identifier=user_tag(user_id),
        )
        if response.output_parsed is None:
            log.warning("No usable answer for %s: status=%s", feature, response.status)
            raise AppError(502, "ai_failed", "The AI service gave no usable answer")
        return response

    return call(db, user_id, store, feature, request).output_parsed


class Tool:
    """A function the model may call. `run` receives the validated arguments."""

    def __init__(self, name: str, description: str, args: type[BaseModel], run: Callable):
        self.name, self.args, self.run = name, args, run
        self.spec = {
            "type": "function",
            "name": name,
            "description": description,
            "parameters": to_strict_json_schema(args),
            "strict": True,
        }

    def __call__(self, raw_arguments: str) -> dict:
        try:
            return self.run(self.args.model_validate_json(raw_arguments))
        except ValidationError:
            return {"error": "invalid_arguments"}
        except AppError as error:
            return {"error": error.code, "message": error.message, "details": error.details}


def run_with_tools(
    db: Session,
    user_id: str,
    store: Store,
    feature: str,
    model: str,
    instructions: str,
    messages: list[dict],
    tools: list[Tool],
    max_rounds: int = 10,
    on_step: Callable[[str, dict], None] = lambda name, result: None,
) -> str:
    """Let the model call our tools until it has an answer. One charge covers the whole loop."""
    by_name = {tool.name: tool for tool in tools}
    history = list(messages)
    usage = reserve(db, user_id, store, feature)
    try:
        for round_number in range(max_rounds):
            is_last = round_number == max_rounds - 1
            response = get_client().responses.create(
                model=model,
                instructions=instructions,
                input=history,
                tools=[tool.spec for tool in tools],
                tool_choice="none" if is_last else "auto",
                parallel_tool_calls=False,
                max_output_tokens=6_000,
                store=False,
                include=["reasoning.encrypted_content"],
                safety_identifier=user_tag(user_id),
            )
            record_tokens(db, usage, response)
            calls = [item for item in response.output if item.type == "function_call"]
            if not calls:
                if not response.output_text.strip():
                    raise AppError(502, "ai_failed", "The AI service gave no usable answer")
                return response.output_text.strip()
            history += [item.to_dict() for item in response.output]
            for item in calls:
                tool = by_name.get(item.name)
                result = tool(item.arguments) if tool else {"error": "unknown_tool"}
                on_step(item.name, result)
                history.append(
                    {
                        "type": "function_call_output",
                        "call_id": item.call_id,
                        "output": json.dumps(result, ensure_ascii=False, default=str),
                    }
                )
    except openai.OpenAIError as error:
        refund(db, usage)
        raise _translate(error) from None
    except Exception:
        refund(db, usage)
        raise
    raise AppError(502, "ai_failed", "The AI service gave no usable answer")
