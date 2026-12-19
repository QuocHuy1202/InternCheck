from datetime import date, datetime
from typing import Optional


def make_user_doc(
    user_id: int,
    username: str,
    full_name: str,
    email: str,
    department: str,
    role: str,
    hashed_password: str,
    is_active: bool = True,
) -> dict:
    return {
        "id": user_id,
        "username": username,
        "full_name": full_name,
        "email": email,
        "department": department,
        "role": role,
        "hashed_password": hashed_password,
        "is_active": is_active,
        "created_at": datetime.now(),
    }


def make_attendance_doc(
    att_id: int,
    user_id: int,
    work_date: date,
    check_in_time: Optional[datetime] = None,
    check_in_ip: Optional[str] = None,
    check_in_location: Optional[str] = None,
    check_in_photo: Optional[str] = None,
    check_in_note: Optional[str] = None,
    check_out_time: Optional[datetime] = None,
    check_out_ip: Optional[str] = None,
    check_out_location: Optional[str] = None,
    check_out_photo: Optional[str] = None,
    check_out_note: Optional[str] = None,
    work_hours: float = 0.0,
    status: str = "checked_in",
) -> dict:
    return {
        "id": att_id,
        "user_id": user_id,
        "work_date": work_date.isoformat(),
        "check_in_time": check_in_time,
        "check_in_ip": check_in_ip,
        "check_in_location": check_in_location,
        "check_in_photo": check_in_photo,
        "check_in_note": check_in_note,
        "check_out_time": check_out_time,
        "check_out_ip": check_out_ip,
        "check_out_location": check_out_location,
        "check_out_photo": check_out_photo,
        "check_out_note": check_out_note,
        "work_hours": work_hours,
        "status": status,
    }


def make_allowed_ip_doc(
    ip_id: int,
    cidr: str,
    label: str = "Văn phòng",
    latitude: Optional[float] = None,
    longitude: Optional[float] = None,
    radius_km: float = 1.0,
    is_active: bool = True,
) -> dict:
    return {
        "id": ip_id,
        "cidr": cidr,
        "label": label,
        "latitude": latitude,
        "longitude": longitude,
        "radius_km": radius_km,
        "is_active": is_active,
        "created_at": datetime.now(),
    }
