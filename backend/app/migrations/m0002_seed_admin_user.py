import os
from app.database import get_next_id
from app.models import make_user_doc
from app.security import get_password_hash

VERSION = "0002_seed_admin_user"


def upgrade(db) -> None:
    admin_username = os.getenv("ADMIN_USERNAME", "admin")
    admin_password = os.getenv("ADMIN_PASSWORD", "admin123")
    admin_email = os.getenv("ADMIN_EMAIL", "admin@company.com")

    if not db["users"].find_one({"username": admin_username}):
        db["users"].insert_one(
            make_user_doc(
                user_id=get_next_id(db, "users"),
                username=admin_username,
                full_name="Quản trị viên",
                email=admin_email,
                department="Phòng Nhân sự",
                role="admin",
                hashed_password=get_password_hash(admin_password),
                is_active=True,
            )
        )
