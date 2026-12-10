from datetime import date, datetime, time
from decimal import Decimal, InvalidOperation
from typing import Any, List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator


def _parse_decimal(value: Any, places: int, field_name: str) -> Decimal:
    if value is None or (isinstance(value, str) and value.strip() == ""):
        raise ValueError(f"{field_name} is required.")
    try:
        dec = Decimal(str(value).strip())
    except (InvalidOperation, ValueError):
        raise ValueError(f"{field_name} must be a valid decimal number.")
    if not dec.is_finite():
        raise ValueError(f"{field_name} must be a finite number.")
    if dec < 0:
        raise ValueError(f"{field_name} cannot be negative.")
    # Check scale doesn't exceed precision silently or quantize cleanly
    exponent = dec.as_tuple().exponent
    if isinstance(exponent, int) and exponent < -places:
        raise ValueError(f"{field_name} supports at most {places} decimal places.")
    return dec


def _parse_time(value: Any) -> time:
    if isinstance(value, time):
        return value.replace(microsecond=0)
    if isinstance(value, str):
        raw = value.strip()
        for fmt in ("%H:%M:%S", "%H:%M"):
            try:
                return datetime.strptime(raw, fmt).time()
            except ValueError:
                continue
    raise ValueError("entry_time must be in HH:MM or HH:MM:SS format.")


# ── Auth & Users ────────────────────────────────────────────────────────────────

