import pytest
from backend.config.database import secure_database_url


@pytest.mark.parametrize("host,query,expected", [
    ("db.example.supabase.co", "", "require"),
    ("aws-0.pooler.supabase.com", "?ssl=prefer", "require"),
    ("db.example.supabase.co", "?sslmode=verify-full", "verify-full"),
    ("db.example.supabase.co", "?ssl=verify-ca", "verify-ca"),
    ("localhost", "", None),
])
def test_database_transport(host, query, expected):
    url = secure_database_url(f"postgresql+asyncpg://user:pw@{host}/postgres{query}")
    assert url.query.get("ssl") == expected
    assert "sslmode" not in url.query
    assert url.password == "pw"
