import asyncio
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.config import settings
from app.database import get_database
from app.migrations.runner import run_migrations
from app.photo_utils import cleanup_old_photos
from app.routers import admin, attendance, auth


async def _daily_photo_cleanup_loop() -> None:
    while True:
        await asyncio.sleep(60 * 60 * 24)
        db = get_database()
        cleanup_old_photos(db)


@asynccontextmanager
async def lifespan(_: FastAPI):
    db = get_database()
    run_migrations(db)
    cleanup_old_photos(db)
    cleanup_task = asyncio.create_task(_daily_photo_cleanup_loop())
    try:
        yield
    finally:
        cleanup_task.cancel()


app = FastAPI(title=settings.APP_NAME, lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.mount("/uploads", StaticFiles(directory=str(settings.UPLOAD_DIR)), name="uploads")

app.include_router(auth.router)
app.include_router(attendance.router)
app.include_router(admin.router)


@app.get("/api/health")
def health_check():
    return {"status": "ok", "app": settings.APP_NAME}
