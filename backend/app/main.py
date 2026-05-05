import logging
import os
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.database import engine, Base, AsyncSessionLocal
from app.config import get_settings
from app.routers import auth, users, cost_centers, categories, workflows, expenses, notifications, dashboard
from app.models import cost_center_budget  # noqa: F401 — registers table for create_all

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)
settings = get_settings()


async def _seed_db() -> None:
    """Create all tables then seed the super-admin and default categories on first run."""
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    async with AsyncSessionLocal() as db:
        from sqlalchemy import select
        from app.models.user import User, UserRole
        from app.models.expense_category import ExpenseCategory
        from app.utils.auth import hash_password

        if not (await db.execute(select(User).where(User.email == settings.super_admin_email))).scalar_one_or_none():
            db.add(User(
                email=settings.super_admin_email,
                full_name=settings.super_admin_name,
                hashed_password=hash_password(settings.super_admin_password),
                role=UserRole.super_admin,
            ))
            logger.info("Created super admin: %s", settings.super_admin_email)

        default_categories = [
            ("Travel & Transport", "Flights, trains, taxis, and other transportation"),
            ("Accommodation", "Hotels, serviced apartments, and overnight stays"),
            ("Meals & Entertainment", "Business meals, client entertainment"),
            ("Office Supplies", "Stationery, printing, and office consumables"),
            ("Software & Subscriptions", "SaaS tools, licenses, and digital services"),
            ("Training & Development", "Courses, books, conferences, and certifications"),
            ("Marketing", "Advertising, events, and promotional materials"),
            ("Telecommunications", "Phone bills, internet, and communication tools"),
            ("Equipment", "Hardware, machinery, and capital equipment under policy limit"),
            ("Other", "Miscellaneous business expenses"),
        ]
        for name, desc in default_categories:
            if not (await db.execute(select(ExpenseCategory).where(ExpenseCategory.name == name))).scalar_one_or_none():
                db.add(ExpenseCategory(name=name, description=desc))

        await db.commit()


@asynccontextmanager
async def lifespan(app: FastAPI):
    await _seed_db()
    yield


app = FastAPI(
    title=settings.app_name,
    version="1.0.0",
    description=(
        "REST API for the Expense Report System. "
        "All endpoints require a Bearer JWT token except `/auth/login`."
    ),
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.get_cors_origins(),
    allow_methods=["*"],
    allow_headers=["*"],
)

os.makedirs(settings.upload_dir, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=settings.upload_dir), name="uploads")

app.include_router(auth.router, prefix="/api/v1")
app.include_router(users.router, prefix="/api/v1")
app.include_router(cost_centers.router, prefix="/api/v1")
app.include_router(categories.router, prefix="/api/v1")
app.include_router(workflows.router, prefix="/api/v1")
app.include_router(expenses.router, prefix="/api/v1")
app.include_router(notifications.router, prefix="/api/v1")
app.include_router(dashboard.router, prefix="/api/v1")


@app.get("/api/v1/health", tags=["health"], summary="Health check")
async def health():
    return {"status": "ok", "app": settings.app_name}
