from datetime import date
from typing import List, Literal, Optional

from fastapi import APIRouter, Body, Depends, HTTPException, Query, Response, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.config import settings
from app.core.database import get_db
from app.models import AuditLog, GoldEntry, User
from app.schemas.schemas import (
    AuditLogOut,
    DeleteRequest,
    GoldEntryCreate,
    GoldEntryDetailOut,
    GoldEntryListResponse,
    GoldEntryOut,
    GoldEntryUpdate,
)
from app.services.export_service import generate_history_excel, generate_history_pdf
from app.services.gold_service import (
    create_gold_entry,
    delete_gold_entry,
    query_gold_entries,
    serialize_entry,
    update_gold_entry,
)

router = APIRouter(tags=["Gold Entries & History"])


@router.get("/gold-entries", response_model=GoldEntryListResponse)
def list_gold_entries(
    bill_number: Optional[str] = Query(default=None),
    name: Optional[str] = Query(default=None),
    q: Optional[str] = Query(default=None),
    entry_date: Optional[date] = Query(default=None),
    start_date: Optional[date] = Query(default=None),
    end_date: Optional[date] = Query(default=None),
    sort_by: Literal["entry_date", "bill_number", "amount", "created_at"] = Query(default="entry_date"),
    sort_dir: Literal["asc", "desc"] = Query(default="desc"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=50, ge=1, le=500),
    _: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows, total = query_gold_entries(
        db,
        bill_number=bill_number,
        name=name,
        q=q,
        entry_date=entry_date,
        start_date=start_date,
        end_date=end_date,
        sort_by=sort_by,
        sort_dir=sort_dir,
        page=page,
        page_size=page_size,
    )
    return GoldEntryListResponse(
        items=[serialize_entry(r) for r in rows],
        total=total,
        page=page,
        page_size=page_size,
    )


@router.get("/gold-entries/check-bill")
def check_bill_number(
    bill_number: str = Query(..., min_length=1),
    exclude_id: Optional[int] = Query(default=None),
    _: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    normalized = bill_number.strip().lower()
    stmt = select(GoldEntry.id).where(
        GoldEntry.deleted_at.is_(None),
        func.lower(func.trim(GoldEntry.bill_number)) == normalized,
    )
    if exclude_id is not None:
        stmt = stmt.where(GoldEntry.id != exclude_id)
    existing_id = db.execute(stmt).scalar_one_or_none()
    return {"available": existing_id is None, "existing_id": existing_id}


@router.post("/gold-entries", response_model=GoldEntryOut, status_code=status.HTTP_201_CREATED)
def create_entry(
    payload: GoldEntryCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    entry = create_gold_entry(db, payload, current_user)
    return serialize_entry(entry)


@router.get("/gold-entries/export/excel")
def export_history_excel(
    bill_number: Optional[str] = Query(default=None),
    name: Optional[str] = Query(default=None),
    q: Optional[str] = Query(default=None),
    entry_date: Optional[date] = Query(default=None),
    start_date: Optional[date] = Query(default=None),
    end_date: Optional[date] = Query(default=None),
    sort_by: Literal["entry_date", "bill_number", "amount", "created_at"] = Query(default="entry_date"),
    sort_dir: Literal["asc", "desc"] = Query(default="desc"),
    _: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows, _ = query_gold_entries(
        db,
        bill_number=bill_number,
        name=name,
        q=q,
        entry_date=entry_date,
        start_date=start_date,
        end_date=end_date,
        sort_by=sort_by,
        sort_dir=sort_dir,
        page=1,
        page_size=0,
    )
    parts = []
    if bill_number:
        parts.append(f"Bill={bill_number}")
    if name:
        parts.append(f"Name={name}")
    if entry_date:
        parts.append(f"Date={entry_date.isoformat()}")
    if start_date or end_date:
        parts.append(f"Range={start_date or '...'} to {end_date or '...'}")

    content = generate_history_excel(
        rows,
        company_name=settings.COMPANY_NAME,
        subtitle=settings.APP_SUBTITLE,
        filter_summary=", ".join(parts) if parts else None,
    )
    filename = f"mana_history_{date.today().isoformat()}.xlsx"
    return Response(
        content=content,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/gold-entries/export/pdf")
def export_history_pdf(
    bill_number: Optional[str] = Query(default=None),
    name: Optional[str] = Query(default=None),
    q: Optional[str] = Query(default=None),
    entry_date: Optional[date] = Query(default=None),
    start_date: Optional[date] = Query(default=None),
    end_date: Optional[date] = Query(default=None),
    sort_by: Literal["entry_date", "bill_number", "amount", "created_at"] = Query(default="entry_date"),
    sort_dir: Literal["asc", "desc"] = Query(default="desc"),
    _: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows, _ = query_gold_entries(
        db,
        bill_number=bill_number,
        name=name,
        q=q,
        entry_date=entry_date,
        start_date=start_date,
        end_date=end_date,
        sort_by=sort_by,
        sort_dir=sort_dir,
        page=1,
        page_size=0,
    )
    parts = []
    if bill_number:
        parts.append(f"Bill={bill_number}")
    if name:
        parts.append(f"Name={name}")
    if entry_date:
        parts.append(f"Date={entry_date.isoformat()}")
    if start_date or end_date:
        parts.append(f"Range={start_date or '...'} to {end_date or '...'}")

    content = generate_history_pdf(
        rows,
        company_name=settings.COMPANY_NAME,
        subtitle=settings.APP_SUBTITLE,
        filter_summary=", ".join(parts) if parts else None,
    )
    filename = f"mana_history_{date.today().isoformat()}.pdf"
    return Response(
        content=content,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/gold-entries/{entry_id}", response_model=GoldEntryDetailOut)
def get_entry_detail(
    entry_id: int,
    _: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    entry = db.execute(
        select(GoldEntry).where(GoldEntry.id == entry_id, GoldEntry.deleted_at.is_(None))
    ).scalar_one_or_none()
    if not entry:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Gold entry record not found.")

    logs = db.execute(
        select(AuditLog)
        .where(AuditLog.gold_entry_id == entry.id)
        .order_by(AuditLog.changed_at.desc(), AuditLog.id.desc())
    ).scalars().all()

    base = serialize_entry(entry)
    return GoldEntryDetailOut(
        **base.model_dump(),
        audit_logs=[AuditLogOut.model_validate(l) for l in logs],
    )


@router.put("/gold-entries/{entry_id}", response_model=GoldEntryOut)
def update_entry(
    entry_id: int,
    payload: GoldEntryUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    entry = update_gold_entry(db, entry_id, payload, current_user)
    return serialize_entry(entry)


@router.delete("/gold-entries/{entry_id}", status_code=status.HTTP_200_OK)
def remove_entry(
    entry_id: int,
    payload: Optional[DeleteRequest] = Body(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    delete_gold_entry(db, entry_id, current_user, reason=payload.reason if payload else None)
    return {"message": "Gold entry deleted.", "id": entry_id}


@router.get("/audit-logs", response_model=List[AuditLogOut])
def list_audit_logs(
    bill_number: Optional[str] = Query(default=None),
    limit: int = Query(default=100, ge=1, le=500),
    _: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    stmt = select(AuditLog)
    if bill_number and bill_number.strip():
        stmt = stmt.where(AuditLog.bill_number.ilike(f"%{bill_number.strip()}%"))
    stmt = stmt.order_by(AuditLog.changed_at.desc(), AuditLog.id.desc()).limit(limit)
    logs = db.execute(stmt).scalars().all()
    return [AuditLogOut.model_validate(l) for l in logs]

