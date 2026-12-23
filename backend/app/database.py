import os
from pathlib import Path

from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker

project_root = Path(__file__).resolve().parents[2]
for env_file in (project_root / ".env", project_root / "backend" / ".env"):
    if not env_file.exists():
        
.venv\Scripts\Activate.ps1
    for line in env_file.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))

# DATABASE_URL = os.getenv("DATABASE_URL") or "sqlite:///./learnhub.db"


DATABASE_URL = os.getenv("DATABASE_URL")

if not DATABASE_URL:
    if os.getenv("RENDER"):
        raise RuntimeError(
            "DATABASE_URL is required in production"
        )
    DATABASE_URL = "sqlite:///./learnhub.db"
if DATABASE_URL.startswith("postgres://"):
    DATABASE_URL = DATABASE_URL.replace("postgres://", "postgresql+psycopg://", 1)
elif DATABASE_URL.startswith("postgresql://"):
    DATABASE_URL = DATABASE_URL.replace("postgresql://", "postgresql+psycopg://", 1)
if DATABASE_URL.startswith("sqlite"):
    connect_args = {"check_same_thread": False}
else:
    # Bound remote database connection failures so API startup and connection checks return promptly.
    timeout = max(1, min(30, int(os.getenv("DB_CONNECT_TIMEOUT_SECONDS", "3"))))
    connect_args = {"connect_timeout": timeout}
engine = create_engine(DATABASE_URL, connect_args=connect_args, pool_pre_ping=True)
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)


class Base(DeclarativeBase):
    pass


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
