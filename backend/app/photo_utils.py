import base64
import binascii
import uuid
from datetime import date
from fastapi import HTTPException, status
from pymongo.database import Database

from app.config import settings

MAX_PHOTO_BYTES = 5 * 1024 * 1024  # 5 MB


def save_attendance_photo(photo_base64: str, user_id: int, work_date: date, action: str) -> str:
    """Decode a base64 image string and save it under uploads/, returning the relative URL path."""
    raw = photo_base64.strip()
    ext = "jpg"
    if raw.startswith("data:image/"):
        header, _, data_part = raw.partition(",")
        if "png" in header.lower():
            ext = "png"
        elif "webp" in header.lower():
            ext = "webp"
        raw = data_part

    try:
        image_bytes = base64.b64decode(raw, validate=True)
    except (binascii.Error, ValueError):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Dữ liệu hình ảnh không hợp lệ",
        )

    if len(image_bytes) == 0 or len(image_bytes) > MAX_PHOTO_BYTES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Kích thước ảnh phải từ 1 byte đến 5MB",
        )

    user_dir = settings.UPLOAD_DIR / str(user_id)
    user_dir.mkdir(parents=True, exist_ok=True)
    filename = f"{work_date.isoformat()}_{action}_{uuid.uuid4().hex[:8]}.{ext}"
    file_path = user_dir / filename
    file_path.write_bytes(image_bytes)

    return f"/uploads/{user_id}/{filename}"


def _cutoff_date_two_months_ago(today: date | None = None) -> date:
    """Return the first day of the previous month so anything from 2+ months ago is < cutoff."""
    ref = today or date.today()
    if ref.month == 1:
        return date(ref.year - 1, 12, 1)
    return date(ref.year, ref.month - 1, 1)


def _unlink_photo_url(photo_url: str | None) -> bool:
    if not photo_url or not photo_url.startswith("/uploads/"):
        return False
    rel = photo_url.removeprefix("/uploads/")
    target = (settings.UPLOAD_DIR / rel).resolve()
    try:
        target.relative_to(settings.UPLOAD_DIR.resolve())
    except ValueError:
        return False
    if target.is_file():
        target.unlink()
        return True
    return False


def cleanup_old_photos(db: Database, today: date | None = None) -> int:
    """
    Delete attendance photos from 2+ months ago (work_date < first day of previous month),
    clear their DB photo paths so the UI won't render broken links, and remove orphaned old files.
    """
    cutoff = _cutoff_date_two_months_ago(today)
    cutoff_str = cutoff.isoformat()
    deleted_count = 0

    old_records = list(
        db["attendances"].find(
            {
                "work_date": {"$lt": cutoff_str},
                "$or": [
                    {"check_in_photo": {"$ne": None}},
                    {"check_out_photo": {"$ne": None}},
                ],
            }
        )
    )
    for rec in old_records:
        if rec.get("check_in_photo"):
            if _unlink_photo_url(rec["check_in_photo"]):
                deleted_count += 1
        if rec.get("check_out_photo"):
            if _unlink_photo_url(rec["check_out_photo"]):
                deleted_count += 1
        db["attendances"].update_one(
            {"id": rec["id"]},
            {"$set": {"check_in_photo": None, "check_out_photo": None}},
        )

    if settings.UPLOAD_DIR.exists():
        for file_path in settings.UPLOAD_DIR.rglob("*"):
            if not file_path.is_file():
                continue
            name_prefix = file_path.name[:10]
            try:
                file_date = date.fromisoformat(name_prefix)
            except ValueError:
                continue
            if file_date < cutoff:
                file_path.unlink(missing_ok=True)
                deleted_count += 1

    return deleted_count
