import certifi
from pymongo import ASCENDING, MongoClient, ReturnDocument
from pymongo.database import Database

from app.config import settings

_client: MongoClient | None = None


def get_client() -> MongoClient:
    global _client
    if _client is None:
        kwargs = {"serverSelectionTimeoutMS": 10000}
        if settings.MONGODB_URI.startswith("mongodb+srv://") or "tls=true" in settings.MONGODB_URI.lower():
            kwargs["tlsCAFile"] = certifi.where()
        _client = MongoClient(settings.MONGODB_URI, **kwargs)
    return _client


def get_database() -> Database:
    return get_client()[settings.MONGODB_DB]


def get_db():
    yield get_database()


def get_next_id(db: Database, sequence_name: str) -> int:
    doc = db["counters"].find_one_and_update(
        {"_id": sequence_name},
        {"$inc": {"seq": 1}},
        upsert=True,
        return_document=ReturnDocument.AFTER,
    )
    return int(doc["seq"])


def ensure_indexes(db: Database) -> None:
    db["users"].create_index([("id", ASCENDING)], unique=True)
    db["users"].create_index([("username", ASCENDING)], unique=True)
    db["users"].create_index([("email", ASCENDING)], unique=True)

    db["attendances"].create_index([("id", ASCENDING)], unique=True)
    db["attendances"].create_index(
        [("user_id", ASCENDING), ("work_date", ASCENDING)], unique=True
    )

    db["allowed_ips"].create_index([("id", ASCENDING)], unique=True)
    db["allowed_ips"].create_index([("cidr", ASCENDING)], unique=True)
