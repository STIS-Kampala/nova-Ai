from alembic import context

import app.models  # noqa: F401  (registers the tables)
from app.config import settings
from app.db import Base, Money, UtcDateTime, make_engine


def render_item(kind, item, _autogen_context):
    """Write plain column types, so old migrations never depend on current app code."""
    if kind == "type" and isinstance(item, Money):
        return "sa.BigInteger()"
    if kind == "type" and isinstance(item, UtcDateTime):
        return "sa.DateTime(timezone=True)"
    return False


engine = make_engine(settings.database_url)
with engine.connect() as connection:
    context.configure(
        connection=connection,
        target_metadata=Base.metadata,
        render_item=render_item,
        render_as_batch=engine.dialect.name == "sqlite",
    )
    with context.begin_transaction():
        context.run_migrations()
