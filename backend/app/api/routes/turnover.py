from datetime import date
from typing import Literal, Optional

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.config import settings
from app.core.database import get_db
from app.models import User
from app.schemas.schemas import DashboardSummaryOut, TurnoverReportOut
from app.services.export_service import generate_turnover_excel, generate_turnover_pdf
from app.services.turnover_service import get_dashboard_summary, get_turnover_report

router = APIRouter(tags=["Turnover & Dashboard"])


@router.get("/turnover/dashboard", response_model=DashboardSummaryOut)
def dashboard_summary(
    ref_date: Optional[date] = Query(default=None),
    _: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return get_dashboard_summary(db, ref_date=ref_date)


@router.get("/turnover", response_model=TurnoverReportOut)
def turnover_report(
    period_type: Literal["daily", "weekly", "monthly", "custom"] = Query(default="daily"),
    target_date: Optional[date] = Query(default=None),
    start_date: Optional[date] = Query(default=None),
    end_date: Optional[date] = Query(default=None),
    _: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return get_turnover_report(
        db,
        period_type=period_type,
        target_date=target_date,
        start_date=start_date,
        end_date=end_date,
    )


@router.get("/turnover/export/excel")
def export_turnover_excel(
    period_type: Literal["daily", "weekly", "monthly", "custom"] = Query(default="daily"),
    target_date: Optional[date] = Query(default=None),
    start_date: Optional[date] = Query(default=None),
    end_date: Optional[date] = Query(default=None),
    _: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    report = get_turnover_report(
        db,
        period_type=period_type,
        target_date=target_date,
        start_date=start_date,
        end_date=end_date,
    )
    content = generate_turnover_excel(
        report,
        company_name=settings.COMPANY_NAME,
        subtitle=settings.APP_SUBTITLE,
    )
    filename = f"mana_turnover_{report.period_type}_{report.start_date.isoformat()}.xlsx"
    return Response(
        content=content,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/turnover/export/pdf")
def export_turnover_pdf(
    period_type: Literal["daily", "weekly", "monthly", "custom"] = Query(default="daily"),
    target_date: Optional[date] = Query(default=None),
    start_date: Optional[date] = Query(default=None),
    end_date: Optional[date] = Query(default=None),
    _: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    report = get_turnover_report(
        db,
        period_type=period_type,
        target_date=target_date,
        start_date=start_date,
        end_date=end_date,
    )
    content = generate_turnover_pdf(
        report,
        company_name=settings.COMPANY_NAME,
        subtitle=settings.APP_SUBTITLE,
    )
    filename = f"mana_turnover_{report.period_type}_{report.start_date.isoformat()}.pdf"
    return Response(
        content=content,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )

