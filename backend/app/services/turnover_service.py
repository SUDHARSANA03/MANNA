import calendar
from datetime import date, timedelta
from decimal import Decimal, ROUND_HALF_UP
from typing import Literal, Optional, Tuple

from fastapi import HTTPException, status
from sqlalchemy import asc, func, select
from sqlalchemy.orm import Session

from app.models import GoldEntry
from app.schemas.schemas import (
    DailyTurnoverRow,
    DashboardSummaryOut,
    PeriodComparison,
    TurnoverReportOut,
)
from app.services.gold_service import serialize_entry

ZERO_MONEY = Decimal("0.00")


def _month_bounds(ref: date) -> Tuple[date, date]:
    last_day = calendar.monthrange(ref.year, ref.month)[1]
    return date(ref.year, ref.month, 1), date(ref.year, ref.month, last_day)


def _prev_month_bounds(ref: date) -> Tuple[date, date]:
    first_of_this_month = date(ref.year, ref.month, 1)
    last_of_prev = first_of_this_month - timedelta(days=1)
    return _month_bounds(last_of_prev)


def _week_bounds(ref: date) -> Tuple[date, date]:
    # Monday = 0 .. Sunday = 6
    start = ref - timedelta(days=ref.weekday())
    end = start + timedelta(days=6)
    return start, end


def resolve_period_range(
    period_type: Literal["daily", "weekly", "monthly", "custom"],
    target_date: Optional[date] = None,
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
) -> Tuple[date, date]:
    ref = target_date or date.today()
    if period_type == "daily":
        return ref, ref
    if period_type == "weekly":
        return _week_bounds(ref)
    if period_type == "monthly":
        return _month_bounds(ref)
    if period_type == "custom":
        if not start_date or not end_date:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="start_date and end_date are required for custom date range.",
            )
        if start_date > end_date:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="start_date cannot be after end_date.",
            )
        return start_date, end_date
    raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Unsupported period_type.")


def _sum_range(db: Session, start_date: date, end_date: date) -> Tuple[Decimal, int]:
    stmt = select(
        func.coalesce(func.sum(GoldEntry.amount), 0),
        func.count(GoldEntry.id),
    ).where(
        GoldEntry.deleted_at.is_(None),
        GoldEntry.entry_date >= start_date,
        GoldEntry.entry_date <= end_date,
    )
    total_raw, count_raw = db.execute(stmt).one()
    total = Decimal(str(total_raw or 0)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    return total, int(count_raw or 0)


def _build_comparison(
    db: Session,
    label: str,
    cur_start: date,
    cur_end: date,
    prev_label: str,
    prev_start: date,
    prev_end: date,
) -> PeriodComparison:
    cur_amt, cur_cnt = _sum_range(db, cur_start, cur_end)
    prev_amt, prev_cnt = _sum_range(db, prev_start, prev_end)
    diff = (cur_amt - prev_amt).quantize(Decimal("0.01"))
    pct: Optional[Decimal] = None
    if prev_amt > ZERO_MONEY:
        pct = ((diff / prev_amt) * Decimal("100")).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    return PeriodComparison(
        label=label,
        current_start=cur_start,
        current_end=cur_end,
        current_amount=cur_amt,
        current_bills=cur_cnt,
        previous_label=prev_label,
        previous_start=prev_start,
        previous_end=prev_end,
        previous_amount=prev_amt,
        previous_bills=prev_cnt,
        difference=diff,
        percentage_change=pct,
    )


def get_turnover_report(
    db: Session,
    period_type: Literal["daily", "weekly", "monthly", "custom"],
    target_date: Optional[date] = None,
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
) -> TurnoverReportOut:
    range_start, range_end = resolve_period_range(period_type, target_date, start_date, end_date)
    ref_date = target_date or range_end

    total_turnover, bill_count = _sum_range(db, range_start, range_end)

    daily_rows_raw = db.execute(
        select(
            GoldEntry.entry_date,
            func.count(GoldEntry.id).label("bill_count"),
            func.coalesce(func.sum(GoldEntry.amount), 0).label("total_amount"),
        )
        .where(
            GoldEntry.deleted_at.is_(None),
            GoldEntry.entry_date >= range_start,
            GoldEntry.entry_date <= range_end,
        )
        .group_by(GoldEntry.entry_date)
        .order_by(asc(GoldEntry.entry_date))
    ).all()

    daily_summary = [
        DailyTurnoverRow(
            entry_date=row.entry_date,
            bill_count=int(row.bill_count),
            total_amount=Decimal(str(row.total_amount)).quantize(Decimal("0.01")),
        )
        for row in daily_rows_raw
    ]

    tx_rows = db.execute(
        select(GoldEntry)
        .where(
            GoldEntry.deleted_at.is_(None),
            GoldEntry.entry_date >= range_start,
            GoldEntry.entry_date <= range_end,
        )
        .order_by(asc(GoldEntry.entry_date), asc(GoldEntry.entry_time), asc(GoldEntry.id))
    ).scalars().all()

    cur_week_start, cur_week_end = _week_bounds(ref_date)
    prev_week_start = cur_week_start - timedelta(days=7)
    prev_week_end = cur_week_end - timedelta(days=7)
    weekly_comparison = _build_comparison(
        db,
        "Selected Week",
        cur_week_start,
        cur_week_end,
        "Previous Week",
        prev_week_start,
        prev_week_end,
    )

    cur_month_start, cur_month_end = _month_bounds(ref_date)
    prev_month_start, prev_month_end = _prev_month_bounds(ref_date)
    monthly_comparison = _build_comparison(
        db,
        cur_month_start.strftime("%B %Y"),
        cur_month_start,
        cur_month_end,
        prev_month_start.strftime("%B %Y"),
        prev_month_start,
        prev_month_end,
    )

    return TurnoverReportOut(
        period_type=period_type,
        start_date=range_start,
        end_date=range_end,
        total_turnover=total_turnover,
        bill_count=bill_count,
        daily_summary=daily_summary,
        transactions=[serialize_entry(item) for item in tx_rows],
        weekly_comparison=weekly_comparison,
        monthly_comparison=monthly_comparison,
    )


def get_dashboard_summary(db: Session, ref_date: Optional[date] = None) -> DashboardSummaryOut:
    today = ref_date or date.today()
    today_turnover, today_bills = _sum_range(db, today, today)

    week_start, week_end = _week_bounds(today)
    week_turnover, week_bills = _sum_range(db, week_start, week_end)

    month_start, month_end = _month_bounds(today)
    month_turnover, month_bills = _sum_range(db, month_start, month_end)

    all_time_raw, total_bills_raw = db.execute(
        select(
            func.coalesce(func.sum(GoldEntry.amount), 0),
            func.count(GoldEntry.id),
        ).where(GoldEntry.deleted_at.is_(None))
    ).one()

    recent_entries = db.execute(
        select(GoldEntry)
        .where(GoldEntry.deleted_at.is_(None))
        .order_by(
            GoldEntry.updated_at.desc(),
            GoldEntry.id.desc(),
        )
        .limit(10)
    ).scalars().all()

    return DashboardSummaryOut(
        today_date=today,
        today_turnover=today_turnover,
        today_bills=today_bills,
        week_start=week_start,
        week_end=week_end,
        week_turnover=week_turnover,
        week_bills=week_bills,
        month_start=month_start,
        month_end=month_end,
        month_turnover=month_turnover,
        month_bills=month_bills,
        total_bills=int(total_bills_raw or 0),
        total_turnover_all_time=Decimal(str(all_time_raw or 0)).quantize(Decimal("0.01")),
        recent_entries=[serialize_entry(item) for item in recent_entries],
    )

