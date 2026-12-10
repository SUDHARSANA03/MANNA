import asyncio
import os
from datetime import date
from decimal import Decimal
from pathlib import Path

import httpx
import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

# Configure isolated test database before importing app modules
TEST_DB_PATH = Path(__file__).resolve().parent / "test_mana.db"
os.environ["DATABASE_URL"] = f"sqlite:///{TEST_DB_PATH}"
os.environ["SECRET_KEY"] = "test-secret-key-for-mana-unit-tests-123456"
os.environ["BACKUP_DIR"] = str(Path(__file__).resolve().parent / "test_backups")

from app.core.database import Base, get_db  # noqa: E402
from app.core.security import hash_password  # noqa: E402
from app.main import app  # noqa: E402
from app.models import User  # noqa: E402

engine = create_engine(
    f"sqlite:///{TEST_DB_PATH}",
    connect_args={"check_same_thread": False},
)
TestingSessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)


def override_get_db():
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()


app.dependency_overrides[get_db] = override_get_db


class ASGIClient:
    """Synchronous test client compatible with httpx 0.28+ and Starlette 0.35."""

    def request(self, method: str, url: str, **kwargs) -> httpx.Response:
        async def _send():
            transport = httpx.ASGITransport(app=app)
            async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as ac:
                return await ac.request(method, url, **kwargs)

        return asyncio.run(_send())

    def get(self, url: str, **kwargs) -> httpx.Response:
        return self.request("GET", url, **kwargs)

    def post(self, url: str, **kwargs) -> httpx.Response:
        return self.request("POST", url, **kwargs)

    def put(self, url: str, **kwargs) -> httpx.Response:
        return self.request("PUT", url, **kwargs)


@pytest.fixture(autouse=True)
def reset_database():
    if TEST_DB_PATH.exists():
        TEST_DB_PATH.unlink()
    Base.metadata.create_all(bind=engine)
    db = TestingSessionLocal()
    try:
        admin = User(
            username="admin",
            full_name="Manna Admin",
            password_hash=hash_password("Manna@2026"),
            role="admin",
            is_active=True,
        )
        operator = User(
            username="operator1",
            full_name="Operator One",
            password_hash=hash_password("Oper@2026"),
            role="operator",
            is_active=True,
        )
        db.add_all([admin, operator])
        db.commit()
    finally:
        db.close()

    yield
    engine.dispose()
    if TEST_DB_PATH.exists():
        TEST_DB_PATH.unlink()


@pytest.fixture()
def client():
    return ASGIClient()


def _auth_header(client: ASGIClient, username: str, password: str) -> dict[str, str]:
    res = client.post("/api/v1/auth/login", json={"username": username, "password": password})
    assert res.status_code == 200
    token = res.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_auth_and_permissions(client: ASGIClient):
    # Unauthenticated access blocked
    assert client.get("/api/v1/gold-entries").status_code == 401

    # Wrong password blocked
    assert client.post("/api/v1/auth/login", json={"username": "admin", "password": "wrong"}).status_code == 401

    # Operator cannot create users
    op_headers = _auth_header(client, "operator1", "Oper@2026")
    res = client.post(
        "/api/v1/users",
        headers=op_headers,
        json={"username": "newop", "full_name": "New Op", "password": "Password1", "role": "operator"},
    )
    assert res.status_code == 403

    # Admin can create users
    admin_headers = _auth_header(client, "admin", "Manna@2026")
    res = client.post(
        "/api/v1/users",
        headers=admin_headers,
        json={"username": "newop", "full_name": "New Op", "password": "Password1", "role": "operator"},
    )
    assert res.status_code == 201


def test_manual_gold_entry_no_autocalc_and_duplicate_bill_check(client: ASGIClient):
    headers = _auth_header(client, "operator1", "Oper@2026")

    # Deliberately enter non-derived manual numbers to ensure zero automatic math
    payload = {
        "bill_number": "MDW-101",
        "name": "Sri Lakshmi Jewellers",
        "entry_date": "2026-12-10",
        "entry_time": "10:15",
        "gold_weight_in": "25.450",
        "wastage": "1.250",
        "gold_weight_out": "22.900",
        "amount": "4580.75",
    }
    res = client.post("/api/v1/gold-entries", headers=headers, json=payload)
    assert res.status_code == 201
    created = res.json()
    assert created["bill_number"] == "MDW-101"
    assert Decimal(created["gold_weight_in"]) == Decimal("25.450")
    assert Decimal(created["wastage"]) == Decimal("1.250")
    assert Decimal(created["gold_weight_out"]) == Decimal("22.900")
    assert Decimal(created["amount"]) == Decimal("4580.75")
    assert created["version"] == 1

    # Duplicate bill number (case-insensitive + spaces) must be rejected with 409
    dup = {**payload, "bill_number": " mdw-101 "}
    res_dup = client.post("/api/v1/gold-entries", headers=headers, json=dup)
    assert res_dup.status_code == 409


