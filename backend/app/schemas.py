from datetime import date, datetime
from typing import Optional
from pydantic import BaseModel, EmailStr, Field


# ---------- Auth ----------
class LoginRequest(BaseModel):
    username: str
    password: str


class RegisterRequest(BaseModel):
    username: str = Field(..., min_length=3, max_length=50)
    full_name: str = Field(..., min_length=2, max_length=120)
    email: EmailStr
    department: str = Field(default="Thực tập sinh", max_length=100)
    password: str = Field(..., min_length=6)


class UserOut(BaseModel):
    id: int
    username: str
    full_name: str
    email: str
    department: str
    role: str
    is_active: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


# ---------- Admin User Management ----------
class UserCreate(BaseModel):
    username: str = Field(..., min_length=3, max_length=50)
    full_name: str = Field(..., min_length=2, max_length=120)
    email: EmailStr
    department: str = "Thực tập sinh"
    role: str = Field(default="intern", pattern="^(admin|intern)$")
    password: str = Field(..., min_length=6)
    is_active: bool = True


class UserUpdate(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    email: Optional[EmailStr] = None
    department: Optional[str] = None
    role: Optional[str] = Field(default=None, pattern="^(admin|intern)$")
    password: Optional[str] = Field(default=None, min_length=6)
    is_active: Optional[bool] = None


# ---------- Attendance ----------
class IPStatusOut(BaseModel):
    client_ip: str
    is_allowed: bool
    matched_rule: Optional[str] = None
    location_name: Optional[str] = None
    distance_km: Optional[float] = None


class CheckActionRequest(BaseModel):
    photo_base64: str = Field(..., min_length=20, description="Base64 encoded JPEG/PNG image")
    note: Optional[str] = Field(default=None, max_length=500)
    latitude: Optional[float] = None
    longitude: Optional[float] = None


class AdminAttendanceUpdate(BaseModel):
    check_in_time: Optional[datetime] = None
    check_out_time: Optional[datetime] = None
    note: Optional[str] = Field(default=None, max_length=500)


class AttendanceOut(BaseModel):
    id: int
    user_id: int
    work_date: date
    check_in_time: Optional[datetime] = None
    check_in_ip: Optional[str] = None
    check_in_location: Optional[str] = None
    check_in_photo: Optional[str] = None
    check_in_note: Optional[str] = None
    check_out_time: Optional[datetime] = None
    check_out_ip: Optional[str] = None
    check_out_location: Optional[str] = None
    check_out_photo: Optional[str] = None
    check_out_note: Optional[str] = None
    work_hours: float
    status: str
    user_full_name: Optional[str] = None
    username: Optional[str] = None
    department: Optional[str] = None

    model_config = {"from_attributes": True}


class MonthlyDashboardOut(BaseModel):
    year: int
    month: int
    total_days_worked: int
    completed_days: int
    incomplete_days: int
    total_hours: float
    avg_hours_per_day: float
    standard_work_days: int
    attendance_rate: float
    records: list[AttendanceOut]


class AdminUserMonthlySummary(BaseModel):
    user_id: int
    username: str
    full_name: str
    email: str
    department: str
    total_days_worked: int
    completed_days: int
    total_hours: float


# ---------- Allowed IP ----------
class AllowedIPCreate(BaseModel):
    cidr: str = Field(..., min_length=3, max_length=64)
    label: str = Field(default="Văn phòng", max_length=120)
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    radius_km: float = Field(default=1.0, ge=0.1, le=50.0)
    is_active: bool = True


class AllowedIPOut(BaseModel):
    id: int
    cidr: str
    label: str
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    radius_km: float = 1.0
    is_active: bool
    created_at: datetime

    model_config = {"from_attributes": True}
