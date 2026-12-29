"""Personal, versioned watchlists and research notes."""
from sqlalchemy import Column, Integer, JSON, String, Table
from backend.config.database import Base

workspaces = Table(
    "member_workspaces", Base.metadata,
    Column("user_id", String(36), primary_key=True),
    Column("version", Integer, nullable=False),
    Column("portfolio", JSON, nullable=False),
)

connections = Table(
    "member_openrouter", Base.metadata,
    Column("user_id", String(36), primary_key=True),
    Column("state", String(64)),
    Column("verifier", String),
    Column("credential", String),
    Column("next_request", Integer, nullable=False),
)
