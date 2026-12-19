import calendar
import ipaddress
from datetime import date
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from fastapi.responses import StreamingResponse
from pymongo import ASCENDING, DESCENDING
from pymongo.database import Database

from app.database import get_db, get_next_id
from app.excel_utils import build_attendance_excel, build_monthly_matrix_excel
from app.ip_utils import get_client_ip
from app.models import make_allowed_ip_doc, make_user_doc
from app.routers.attendance import _to_attendance_out, expire_missed_checkouts
from app.schemas import (
    AdminAttendanceUpdate,
    AdminUserMonthlySummary,
    AllowedIPCreate,
    AllowedIPOut,
    AttendanceOut,
    UserCreate,
    UserOut,
    UserUpdate,
)
from app.security import get_password_hash, require_admin

router = APIRouter(prefix="/api/admin", tags=["Admin"])


# ---------- User Management ----------
@router.get("/users", response_model=list[UserOut])
def list_users(
    db: Database = Depends(get_db),
    _: dict = Depends(require_admin),
):
    return list(db["users"].find({}, {"_id": 0}).sort("created_at", DESCENDING))


@router.post("/users", response_model=UserOut, status_code=status.HTTP_201_CREATED)
def create_user(
    payload: UserCreate,
    db: Database = Depends(get_db),
    _: dict = Depends(require_admin),
):
    username = payload.username.strip()
    email = payload.email.strip()
    if db["users"].find_one({"username": username}):
        raise HTTPException(status_code=400, detail="Tên đăng nhập đã tồn tại")
    if db["users"].find_one({"email": email}):
        raise HTTPException(status_code=400, detail="Email đã tồn tại")

    user_doc = make_user_doc(
        user_id=get_next_id(db, "users"),
        username=username,
        full_name=payload.full_name.strip(),
        email=email,
        department=payload.department.strip(),
        role=payload.role,
        hashed_password=get_password_hash(payload.password),
        is_active=payload.is_active,
    )
    db["users"].insert_one(user_doc)
    user_doc.pop("_id", None)
    return user_doc


@router.put("/users/{user_id}", response_model=UserOut)
def update_user(
    user_id: int,
    payload: UserUpdate,
    db: Database = Depends(get_db),
    current_admin: dict = Depends(require_admin),
):
    user = db["users"].find_one({"id": user_id}, {"_id": 0})
    if not user:
        raise HTTPException(status_code=404, detail="Không tìm thấy người dùng")

    updates: dict = {}
    if payload.email and payload.email.strip() != user["email"]:
        new_email = payload.email.strip()
        if db["users"].find_one({"email": new_email}):
            raise HTTPException(status_code=400, detail="Email đã được sử dụng")
        updates["email"] = new_email

    if payload.full_name is not None:
        updates["full_name"] = payload.full_name.strip()
    if payload.department is not None:
        updates["department"] = payload.department.strip()
    if payload.role is not None:
        if user["id"] == current_admin["id"] and payload.role != "admin":
            raise HTTPException(status_code=400, detail="Không thể tự hạ quyền của chính mình")
        updates["role"] = payload.role
    if payload.is_active is not None:
        if user["id"] == current_admin["id"] and not payload.is_active:
            raise HTTPException(status_code=400, detail="Không thể tự khóa tài khoản của chính mình")
        updates["is_active"] = payload.is_active
    if payload.password:
        updates["hashed_password"] = get_password_hash(payload.password)

    if updates:
        db["users"].update_one({"id": user_id}, {"$set": updates})
        user.update(updates)
    return user


@router.delete("/users/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_user(
    user_id: int,
    db: Database = Depends(get_db),
    current_admin: dict = Depends(require_admin),
):
    user = db["users"].find_one({"id": user_id})
    if not user:
        raise HTTPException(status_code=404, detail="Không tìm thấy người dùng")
    if user["id"] == current_admin["id"]:
        raise HTTPException(status_code=400, detail="Không thể xóa tài khoản đang đăng nhập")
    db["users"].delete_one({"id": user_id})
    db["attendances"].delete_many({"user_id": user_id})


