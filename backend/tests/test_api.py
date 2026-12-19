import base64
from datetime import date, datetime, timedelta
import mongomock
import pytest
from fastapi.testclient import TestClient

from app.database import get_db, get_next_id
from app.main import app
from app.models import make_allowed_ip_doc, make_attendance_doc, make_user_doc
from app.security import get_password_hash

SAMPLE_PHOTO = "data:image/png;base64," + base64.b64encode(b"\x89PNG\r\n\x1a\nfakeimagebytes").decode()

mock_client = mongomock.MongoClient()
test_db = mock_client["test_diemdanh"]


@pytest.fixture(autouse=True)
def setup_db():
    for col in ["users", "attendances", "allowed_ips", "counters"]:
        test_db[col].delete_many({})

    test_db["users"].insert_one(
        make_user_doc(
            user_id=get_next_id(test_db, "users"),
            username="admin",
            full_name="Admin Test",
            email="admin@example.com",
            department="HR",
            role="admin",
            hashed_password=get_password_hash("admin123"),
        )
    )
    test_db["users"].insert_one(
        make_user_doc(
            user_id=get_next_id(test_db, "users"),
            username="intern1",
            full_name="Intern One",
            email="intern1@example.com",
            department="Engineering",
            role="intern",
            hashed_password=get_password_hash("intern123"),
        )
    )
    test_db["allowed_ips"].insert_one(
        make_allowed_ip_doc(
            ip_id=get_next_id(test_db, "allowed_ips"),
            cidr="127.0.0.1",
            label="Localhost",
        )
    )
    test_db["allowed_ips"].insert_one(
        make_allowed_ip_doc(
            ip_id=get_next_id(test_db, "allowed_ips"),
            cidr="192.168.1.0/24",
            label="Office",
        )
    )

    def override_get_db():
        yield test_db

    app.dependency_overrides[get_db] = override_get_db
    yield
    app.dependency_overrides.clear()


client = TestClient(app)


def _login(username: str, password: str) -> str:
    res = client.post("/api/auth/login", json={"username": username, "password": password})
    assert res.status_code == 200
    return res.json()["access_token"]


def test_ip_restriction_and_checkin_checkout():
    token = _login("intern1", "intern123")
    headers = {"Authorization": f"Bearer {token}"}

    # Blocked external IP
    res_blocked = client.post(
        "/api/attendance/checkin",
        json={"photo_base64": SAMPLE_PHOTO, "note": "Remote"},
        headers={**headers, "X-Forwarded-For": "8.8.8.8"},
    )
    assert res_blocked.status_code == 403

    # Allowed office IP
    res_in = client.post(
        "/api/attendance/checkin",
        json={"photo_base64": SAMPLE_PHOTO, "note": "Morning"},
        headers={**headers, "X-Forwarded-For": "192.168.1.50"},
    )
    assert res_in.status_code == 200
    data_in = res_in.json()
    assert data_in["status"] == "checked_in"
    assert data_in["check_in_ip"] == "192.168.1.50"
    assert data_in["check_in_location"] == "Office"

    # Duplicate check-in fails
    res_dup = client.post(
        "/api/attendance/checkin",
        json={"photo_base64": SAMPLE_PHOTO},
        headers={**headers, "X-Forwarded-For": "192.168.1.50"},
    )
    assert res_dup.status_code == 400

    # Check-out succeeds
    res_out = client.post(
        "/api/attendance/checkout",
        json={"photo_base64": SAMPLE_PHOTO, "note": "Evening"},
        headers={**headers, "X-Forwarded-For": "192.168.1.50"},
    )
    assert res_out.status_code == 200
    assert res_out.json()["status"] == "completed"

    # Dashboard & personal Excel export
    today = date.today()
    dash = client.get(f"/api/attendance/dashboard?year={today.year}&month={today.month}", headers=headers)
    assert dash.status_code == 200
    assert dash.json()["total_days_worked"] == 1
    assert dash.json()["completed_days"] == 1

    excel = client.get(f"/api/attendance/export?year={today.year}&month={today.month}", headers=headers)
    assert excel.status_code == 200
    assert "spreadsheetml" in excel.headers["content-type"]


