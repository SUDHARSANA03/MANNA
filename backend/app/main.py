from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import func, select

from app.api.routes import auth, gold_entries, settings as settings_routes, turnover
from app.core.config import settings
from app.core.database import Base, SessionLocal, engine
from app.core.security import hash_password
from app.models import AppSetting, User


def bootstrap_initial_data() -> None:
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        user_count = db.execute(select(func.count(User.id))).scalar_one()
        if user_count == 0:
            admin = User(
                username=settings.INITIAL_ADMIN_USERNAME.strip().lower(),
                full_name=settings.INITIAL_ADMIN_NAME.strip(),
                password_hash=hash_password(settings.INITIAL_ADMIN_PASSWORD),
                role="admin",
                is_active=True,
            )
            db.add(admin)

        defaults = {
            "company_name": settings.COMPANY_NAME,
            "software_name": settings.APP_NAME,
            "subtitle": settings.APP_SUBTITLE,
        }
        for k, v in defaults.items():
            if not db.get(AppSetting, k):
                db.add(AppSetting(key=k, value=v))

        db.commit()
    finally:
        db.close()


@asynccontextmanager
async def lifespan(_: FastAPI):
    bootstrap_initial_data()
    yield


app = FastAPI(
    title=f"{settings.APP_NAME} — {settings.COMPANY_NAME}",
    description=settings.APP_SUBTITLE,
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
def health_check():
    return {"status": "ok", "app": settings.APP_NAME, "company": settings.COMPANY_NAME}


app.include_router(auth.router, prefix="/api/v1")
app.include_router(gold_entries.router, prefix="/api/v1")
app.include_router(turnover.router, prefix="/api/v1")
app.include_router(settings_routes.router, prefix="/api/v1")

FRONTEND_DIST = Path(__file__).resolve().parents[2] / "frontend" / "dist"
FRONTEND_ASSETS = FRONTEND_DIST / "assets"

if FRONTEND_DIST.exists() and (FRONTEND_DIST / "index.html").exists():
    if FRONTEND_ASSETS.exists():
        app.mount("/assets", StaticFiles(directory=str(FRONTEND_ASSETS)), name="frontend-assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    def serve_spa(full_path: str):
        if full_path.startswith("api/"):
            raise HTTPException(status_code=404, detail="API endpoint not found.")
        candidate = (FRONTEND_DIST / full_path).resolve()
        if full_path and candidate.is_file() and FRONTEND_DIST.resolve() in candidate.parents:
            return FileResponse(str(candidate))
        return FileResponse(str(FRONTEND_DIST / "index.html"))

