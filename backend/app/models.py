from sqlalchemy import Boolean, ForeignKey, Integer, JSON, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from .database import Base


class Course(Base):
    __tablename__ = "courses"

    id: Mapped[str] = mapped_column(String(120), primary_key=True)
    name: Mapped[str] = mapped_column(String(240), index=True)
    code: Mapped[str] = mapped_column(String(80), unique=True, index=True)
    semester: Mapped[int] = mapped_column(Integer, index=True)
    category: Mapped[str] = mapped_column(String(120), default="Computer Science")
    branches: Mapped[list] = mapped_column(JSON, default=list)
    color: Mapped[str] = mapped_column(String(40), default="blue")
    icon: Mapped[str] = mapped_column(String(40), default="+")
    lessons: Mapped[int] = mapped_column(Integer, default=0)
    units: Mapped[int] = mapped_column(Integer, default=0)
    progress: Mapped[int] = mapped_column(Integer, default=0)
    teacher: Mapped[str] = mapped_column(String(180), default="LearnHubs Faculty")
    description: Mapped[str] = mapped_column(Text, default="")
    updated: Mapped[str] = mapped_column(String(80), default="Just added")
    popular: Mapped[bool] = mapped_column(Boolean, default=False)


class Resource(Base):
    __tablename__ = "resources"

    id: Mapped[str] = mapped_column(String(120), primary_key=True)
    title: Mapped[str] = mapped_column(String(300), index=True)
    course: Mapped[str] = mapped_column(String(240), index=True)
    code: Mapped[str] = mapped_column(String(80), index=True)
    type: Mapped[str] = mapped_column(String(80), index=True)
    pages: Mapped[int] = mapped_column(Integer, default=1)
    paper_year: Mapped[str] = mapped_column(String(8), default="")
    date: Mapped[str] = mapped_column(String(80), default="Just added")
    size: Mapped[str] = mapped_column(String(40), default="")
    file_name: Mapped[str] = mapped_column(String(300), default="")
    file_path: Mapped[str] = mapped_column(Text, default="")
    uploaded: Mapped[bool] = mapped_column(Boolean, default=False)


class User(Base):
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    name: Mapped[str] = mapped_column(String(160))
    email: Mapped[str] = mapped_column(String(320), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(512))
    phone: Mapped[str] = mapped_column(String(40), default="")
    role: Mapped[str] = mapped_column(String(20), default="student", index=True)


class PasswordResetToken(Base):
    __tablename__ = "password_reset_tokens"

    token_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    expires_at: Mapped[int] = mapped_column(Integer, index=True)