def test_admin_user_management_and_reports():
    admin_token = _login("admin", "admin123")
    headers = {"Authorization": f"Bearer {admin_token}"}

    # Create intern2
    res_create = client.post(
        "/api/admin/users",
        json={
            "username": "intern2",
            "full_name": "Intern Two",
            "email": "intern2@example.com",
            "department": "Design",
            "role": "intern",
            "password": "password123",
        },
        headers=headers,
    )
    assert res_create.status_code == 201
    user_id = res_create.json()["id"]

    # Monthly summary
    today = date.today()
    summary = client.get(f"/api/admin/summary?year={today.year}&month={today.month}", headers=headers)
    assert summary.status_code == 200
    assert len(summary.json()) == 2

    # Admin export
    excel = client.get(f"/api/admin/export?year={today.year}&month={today.month}", headers=headers)
    assert excel.status_code == 200
    assert "spreadsheetml" in excel.headers["content-type"]

    # Delete intern2
    res_del = client.delete(f"/api/admin/users/{user_id}", headers=headers)
    assert res_del.status_code == 204


def test_cleanup_old_photos():
    from app.photo_utils import cleanup_old_photos, save_attendance_photo

    intern = test_db["users"].find_one({"username": "intern1"})
    old_date = date(2026, 9, 15)
    recent_date = date.today()

    old_url = save_attendance_photo(SAMPLE_PHOTO, intern["id"], old_date, "checkin")
    recent_url = save_attendance_photo(SAMPLE_PHOTO, intern["id"], recent_date, "checkin")

    test_db["attendances"].insert_one(
        make_attendance_doc(
            att_id=get_next_id(test_db, "attendances"),
            user_id=intern["id"],
            work_date=old_date,
            check_in_photo=old_url,
            status="completed",
        )
    )
    test_db["attendances"].insert_one(
        make_attendance_doc(
            att_id=get_next_id(test_db, "attendances"),
            user_id=intern["id"],
            work_date=recent_date,
            check_in_photo=recent_url,
            status="checked_in",
        )
    )

    deleted = cleanup_old_photos(test_db, today=date(2026, 12, 19))
    assert deleted >= 1

    old_rec = test_db["attendances"].find_one({"work_date": old_date.isoformat()})
    recent_rec = test_db["attendances"].find_one({"work_date": recent_date.isoformat()})
    assert old_rec["check_in_photo"] is None
    assert recent_rec["check_in_photo"] == recent_url


def test_missed_checkout_and_admin_adjust_time():
    from app.routers.attendance import expire_missed_checkouts

    intern = test_db["users"].find_one({"username": "intern1"})
    yesterday = date.today() - timedelta(days=1)
    att_id = get_next_id(test_db, "attendances")
    test_db["attendances"].insert_one(
        make_attendance_doc(
            att_id=att_id,
            user_id=intern["id"],
            work_date=yesterday,
            check_in_time=datetime.combine(yesterday, datetime.min.time().replace(hour=8, minute=0)),
            work_hours=0.0,
            status="checked_in",
        )
    )

    expired = expire_missed_checkouts(test_db)
    assert expired == 1
    att = test_db["attendances"].find_one({"id": att_id})
    assert att["status"] == "missed_checkout"
    assert att["work_hours"] == 0.0

    admin_token = _login("admin", "admin123")
    res = client.put(
        f"/api/admin/attendance/{att_id}",
        json={
            "check_in_time": f"{yesterday.isoformat()}T08:00:00",
            "check_out_time": f"{yesterday.isoformat()}T17:00:00",
            "note": "Admin bo sung",
        },
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert res.status_code == 200
    assert res.json()["status"] == "completed"
    assert res.json()["work_hours"] == 9.0


def test_migrations_runner():
    from app.migrations.runner import run_migrations

    for col in ["users", "attendances", "allowed_ips", "counters", "schema_migrations"]:
        test_db[col].delete_many({})

    first_run = run_migrations(test_db)
    assert first_run == ["0001_init_indexes_and_ips", "0002_seed_admin_user"]
    assert test_db["users"].find_one({"username": "admin", "role": "admin"}) is not None

    # Idempotent on second run
    second_run = run_migrations(test_db)
    assert second_run == []