# ---------- Attendance History & Monthly Hours Summary ----------
def _query_admin_attendance(
    db: Database,
    year: int,
    month: int,
    user_id: Optional[int] = None,
) -> list[dict]:
    expire_missed_checkouts(db)
    _, last_day = calendar.monthrange(year, month)
    start_str = date(year, month, 1).isoformat()
    end_str = date(year, month, last_day).isoformat()

    query: dict = {"work_date": {"$gte": start_str, "$lte": end_str}}
    if user_id is not None:
        query["user_id"] = user_id

    return list(
        db["attendances"]
        .find(query, {"_id": 0})
        .sort([("work_date", DESCENDING), ("check_in_time", DESCENDING)])
    )


def _users_map(db: Database) -> dict[int, dict]:
    return {u["id"]: u for u in db["users"].find({}, {"_id": 0})}


@router.get("/attendance", response_model=list[AttendanceOut])
def get_admin_attendance(
    year: int = Query(default_factory=lambda: date.today().year, ge=2020, le=2100),
    month: int = Query(default_factory=lambda: date.today().month, ge=1, le=12),
    user_id: Optional[int] = Query(default=None),
    db: Database = Depends(get_db),
    _: dict = Depends(require_admin),
):
    records = _query_admin_attendance(db, year, month, user_id)
    users_by_id = _users_map(db)
    return [_to_attendance_out(r, users_by_id.get(r["user_id"])) for r in records]


@router.put("/attendance/{attendance_id}", response_model=AttendanceOut)
def admin_update_attendance_time(
    attendance_id: int,
    payload: AdminAttendanceUpdate,
    db: Database = Depends(get_db),
    _: dict = Depends(require_admin),
):
    rec = db["attendances"].find_one({"id": attendance_id}, {"_id": 0})
    if not rec:
        raise HTTPException(status_code=404, detail="Không tìm thấy bản ghi điểm danh")

    updates: dict = {}
    check_in_t = payload.check_in_time if payload.check_in_time is not None else rec.get("check_in_time")
    check_out_t = payload.check_out_time if payload.check_out_time is not None else rec.get("check_out_time")

    if payload.check_in_time is not None:
        updates["check_in_time"] = payload.check_in_time
    if payload.check_out_time is not None:
        updates["check_out_time"] = payload.check_out_time
    if payload.note is not None:
        updates["check_out_note"] = payload.note.strip() or None

    if check_in_t and check_out_t:
        if check_out_t < check_in_t:
            raise HTTPException(
                status_code=400,
                detail="Giờ check-out phải lớn hơn hoặc bằng giờ check-in.",
            )
        updates["work_hours"] = round((check_out_t - check_in_t).total_seconds() / 3600.0, 2)
        updates["status"] = "completed"
    else:
        updates["work_hours"] = 0.0

    db["attendances"].update_one({"id": attendance_id}, {"$set": updates})
    rec.update(updates)
    user = db["users"].find_one({"id": rec["user_id"]}, {"_id": 0})
    return _to_attendance_out(rec, user)


@router.get("/summary", response_model=list[AdminUserMonthlySummary])
def get_monthly_user_hours_summary(
    year: int = Query(default_factory=lambda: date.today().year, ge=2020, le=2100),
    month: int = Query(default_factory=lambda: date.today().month, ge=1, le=12),
    db: Database = Depends(get_db),
    _: dict = Depends(require_admin),
):
    users = list(db["users"].find({"role": "intern"}, {"_id": 0}).sort("full_name", ASCENDING))
    records = _query_admin_attendance(db, year, month)

    by_user: dict[int, list[dict]] = {}
    for r in records:
        by_user.setdefault(r["user_id"], []).append(r)

    result: list[AdminUserMonthlySummary] = []
    for u in users:
        u_recs = by_user.get(u["id"], [])
        result.append(
            AdminUserMonthlySummary(
                user_id=u["id"],
                username=u["username"],
                full_name=u["full_name"],
                email=u["email"],
                department=u["department"],
                total_days_worked=len(u_recs),
                completed_days=sum(1 for r in u_recs if r["status"] == "completed"),
                total_hours=round(sum(r.get("work_hours") or 0.0 for r in u_recs), 2),
            )
        )
    return result


