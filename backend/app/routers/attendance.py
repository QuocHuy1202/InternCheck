import calendar
from datetime import date, datetime
from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from fastapi.responses import StreamingResponse
from pymongo import ASCENDING
from pymongo.database import Database

from app.database import get_db, get_next_id
from app.excel_utils import build_attendance_excel
from app.ip_utils import check_ip_allowed, get_client_ip
from app.models import make_attendance_doc
from app.photo_utils import save_attendance_photo
from app.schemas import AttendanceOut, CheckActionRequest, IPStatusOut, MonthlyDashboardOut
from app.security import get_current_user

router = APIRouter(prefix="/api/attendance", tags=["Attendance"])


def _count_weekdays_in_month(year: int, month: int) -> int:
    _, num_days = calendar.monthrange(year, month)
    return sum(1 for d in range(1, num_days + 1) if date(year, month, d).weekday() < 5)


def _to_attendance_out(rec: dict, user: dict | None = None) -> AttendanceOut:
    return AttendanceOut(
        id=rec["id"],
        user_id=rec["user_id"],
        work_date=date.fromisoformat(rec["work_date"])
        if isinstance(rec["work_date"], str)
        else rec["work_date"],
        check_in_time=rec.get("check_in_time"),
        check_in_ip=rec.get("check_in_ip"),
        check_in_location=rec.get("check_in_location"),
        check_in_photo=rec.get("check_in_photo"),
        check_in_note=rec.get("check_in_note"),
        check_out_time=rec.get("check_out_time"),
        check_out_ip=rec.get("check_out_ip"),
        check_out_location=rec.get("check_out_location"),
        check_out_photo=rec.get("check_out_photo"),
        check_out_note=rec.get("check_out_note"),
        work_hours=round(rec.get("work_hours") or 0.0, 2),
        status=rec["status"],
        user_full_name=user.get("full_name") if user else None,
        username=user.get("username") if user else None,
        department=user.get("department") if user else None,
    )


def expire_missed_checkouts(db: Database) -> int:
    """Mark any past-day 'checked_in' records (past 24:00 of work_date) as 'missed_checkout' with 0 hours."""
    today_str = date.today().isoformat()
    result = db["attendances"].update_many(
        {
            "work_date": {"$lt": today_str},
            "status": "checked_in",
            "check_out_time": None,
        },
        {"$set": {"status": "missed_checkout", "work_hours": 0.0}},
    )
    return result.modified_count


def _get_month_records(db: Database, user_id: int, year: int, month: int) -> list[dict]:
    expire_missed_checkouts(db)
    _, last_day = calendar.monthrange(year, month)
    start_str = date(year, month, 1).isoformat()
    end_str = date(year, month, last_day).isoformat()
    return list(
        db["attendances"]
        .find(
            {"user_id": user_id, "work_date": {"$gte": start_str, "$lte": end_str}},
            {"_id": 0},
        )
        .sort("work_date", ASCENDING)
    )


@router.get("/ip-status", response_model=IPStatusOut)
def get_ip_status(
    request: Request,
    lat: float | None = Query(default=None),
    lon: float | None = Query(default=None),
    db: Database = Depends(get_db),
    _: dict = Depends(get_current_user),
):
    client_ip = get_client_ip(request)
    is_allowed, matched_rule, location_name, distance_km = check_ip_allowed(
        client_ip, db, latitude=lat, longitude=lon
    )
    return IPStatusOut(
        client_ip=client_ip,
        is_allowed=is_allowed,
        matched_rule=matched_rule,
        location_name=location_name,
        distance_km=distance_km,
    )


