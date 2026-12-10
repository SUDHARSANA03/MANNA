import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Literal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models import AuditLog, BackupRecord, GoldEntry, User
from app.services.export_service import generate_history_excel
from app.services.gold_service import entry_to_snapshot


def create_backup(db: Session, user: User, fmt: Literal["json", "xlsx"] = "json") -> BackupRecord:
    entries = list(db.execute(select(GoldEntry).order_by(GoldEntry.id.asc())).scalars().all())
    audits = list(db.execute(select(AuditLog).order_by(AuditLog.id.asc())).scalars().all())

    ts = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
    backup_dir = settings.backup_path

    if fmt == "xlsx":
        active_entries = [e for e in entries if e.deleted_at is None]
        data_bytes = generate_history_excel(
            active_entries,
            company_name=settings.COMPANY_NAME,
            subtitle="Full Database Backup",
        )
        filename = f"mana_backup_{ts}.xlsx"
        target_path = backup_dir / filename
        target_path.write_bytes(data_bytes)
        record_count = len(active_entries)
    else:
        payload = {
            "generated_at": datetime.now(timezone.utc).isoformat(),
            "company": settings.COMPANY_NAME,
            "software": settings.APP_NAME,
            "gold_entries": [
                {
                    **entry_to_snapshot(e),
                    "id": e.id,
                    "created_by": e.created_by,
                    "updated_by": e.updated_by,
                    "created_at": e.created_at.isoformat() if e.created_at else None,
                    "updated_at": e.updated_at.isoformat() if e.updated_at else None,
                    "deleted_at": e.deleted_at.isoformat() if e.deleted_at else None,
                    "deleted_by": e.deleted_by,
                }
                for e in entries
            ],
            "audit_logs": [
                {
                    "id": a.id,
                    "gold_entry_id": a.gold_entry_id,
                    "bill_number": a.bill_number,
                    "action": a.action,
                    "changed_by_username": a.changed_by_username,
                    "changed_at": a.changed_at.isoformat() if a.changed_at else None,
                    "old_values": a.old_values,
                    "new_values": a.new_values,
                    "reason": a.reason,
                }
                for a in audits
            ],
        }
        filename = f"mana_backup_{ts}.json"
        target_path = backup_dir / filename
        target_path.write_text(json.dumps(payload, indent=2), encoding="utf-8")
        record_count = len(entries)

    size_bytes = target_path.stat().st_size
    rec = BackupRecord(
        filename=filename,
        format=fmt,
        record_count=record_count,
        file_size_bytes=size_bytes,
        created_by=user.id,
    )
    db.add(rec)
    db.commit()
    db.refresh(rec)
    return rec


def resolve_backup_file(filename: str) -> Path:
    backup_dir = settings.backup_path.resolve()
    candidate = (backup_dir / Path(filename).name).resolve()
    if candidate.parent != backup_dir or not candidate.exists():
        raise FileNotFoundError("Backup file not found.")
    return candidate

