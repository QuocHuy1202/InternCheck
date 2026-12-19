from datetime import datetime, timezone
from pymongo.database import Database

from app.database import get_database
from app.migrations import m0001_init_indexes_and_ips, m0002_seed_admin_user

MIGRATIONS = [
    m0001_init_indexes_and_ips,
    m0002_seed_admin_user,
]


def run_migrations(db: Database | None = None) -> list[str]:
    """Run pending MongoDB migrations in order and record them in schema_migrations."""
    target_db = db if db is not None else get_database()
    applied = {
        doc["version"]
        for doc in target_db["schema_migrations"].find({}, {"version": 1, "_id": 0})
    }

    newly_applied: list[str] = []
    for mod in MIGRATIONS:
        version = mod.VERSION
        if version in applied:
            continue
        mod.upgrade(target_db)
        target_db["schema_migrations"].insert_one(
            {
                "version": version,
                "applied_at": datetime.now(timezone.utc),
            }
        )
        newly_applied.append(version)

    return newly_applied


if __name__ == "__main__":
    ran = run_migrations()
    if ran:
        print("Applied migrations:", ", ".join(ran))
    else:
        print("Database is already up to date.")
