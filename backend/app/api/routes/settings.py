from typing import List, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import FileResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require_admin
from app.core.config import settings
from app.core.database import get_db
from app.models import AppSetting, BackupRecord, User
from app.schemas.schemas import AppSettingsOut, AppSettingsUpdate, BackupRecordOut
from app.services.backup_service import create_backup, resolve_backup_file

router = APIRouter(tags=["Settings & Backups"])

DEFAULT_SETTINGS = {
    "company_name": settings.COMPANY_NAME,
    "software_name": settings.APP_NAME,
    "subtitle": settings.APP_SUBTITLE,
}


def _read_settings(db: Session) -> AppSettingsOut:
    rows = db.execute(select(AppSetting)).scalars().all()
    mapping = {r.key: r.value for r in rows}
    return AppSettingsOut(
        company_name=mapping.get("company_name", DEFAULT_SETTINGS["company_name"]),
        software_name=mapping.get("software_name", DEFAULT_SETTINGS["software_name"]),
        subtitle=mapping.get("subtitle", DEFAULT_SETTINGS["subtitle"]),
    )


@router.get("/settings", response_model=AppSettingsOut)
def get_settings(
    _: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return _read_settings(db)


@router.put("/settings", response_model=AppSettingsOut)
def update_settings(
    payload: AppSettingsUpdate,
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    updates = {
        "company_name": payload.company_name.strip(),
        "software_name": payload.software_name.strip(),
        "subtitle": payload.subtitle.strip(),
    }
    for key, val in updates.items():
        row = db.get(AppSetting, key)
        if row:
            row.value = val
        else:
            db.add(AppSetting(key=key, value=val))
    db.commit()
    return _read_settings(db)


@router.get("/backups", response_model=List[BackupRecordOut])
def list_backups(
    _: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = db.execute(select(BackupRecord).order_by(BackupRecord.created_at.desc(), BackupRecord.id.desc())).scalars().all()
    return [BackupRecordOut.model_validate(r) for r in rows]


@router.post("/backups", response_model=BackupRecordOut, status_code=status.HTTP_201_CREATED)
def trigger_backup(
    fmt: Literal["json", "xlsx"] = Query(default="json"),
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    rec = create_backup(db, current_user, fmt=fmt)
    return BackupRecordOut.model_validate(rec)


@router.get("/backups/{backup_id}/download")
def download_backup(
    backup_id: int,
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    rec = db.get(BackupRecord, backup_id)
    if not rec:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Backup record not found.")
    try:
        path = resolve_backup_file(rec.filename)
    except FileNotFoundError:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Backup file is missing on disk.")

    media_type = (
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        if rec.format == "xlsx"
        else "application/json"
    )
    return FileResponse(path=str(path), filename=rec.filename, media_type=media_type)

