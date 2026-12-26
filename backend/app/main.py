from fastapi import APIRouter, FastAPI
from sqlalchemy import text

from app.ai.client import is_configured
from app.deps import Db
from app.errors import install_error_handlers
from app.routers import assistant, auth, growth, orders, products, shop, stores, suppliers

app = FastAPI(title="Nova AI", docs_url="/api/docs", openapi_url="/api/openapi.json")
install_error_handlers(app)

api = APIRouter(prefix="/api")
for module in (auth, stores, products, orders, growth, assistant, suppliers, shop):
    api.include_router(module.router)


@api.get("/health")
def health(db: Db):
    db.execute(text("SELECT 1"))
    return {"ok": True, "ai_ready": is_configured()}


app.include_router(api)
