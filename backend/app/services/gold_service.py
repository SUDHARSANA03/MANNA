from datetime import datetime, timezone
from decimal import Decimal
from typing import Any, Optional, Tuple

from fastapi import HTTPException, status
from sqlalchemy import asc, desc, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models import AuditLog, GoldEntry, User
from app.schemas.schemas import GoldEntryCreate, GoldEntryOut, GoldEntryUpdate


def entry_to_snapshot(entry: GoldEntry) -> dict[str, Any]:
    return {
        "bill_number": entry.bill_number,
        "name": entry.name,
        "entry_date": entry.entry_date.isoformat(),
        "entry_time": entry.entry_time.strftime("%H:%M"),
        "gold_weight_in": f"{Decimal(entry.gold_weight_in):.3f}",
        "wastage": f"{Decimal(entry.wastage):.3f}",
        "gold_weight_out": f"{Decimal(entry.gold_weight_out):.3f}",
        "amount": f"{Decimal(entry.amount):.2f}",
        "version": entry.version,
    }


def serialize_entry(entry: GoldEntry) -> GoldEntryOut:
    return GoldEntryOut(
        id=entry.id,
        bill_number=entry.bill_number,
        name=entry.name,
        entry_date=entry.entry_date,
        entry_time=entry.entry_time,
        gold_weight_in=entry.gold_weight_in,
        wastage=entry.wastage,
        gold_weight_out=entry.gold_weight_out,
        amount=entry.amount,
        version=entry.version,
        created_by=entry.created_by,
        updated_by=entry.updated_by,
        created_by_name=entry.creator.full_name if entry.creator else None,
        updated_by_name=entry.updater.full_name if entry.updater else None,
        created_at=entry.created_at,
        updated_at=entry.updated_at,
        deleted_at=entry.deleted_at,
    )


def _ensure_unique_bill_number(db: Session, bill_number: str, exclude_id: Optional[int] = None) -> None:
    normalized = bill_number.strip().lower()
    stmt = select(GoldEntry.id).where(
        GoldEntry.deleted_at.is_(None),
        func.lower(func.trim(GoldEntry.bill_number)) == normalized,
    )
    if exclude_id is not None:
        stmt = stmt.where(GoldEntry.id != exclude_id)
    existing_id = db.execute(stmt).scalar_one_or_none()
    if existing_id is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Bill number '{bill_number.strip()}' already exists.",
        )


def create_gold_entry(db: Session, payload: GoldEntryCreate, user: User) -> GoldEntry:
    _ensure_unique_bill_number(db, payload.bill_number)

    entry = GoldEntry(
        bill_number=payload.bill_number.strip(),
        name=payload.name.strip(),
        entry_date=payload.entry_date,
        entry_time=payload.entry_time,
        gold_weight_in=payload.gold_weight_in,
        wastage=payload.wastage,
        gold_weight_out=payload.gold_weight_out,
        amount=payload.amount,
        version=1,
        created_by=user.id,
        updated_by=user.id,
    )
    try:
        db.add(entry)
        db.flush()
        audit = AuditLog(
            gold_entry_id=entry.id,
            bill_number=entry.bill_number,
            action="CREATE",
            changed_by=user.id,
            changed_by_username=user.username,
            old_values=None,
            new_values=entry_to_snapshot(entry),
        )
        db.add(audit)
        db.commit()
        db.refresh(entry)
        return entry
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Bill number '{payload.bill_number.strip()}' already exists.",
        )
    except Exception:
        db.rollback()
        raise