def test_optimistic_locking_audit_and_turnover_recalculation(client: ASGIClient):
    headers = _auth_header(client, "admin", "Manna@2026")
    today_str = date.today().isoformat()

    e1 = client.post(
        "/api/v1/gold-entries",
        headers=headers,
        json={
            "bill_number": "B-001",
            "name": "Alpha Gold",
            "entry_date": today_str,
            "entry_time": "09:30",
            "gold_weight_in": "10.000",
            "wastage": "0.100",
            "gold_weight_out": "9.900",
            "amount": "1200.50",
        },
    ).json()

    e2 = client.post(
        "/api/v1/gold-entries",
        headers=headers,
        json={
            "bill_number": "B-002",
            "name": "Beta Dye",
            "entry_date": today_str,
            "entry_time": "11:00",
            "gold_weight_in": "5.500",
            "wastage": "0.050",
            "gold_weight_out": "5.450",
            "amount": "800.25",
        },
    ).json()

    # Turnover should sum e1 + e2 = 2000.75
    t1 = client.get(f"/api/v1/turnover?period_type=daily&target_date={today_str}", headers=headers).json()
    assert Decimal(t1["total_turnover"]) == Decimal("2000.75")
    assert t1["bill_count"] == 2

    # Update e1 amount to 1500.00
    upd = client.put(
        f"/api/v1/gold-entries/{e1['id']}",
        headers=headers,
        json={"amount": "1500.00", "expected_version": 1},
    )
    assert upd.status_code == 200
    assert upd.json()["version"] == 2

    # Stale expected_version=1 must fail with 409
    stale = client.put(
        f"/api/v1/gold-entries/{e1['id']}",
        headers=headers,
        json={"amount": "9999.00", "expected_version": 1},
    )
    assert stale.status_code == 409

    # Turnover updates automatically: 1500.00 + 800.25 = 2300.25
    t2 = client.get(f"/api/v1/turnover?period_type=daily&target_date={today_str}", headers=headers).json()
    assert Decimal(t2["total_turnover"]) == Decimal("2300.25")

    # Delete e2 and confirm turnover updates to 1500.00 and audit log recorded DELETE
    del_res = client.request(
        "DELETE",
        f"/api/v1/gold-entries/{e2['id']}",
        headers=headers,
        json={"reason": "Duplicate manual sheet"},
    )
    assert del_res.status_code == 200

    t3 = client.get(f"/api/v1/turnover?period_type=daily&target_date={today_str}", headers=headers).json()
    assert Decimal(t3["total_turnover"]) == Decimal("1500.00")
    assert t3["bill_count"] == 1

    # Audit logs check
    audits = client.get("/api/v1/audit-logs", headers=headers).json()
    actions = [a["action"] for a in audits]
    assert "DELETE" in actions and "UPDATE" in actions and "CREATE" in actions

    # Dashboard summary check
    dash = client.get(f"/api/v1/turnover/dashboard?ref_date={today_str}", headers=headers).json()
    assert Decimal(dash["today_turnover"]) == Decimal("1500.00")
    assert dash["total_bills"] == 1


def test_exports_and_backup(client: ASGIClient):
    headers = _auth_header(client, "admin", "Manna@2026")
    client.post(
        "/api/v1/gold-entries",
        headers=headers,
        json={
            "bill_number": "EXP-10",
            "name": "Kaveri Bullion",
            "entry_date": "2026-12-10",
            "entry_time": "14:20",
            "gold_weight_in": "15.125",
            "wastage": "0.225",
            "gold_weight_out": "14.900",
            "amount": "3250.00",
        },
    )

    hx = client.get("/api/v1/gold-entries/export/excel", headers=headers)
    assert hx.status_code == 200
    assert hx.content[:2] == b"PK"

    hp = client.get("/api/v1/gold-entries/export/pdf", headers=headers)
    assert hp.status_code == 200
    assert hp.content[:4] == b"%PDF"

    tx = client.get("/api/v1/turnover/export/excel?period_type=daily&target_date=2026-12-10", headers=headers)
    assert tx.status_code == 200
    assert tx.content[:2] == b"PK"

    tp = client.get("/api/v1/turnover/export/pdf?period_type=daily&target_date=2026-12-10", headers=headers)
    assert tp.status_code == 200
    assert tp.content[:4] == b"%PDF"

    bk = client.post("/api/v1/backups?fmt=json", headers=headers)
    assert bk.status_code == 201
    bk_id = bk.json()["id"]
    dl = client.get(f"/api/v1/backups/{bk_id}/download", headers=headers)
    assert dl.status_code == 200
    assert b"EXP-10" in dl.content