@router.get("/export")
def export_admin_attendance(
    year: int = Query(default_factory=lambda: date.today().year, ge=2020, le=2100),
    month: int = Query(default_factory=lambda: date.today().month, ge=1, le=12),
    user_id: Optional[int] = Query(default=None),
    db: Database = Depends(get_db),
    _: dict = Depends(require_admin),
):
    records = _query_admin_attendance(db, year, month, user_id)

    if user_id is not None:
        user = db["users"].find_one({"id": user_id}, {"_id": 0})
        target_label = user["full_name"] if user else f"User {user_id}"
        title = f"Báo cáo điểm danh tháng {month:02d}/{year} - {target_label}"
        excel_stream = build_attendance_excel(
            records,
            title=title,
            include_user_columns=True,
            users_by_id={user_id: user} if user else {},
        )
        suffix = f"user_{user_id}"
    else:
        interns = list(db["users"].find({"role": "intern"}, {"_id": 0}).sort("full_name", ASCENDING))
        title = f"Bảng chấm công tháng {month:02d}/{year} - Tất cả thực tập sinh"
        excel_stream = build_monthly_matrix_excel(
            users=interns,
            records=records,
            year=year,
            month=month,
            title=title,
        )
        suffix = "all"

    filename = f"admin_diemdanh_{suffix}_{year}_{month:02d}.xlsx"
    return StreamingResponse(
        excel_stream,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


# ---------- Allowed IP & Location Management ----------
@router.get("/current-ip")
def get_admin_current_ip(
    request: Request,
    _: dict = Depends(require_admin),
):
    return {"client_ip": get_client_ip(request)}


@router.get("/allowed-ips", response_model=list[AllowedIPOut])
def list_allowed_ips(
    db: Database = Depends(get_db),
    _: dict = Depends(require_admin),
):
    return list(db["allowed_ips"].find({}, {"_id": 0}).sort("created_at", DESCENDING))


@router.post("/allowed-ips", response_model=AllowedIPOut, status_code=status.HTTP_201_CREATED)
def add_allowed_ip(
    payload: AllowedIPCreate,
    db: Database = Depends(get_db),
    _: dict = Depends(require_admin),
):
    cidr = payload.cidr.strip()
    try:
        ipaddress.ip_network(cidr, strict=False)
    except ValueError:
        raise HTTPException(
            status_code=400,
            detail="Địa chỉ IP hoặc dải CIDR không hợp lệ (ví dụ: 192.168.1.0/24 hoặc 203.113.10.5)",
        )

    if db["allowed_ips"].find_one({"cidr": cidr}):
        raise HTTPException(status_code=400, detail="Dải IP này đã tồn tại")

    rule = make_allowed_ip_doc(
        ip_id=get_next_id(db, "allowed_ips"),
        cidr=cidr,
        label=payload.label.strip(),
        latitude=payload.latitude,
        longitude=payload.longitude,
        radius_km=payload.radius_km,
        is_active=payload.is_active,
    )
    db["allowed_ips"].insert_one(rule)
    rule.pop("_id", None)
    return rule


@router.delete("/allowed-ips/{ip_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_allowed_ip(
    ip_id: int,
    db: Database = Depends(get_db),
    _: dict = Depends(require_admin),
):
    res = db["allowed_ips"].delete_one({"id": ip_id})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Không tìm thấy cấu hình IP")
