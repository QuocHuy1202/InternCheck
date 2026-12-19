from app.config import settings
from app.database import ensure_indexes, get_next_id
from app.models import make_allowed_ip_doc

VERSION = "0001_init_indexes_and_ips"


def upgrade(db) -> None:
    ensure_indexes(db)
    for cidr in settings.DEFAULT_ALLOWED_IPS:
        if not db["allowed_ips"].find_one({"cidr": cidr}):
            label = "Localhost" if cidr in ("127.0.0.1", "::1") else "Mạng văn phòng mặc định"
            db["allowed_ips"].insert_one(
                make_allowed_ip_doc(
                    ip_id=get_next_id(db, "allowed_ips"),
                    cidr=cidr,
                    label=label,
                    is_active=True,
                )
            )