def update_gold_entry(db: Session, entry_id: int, payload: GoldEntryUpdate, user: User) -> GoldEntry:
    entry = db.execute(
        select(GoldEntry).where(GoldEntry.id == entry_id, GoldEntry.deleted_at.is_(None))
    ).scalar_one_or_none()
    if not entry:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Gold entry record not found.")

    if payload.expected_version is not None and entry.version != payload.expected_version:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Record was modified by another employee. Refresh and try again.",
        )

    old_snapshot = entry_to_snapshot(entry)
    update_data = payload.model_dump(exclude_unset=True, exclude={"expected_version"})

    if "bill_number" in update_data and update_data["bill_number"] is not None:
        _ensure_unique_bill_number(db, update_data["bill_number"], exclude_id=entry.id)

    for field, value in update_data.items():
        if value is not None:
            setattr(entry, field, value)

    entry.version += 1
    entry.updated_by = user.id
    entry.updated_at = datetime.now(timezone.utc)

    new_snapshot = entry_to_snapshot(entry)

    try:
        audit = AuditLog(
            gold_entry_id=entry.id,
            bill_number=entry.bill_number,
            action="UPDATE",
            changed_by=user.id,
            changed_by_username=user.username,
            old_values=old_snapshot,
            new_values=new_snapshot,
        )
        db.add(audit)
        db.commit()
        db.refresh(entry)
        return entry
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Duplicate bill number conflict.",
        )
    except Exception:
        db.rollback()
        raise


def delete_gold_entry(db: Session, entry_id: int, user: User, reason: Optional[str] = None) -> None:
    entry = db.execute(
        select(GoldEntry).where(GoldEntry.id == entry_id, GoldEntry.deleted_at.is_(None))
    ).scalar_one_or_none()
    if not entry:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Gold entry record not found.")

    old_snapshot = entry_to_snapshot(entry)
    now_utc = datetime.now(timezone.utc)
    entry.deleted_at = now_utc
    entry.deleted_by = user.id
    entry.updated_by = user.id
    entry.updated_at = now_utc
    entry.version += 1

    try:
        audit = AuditLog(
            gold_entry_id=entry.id,
            bill_number=entry.bill_number,
            action="DELETE",
            changed_by=user.id,
            changed_by_username=user.username,
            old_values=old_snapshot,
            new_values=None,
            reason=reason.strip() if reason else None,
        )
        db.add(audit)
        db.commit()
    except Exception:
        db.rollback()
        raise


def query_gold_entries(
    db: Session,
    *,
    bill_number: Optional[str] = None,
    name: Optional[str] = None,
    q: Optional[str] = None,
    entry_date: Optional[Any] = None,
    start_date: Optional[Any] = None,
    end_date: Optional[Any] = None,
    sort_by: str = "entry_date",
    sort_dir: str = "desc",
    page: int = 1,
    page_size: int = 50,
    include_deleted: bool = False,
) -> Tuple[list[GoldEntry], int]:
    stmt = select(GoldEntry)
    count_stmt = select(func.count(GoldEntry.id))

    filters = []
    if not include_deleted:
        filters.append(GoldEntry.deleted_at.is_(None))

    if bill_number and bill_number.strip():
        pattern = f"%{bill_number.strip()}%"
        filters.append(GoldEntry.bill_number.ilike(pattern))

    if name and name.strip():
        pattern = f"%{name.strip()}%"
        filters.append(GoldEntry.name.ilike(pattern))

    if q and q.strip():
        pattern = f"%{q.strip()}%"
        filters.append(GoldEntry.bill_number.ilike(pattern) | GoldEntry.name.ilike(pattern))

    if entry_date is not None:
        filters.append(GoldEntry.entry_date == entry_date)
    if start_date is not None:
        filters.append(GoldEntry.entry_date >= start_date)
    if end_date is not None:
        filters.append(GoldEntry.entry_date <= end_date)

    if filters:
        stmt = stmt.where(*filters)
        count_stmt = count_stmt.where(*filters)

    total = int(db.execute(count_stmt).scalar_one() or 0)

    order_fn = asc if sort_dir.lower() == "asc" else desc
    if sort_by == "bill_number":
        order_clauses = [order_fn(GoldEntry.bill_number), order_fn(GoldEntry.id)]
    elif sort_by == "amount":
        order_clauses = [order_fn(GoldEntry.amount), order_fn(GoldEntry.id)]
    elif sort_by == "created_at":
        order_clauses = [order_fn(GoldEntry.created_at), order_fn(GoldEntry.id)]
    else:
        order_clauses = [order_fn(GoldEntry.entry_date), order_fn(GoldEntry.entry_time), order_fn(GoldEntry.id)]

    stmt = stmt.order_by(*order_clauses)
    if page_size > 0:
        offset = max(page - 1, 0) * page_size
        stmt = stmt.offset(offset).limit(page_size)

    rows = list(db.execute(stmt).scalars().all())
    return rows, total