@router.get("/today", response_model=AttendanceOut | None)
def get_today_attendance(
    db: Database = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    today_str = date.today().isoformat()
    rec = db["attendances"].find_one(
        {"user_id": current_user["id"], "work_date": today_str}, {"_id": 0}
    )
    return _to_attendance_out(rec, current_user) if rec else None


@router.post("/checkin", response_model=AttendanceOut)
def check_in(
    payload: CheckActionRequest,
    request: Request,
    db: Database = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    if current_user.get("role") == "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Tài khoản Admin không cần thực hiện check-in/check-out.",
        )

    client_ip = get_client_ip(request)
    is_allowed, _, location_name, _ = check_ip_allowed(
        client_ip, db, latitude=payload.latitude, longitude=payload.longitude
    )
    if not is_allowed:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Bạn đang ở ngoài khu vực / IP được phép điểm danh ({client_ip}).",
        )

    today = date.today()
    today_str = today.isoformat()
    if db["attendances"].find_one({"user_id": current_user["id"], "work_date": today_str}):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Bạn đã check-in hôm nay rồi.",
        )

    photo_url = save_attendance_photo(payload.photo_base64, current_user["id"], today, "checkin")
    rec = make_attendance_doc(
        att_id=get_next_id(db, "attendances"),
        user_id=current_user["id"],
        work_date=today,
        check_in_time=datetime.now(),
        check_in_ip=client_ip,
        check_in_location=location_name,
        check_in_photo=photo_url,
        check_in_note=payload.note.strip() if payload.note else None,
        work_hours=0.0,
        status="checked_in",
    )
    db["attendances"].insert_one(rec)
    rec.pop("_id", None)
    return _to_attendance_out(rec, current_user)


@router.post("/checkout", response_model=AttendanceOut)
def check_out(
    payload: CheckActionRequest,
    request: Request,
    db: Database = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    if current_user.get("role") == "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Tài khoản Admin không cần thực hiện check-in/check-out.",
        )

    client_ip = get_client_ip(request)
    is_allowed, _, location_name, _ = check_ip_allowed(
        client_ip, db, latitude=payload.latitude, longitude=payload.longitude
    )
    if not is_allowed:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Bạn đang ở ngoài khu vực / IP được phép điểm danh ({client_ip}).",
        )

    today = date.today()
    today_str = today.isoformat()
    rec = db["attendances"].find_one(
        {"user_id": current_user["id"], "work_date": today_str}, {"_id": 0}
    )
    if not rec:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Bạn chưa check-in hôm nay.",
        )
    if rec.get("check_out_time") is not None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Bạn đã check-out hôm nay rồi.",
        )

    photo_url = save_attendance_photo(payload.photo_base64, current_user["id"], today, "checkout")
    now = datetime.now()
    elapsed_hours = max((now - rec["check_in_time"]).total_seconds() / 3600.0, 0.0)

    updates = {
        "check_out_time": now,
        "check_out_ip": client_ip,
        "check_out_location": location_name,
        "check_out_photo": photo_url,
        "check_out_note": payload.note.strip() if payload.note else None,
        "work_hours": round(elapsed_hours, 2),
        "status": "completed",
    }
    db["attendances"].update_one({"id": rec["id"]}, {"$set": updates})
    rec.update(updates)
    return _to_attendance_out(rec, current_user)


@router.get("/dashboard", response_model=MonthlyDashboardOut)
def get_monthly_dashboard(
    year: int = Query(default_factory=lambda: date.today().year, ge=2020, le=2100),
    month: int = Query(default_factory=lambda: date.today().month, ge=1, le=12),
    db: Database = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    records = _get_month_records(db, current_user["id"], year, month)
    total_days_worked = len(records)
    completed_days = sum(1 for r in records if r["status"] == "completed")
    incomplete_days = total_days_worked - completed_days
    total_hours = round(sum(r.get("work_hours") or 0.0 for r in records), 2)
    avg_hours = round(total_hours / completed_days, 2) if completed_days > 0 else 0.0
    standard_days = _count_weekdays_in_month(year, month)
    attendance_rate = round((total_days_worked / standard_days) * 100, 1) if standard_days > 0 else 0.0

    return MonthlyDashboardOut(
        year=year,
        month=month,
        total_days_worked=total_days_worked,
        completed_days=completed_days,
        incomplete_days=incomplete_days,
        total_hours=total_hours,
        avg_hours_per_day=avg_hours,
        standard_work_days=standard_days,
        attendance_rate=attendance_rate,
        records=[_to_attendance_out(r, current_user) for r in records],
    )


@router.get("/export")
def export_my_attendance(
    year: int = Query(default_factory=lambda: date.today().year, ge=2020, le=2100),
    month: int = Query(default_factory=lambda: date.today().month, ge=1, le=12),
    db: Database = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    records = _get_month_records(db, current_user["id"], year, month)
    title = f"Bảng điểm danh tháng {month:02d}/{year} - {current_user['full_name']}"
    excel_stream = build_attendance_excel(records, title=title, include_user_columns=False)

    filename = f"diemdanh_{current_user['username']}_{year}_{month:02d}.xlsx"
    return StreamingResponse(
        excel_stream,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