class LoginRequest(BaseModel):
    username: str = Field(min_length=1, max_length=100)
    password: str = Field(min_length=1, max_length=128)


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    username: str
    full_name: str
    role: str
    is_active: bool
    created_at: datetime


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class UserCreate(BaseModel):
    username: str = Field(min_length=2, max_length=64)
    full_name: str = Field(min_length=1, max_length=120)
    password: str = Field(min_length=6, max_length=72)
    role: Literal["admin", "operator"] = "operator"

    @field_validator("username")
    @classmethod
    def normalize_username(cls, v: str) -> str:
        cleaned = v.strip().lower()
        if not cleaned or " " in cleaned:
            raise ValueError("Username cannot be empty or contain spaces.")
        return cleaned

    @field_validator("full_name")
    @classmethod
    def clean_name(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Full name is required.")
        return cleaned


class UserUpdate(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=1, max_length=120)
    role: Optional[Literal["admin", "operator"]] = None
    is_active: Optional[bool] = None
    password: Optional[str] = Field(default=None, min_length=6, max_length=72)


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(min_length=1, max_length=72)
    new_password: str = Field(min_length=6, max_length=72)


# ── Gold Entry ──────────────────────────────────────────────────────────────────

class GoldEntryBase(BaseModel):
    bill_number: str = Field(min_length=1, max_length=100)
    name: str = Field(min_length=1, max_length=200)
    entry_date: date
    entry_time: time
    gold_weight_in: Decimal
    wastage: Decimal
    gold_weight_out: Decimal
    amount: Decimal

    @field_validator("bill_number")
    @classmethod
    def clean_bill_number(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Bill number is required.")
        return cleaned

    @field_validator("name")
    @classmethod
    def clean_party_name(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Name is required.")
        return cleaned

    @field_validator("entry_time", mode="before")
    @classmethod
    def validate_entry_time(cls, v: Any) -> time:
        return _parse_time(v)

    @field_validator("gold_weight_in", mode="before")
    @classmethod
    def validate_weight_in(cls, v: Any) -> Decimal:
        return _parse_decimal(v, 3, "Gold Weight In")

    @field_validator("wastage", mode="before")
    @classmethod
    def validate_wastage(cls, v: Any) -> Decimal:
        return _parse_decimal(v, 3, "Wastage")

    @field_validator("gold_weight_out", mode="before")
    @classmethod
    def validate_weight_out(cls, v: Any) -> Decimal:
        return _parse_decimal(v, 3, "Gold Weight Out")

    @field_validator("amount", mode="before")
    @classmethod
    def validate_amount(cls, v: Any) -> Decimal:
        return _parse_decimal(v, 2, "Amount")


class GoldEntryCreate(GoldEntryBase):
    pass


class GoldEntryUpdate(BaseModel):
    bill_number: Optional[str] = Field(default=None, min_length=1, max_length=100)
    name: Optional[str] = Field(default=None, min_length=1, max_length=200)
    entry_date: Optional[date] = None
    entry_time: Optional[time] = None
    gold_weight_in: Optional[Decimal] = None
    wastage: Optional[Decimal] = None
    gold_weight_out: Optional[Decimal] = None
    amount: Optional[Decimal] = None
    expected_version: Optional[int] = None

    @field_validator("bill_number")
    @classmethod
    def clean_bill_number(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Bill number cannot be empty.")
        return cleaned

    @field_validator("name")
    @classmethod
    def clean_party_name(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Name cannot be empty.")
        return cleaned

    @field_validator("entry_time", mode="before")
    @classmethod
    def validate_entry_time(cls, v: Any) -> Optional[time]:
        if v is None:
            return None
        return _parse_time(v)

    @field_validator("gold_weight_in", mode="before")
    @classmethod
    def validate_weight_in(cls, v: Any) -> Optional[Decimal]:
        if v is None:
            return None
        return _parse_decimal(v, 3, "Gold Weight In")

    @field_validator("wastage", mode="before")
    @classmethod
    def validate_wastage(cls, v: Any) -> Optional[Decimal]:
        if v is None:
            return None
        return _parse_decimal(v, 3, "Wastage")

    @field_validator("gold_weight_out", mode="before")
    @classmethod
    def validate_weight_out(cls, v: Any) -> Optional[Decimal]:
        if v is None:
            return None
        return _parse_decimal(v, 3, "Gold Weight Out")

    @field_validator("amount", mode="before")
    @classmethod
    def validate_amount(cls, v: Any) -> Optional[Decimal]:
        if v is None:
            return None
        return _parse_decimal(v, 2, "Amount")


class DeleteRequest(BaseModel):
    reason: Optional[str] = Field(default=None, max_length=300)


class GoldEntryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    bill_number: str
    name: str
    entry_date: date
    entry_time: time
    gold_weight_in: Decimal
    wastage: Decimal
    gold_weight_out: Decimal
    amount: Decimal
    version: int
    created_by: Optional[int] = None
    updated_by: Optional[int] = None
    created_by_name: Optional[str] = None
    updated_by_name: Optional[str] = None
    created_at: datetime
    updated_at: datetime
    deleted_at: Optional[datetime] = None


class GoldEntryListResponse(BaseModel):
    items: List[GoldEntryOut]
    total: int
    page: int
    page_size: int


class AuditLogOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    gold_entry_id: Optional[int]
    bill_number: str
    action: str
    changed_by: Optional[int]
    changed_by_username: str
    changed_at: datetime
    old_values: Optional[dict[str, Any]] = None
    new_values: Optional[dict[str, Any]] = None
    reason: Optional[str] = None


class GoldEntryDetailOut(GoldEntryOut):
    audit_logs: List[AuditLogOut] = []


# ── Turnover & Dashboard ────────────────────────────────────────────────────────

class DailyTurnoverRow(BaseModel):
    entry_date: date
    bill_count: int
    total_amount: Decimal


class PeriodComparison(BaseModel):
    label: str
    current_start: date
    current_end: date
    current_amount: Decimal
    current_bills: int
    previous_label: str
    previous_start: date
    previous_end: date
    previous_amount: Decimal
    previous_bills: int
    difference: Decimal
    percentage_change: Optional[Decimal] = None


class TurnoverReportOut(BaseModel):
    period_type: Literal["daily", "weekly", "monthly", "custom"]
    start_date: date
    end_date: date
    total_turnover: Decimal
    bill_count: int
    daily_summary: List[DailyTurnoverRow]
    transactions: List[GoldEntryOut]
    weekly_comparison: PeriodComparison
    monthly_comparison: PeriodComparison


class DashboardSummaryOut(BaseModel):
    today_date: date
    today_turnover: Decimal
    today_bills: int
    week_start: date
    week_end: date
    week_turnover: Decimal
    week_bills: int
    month_start: date
    month_end: date
    month_turnover: Decimal
    month_bills: int
    total_bills: int
    total_turnover_all_time: Decimal
    recent_entries: List[GoldEntryOut]


# ── Settings & Backups ──────────────────────────────────────────────────────────

class AppSettingsOut(BaseModel):
    company_name: str
    software_name: str
    subtitle: str


class AppSettingsUpdate(BaseModel):
    company_name: str = Field(min_length=1, max_length=150)
    software_name: str = Field(min_length=1, max_length=80)
    subtitle: str = Field(min_length=1, max_length=200)


class BackupRecordOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    filename: str
    format: str
    record_count: int
    file_size_bytes: int
    created_by: Optional[int]
    created_at: datetime

