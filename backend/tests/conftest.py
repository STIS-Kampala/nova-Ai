"""Runs on a throwaway SQLite file, or on PostgreSQL when TEST_DATABASE_URL is set."""

import io
import os
import tempfile
import uuid
from pathlib import Path

WORK_DIR = Path(tempfile.mkdtemp(prefix="nova-tests-"))
os.environ["DATABASE_URL"] = os.environ.get("TEST_DATABASE_URL", f"sqlite:///{WORK_DIR}/test.db")
os.environ["MEDIA_DIR"] = str(WORK_DIR / "media")
os.environ["OPENAI_API_KEY"] = ""

import httpx2
import openai
import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from PIL import Image

from app.ai import client as ai_client
from app.config import settings
from app.db import SessionLocal
from app.main import app
from app.services import ratelimit

BACKEND = Path(__file__).resolve().parent.parent


@pytest.fixture(scope="session", autouse=True)
def database():
    config = Config(str(BACKEND / "alembic.ini"))
    command.downgrade(config, "base")
    command.upgrade(config, "head")


@pytest.fixture(autouse=True)
def no_leftover_attempts():
    ratelimit._attempts.clear()


@pytest.fixture
def db():
    with SessionLocal() as session:
        yield session


def photo_bytes(color="navy", size=(900, 700), format="PNG") -> bytes:
    buffer = io.BytesIO()
    Image.new("RGB", size, color).save(buffer, format)
    return buffer.getvalue()


class Account:
    """A logged-in browser."""

    def __init__(self, role="merchant"):
        self.http = TestClient(app)
        self.email = f"{uuid.uuid4().hex}@example.com"
        body = {"email": self.email, "name": "Test", "password": "long enough", "role": role}
        assert self.http.post("/api/auth/signup", json=body).status_code == 201

    def ok(self, method, path, **kwargs):
        response = self.http.request(method, f"/api{path}", **kwargs)
        assert response.status_code < 300, response.text
        return response.json() if response.content else None

    def fails(self, method, path, status, **kwargs):
        response = self.http.request(method, f"/api{path}", **kwargs)
        assert response.status_code == status, response.text
        return response.json()["error"]


class Shop(Account):
    """A merchant with an open store and one product on sale."""

    def __init__(self, stock=10, price=500, cost=300):
        super().__init__()
        name = f"shop {uuid.uuid4().hex[:8]}"
        self.store = self.ok("POST", "/stores", json={"name_ar": "متجر", "name_en": name})
        self.path = f"/stores/{self.store['id']}"
        self.slug = self.store["slug"]
        self.product = self.sell(stock=stock, price=price, cost=cost)
        self.ok("PATCH", self.path, json={"phone": "01000000000"})
        self.ok("POST", f"{self.path}/open")

    def draft(self, **fields):
        return self.ok("POST", f"{self.path}/products", json={"raw_name": "Watch", **fields})

    def add_photo(self, product_id):
        files = {"photo": ("p.png", photo_bytes(), "image/png")}
        return self.ok("POST", f"{self.path}/products/{product_id}/images", files=files)

    def sell(self, stock=10, price=500, cost=300):
        product = self.draft(stock=stock, cost_price=cost)
        path = f"{self.path}/products/{product['id']}"
        self.add_photo(product["id"])
        self.ok(
            "PATCH", path, json={"title_ar": "ساعة", "description_ar": "ساعة يد", "price": price}
        )
        return self.ok("POST", f"{path}/publish")

    def order_body(self, quantity=1, phone="01012345678", **extra):
        return {
            "items": [{"product_id": self.product["id"], "quantity": quantity}],
            "idempotency_key": uuid.uuid4().hex,
            "customer_name": "Mona Ali",
            "phone": phone,
            "governorate": "cairo",
            "city": "Nasr City",
            "address": "12 Abbas El Akkad street",
            **extra,
        }

    def order(self, **kwargs):
        placed = self.ok("POST", f"/shop/{self.slug}/orders", json=self.order_body(**kwargs))
        listed = self.ok("GET", f"{self.path}/orders")
        return next(order for order in listed if order["number"] == placed["number"])

    def move(self, order, *statuses):
        for status in statuses:
            order = self.ok(
                "POST",
                f"{self.path}/orders/{order['id']}/status",
                json={"status": status, "courier": "Bosta"},
            )
        return order

    def stock(self):
        return self.ok("GET", f"{self.path}/products/{self.product['id']}")["stock"]


@pytest.fixture
def shop():
    return Shop()


@pytest.fixture
def shopper():
    return TestClient(app)


class FakeOpenAI:
    """Stands in for OpenAI's servers. The real SDK still builds and parses every request."""

    def __init__(self):
        self.requests, self.replies = [], []

    def handle(self, request: httpx2.Request) -> httpx2.Response:
        self.requests.append(request)
        reply = self.replies.pop(0)
        if isinstance(reply, tuple):
            status, body = reply
            return httpx2.Response(status, json=body)
        return httpx2.Response(200, json=reply)

    def say(self, text):
        content = [{"type": "output_text", "text": text, "annotations": []}]
        self._respond(
            {
                "id": "msg_1",
                "type": "message",
                "role": "assistant",
                "status": "completed",
                "content": content,
            }
        )

    def use_tool(self, name, arguments):
        self._respond(
            {
                "id": "fc_1",
                "type": "function_call",
                "call_id": f"call_{uuid.uuid4().hex[:8]}",
                "name": name,
                "arguments": arguments,
                "status": "completed",
            }
        )

    def _respond(self, item):
        self.replies.append(
            {
                "id": "resp_1",
                "object": "response",
                "created_at": 1,
                "model": "fake-model",
                "status": "completed",
                "output": [item],
                "parallel_tool_calls": False,
                "tool_choice": "auto",
                "tools": [],
                "usage": {
                    "input_tokens": 100,
                    "output_tokens": 50,
                    "total_tokens": 150,
                    "input_tokens_details": {"cached_tokens": 0, "cache_write_tokens": 0},
                    "output_tokens_details": {"reasoning_tokens": 0},
                },
            }
        )


@pytest.fixture
def fake_ai(monkeypatch):
    fake = FakeOpenAI()
    transport = httpx2.MockTransport(fake.handle)
    client = openai.OpenAI(
        api_key="test", max_retries=0, http_client=httpx2.Client(transport=transport)
    )
    monkeypatch.setattr(settings, "openai_api_key", "test")
    monkeypatch.setattr(ai_client, "get_client", lambda: client)
    return fake
