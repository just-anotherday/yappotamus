"""Member-funded analysis. Never use the owner's AI adapters."""
import base64
import hashlib
import os
import secrets
import time
from typing import Annotated
from urllib.parse import urlencode

import httpx
from cryptography.fernet import Fernet, InvalidToken
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import delete, select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from backend.auth import account_session
from backend.config.database import get_async_session
from backend.models.member_workspace import connections as links

router = APIRouter(prefix="/ai")
API = "https://openrouter.ai/api/v1/"


async def member_id(account: dict = Depends(account_session)) -> str:
    if account["role"] != "member":
        raise HTTPException(403, "A verified member account is required")
    return account["id"]


Member = Annotated[str, Depends(member_id)]
Database = Annotated[AsyncSession, Depends(get_async_session)]


def cipher():
    try:
        return Fernet(os.getenv("MEMBER_OPENROUTER_SECRET", ""))
    except ValueError:
        raise HTTPException(503, "Member AI is unavailable") from None


def unlock(token, purpose, uid, ttl=None):
    try:
        data = cipher().decrypt(token, ttl=ttl).decode()
        prefix = f"{purpose}:{uid}:"
        if data.startswith(prefix):
            return data[len(prefix):]
    except InvalidToken:
        pass
    raise HTTPException(409, "Please reconnect OpenRouter")


async def provider(path, payload, key=None):
    headers = {"Authorization": "Bearer " + key} if key else {}
    try:
        async with httpx.AsyncClient(timeout=30, trust_env=False) as client:
            res = await client.post(API + path, json=payload, headers=headers)
            if res.is_success:
                data = res.json()
                value = data["choices"][0]["message"]["content"] if key else data["key"]
                if isinstance(value, str) and value.strip():
                    return value
    except (httpx.HTTPError, ValueError, TypeError, KeyError, IndexError):
        pass
    raise HTTPException(502, "Check your OpenRouter connection and credits")


@router.get("")
async def status(uid: Member, db: Database):
    if not os.getenv("MEMBER_OPENROUTER_SECRET"):
        return {"enabled": False, "connected": False}
    cipher()
    linked = await db.execute(select(links.c.user_id).where(
        links.c.user_id == uid, links.c.credential.is_not(None)))
    return {"enabled": True, "connected": linked.first() is not None}


@router.post("/start")
async def start(uid: Member, db: Database):
    verifier = secrets.token_urlsafe(48)
    state = secrets.token_urlsafe(32)
    challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).decode().rstrip("=")
    values = dict(state=state, verifier=cipher().encrypt(f"pkce:{uid}:{verifier}".encode()).decode())
    stmt = insert(links).values(user_id=uid, next_request=0, **values)
    result = await db.execute(stmt.on_conflict_do_update(
        index_elements=[links.c.user_id], set_=values, where=links.c.credential.is_(None)
    ).returning(links.c.user_id))
    if not result.first():
        raise HTTPException(409, "Already connected")
    await db.commit()
    return {"state": state, "url": "https://openrouter.ai/auth?" + urlencode({
        "callback_url": "https://stocks.yapvibes.com/openrouter.html",
        "code_challenge": challenge, "code_challenge_method": "S256",
        "state": state, "limit": "5",
    })}


class Callback(BaseModel):
    state: str = Field(min_length=43, max_length=43)
    code: str = Field(min_length=1, max_length=2048)


@router.post("/finish")
async def finish(body: Callback, uid: Member, db: Database):
    match = (links.c.user_id == uid) & (links.c.state == body.state)
    # Consume the pending request before contacting the provider.
    result = await db.execute(select(links.c.verifier).where(match).with_for_update())
    token = result.scalar_one_or_none()
    if not token:
        raise HTTPException(409, "Restart the connection")
    verifier = unlock(token, "pkce", uid, 600)
    await db.execute(update(links).where(match).values(verifier=None))
    await db.commit()
    key = await provider("auth/keys", dict(code=body.code, code_verifier=verifier,
                                          code_challenge_method="S256"))
    encrypted = cipher().encrypt(f"key:{uid}:{key}".encode()).decode()
    saved = await db.execute(update(links).where(match).values(state=None, credential=encrypted))
    if not saved.rowcount:
        raise HTTPException(409, "Connection cancelled")
    await db.commit()
    return {"connected": True}


@router.delete("")
async def disconnect(uid: Member, db: Database):
    await db.execute(delete(links).where(links.c.user_id == uid))
    await db.commit()
    return {"connected": False}


class Prices(BaseModel):
    model_config = ConfigDict(extra="forbid")
    symbol: str = Field(pattern=r"^[A-Z]{1,6}$")
    closes: list[Annotated[float, Field(strict=True, gt=0, lt=1000000)]] = Field(min_length=7, max_length=7)


@router.post("/analyze")
async def analyze(body: Prices, uid: Member, db: Database):
    now = int(time.time())
    result = await db.execute(update(links).where(
        links.c.user_id == uid, links.c.credential.is_not(None), links.c.next_request <= now
    ).values(next_request=now + 30).returning(links.c.credential))
    token = result.scalar_one_or_none()
    if not token:
        raise HTTPException(409, "Connect OpenRouter or wait 30 seconds before trying again")
    key = unlock(token, "key", uid)
    await db.commit()
    answer = await provider("chat/completions", {
        "model": "openai/gpt-4.1-mini", "max_tokens": 350,
        "messages": [{"role": "user", "content": (
            f"{body.symbol} daily USD closes, oldest first: {body.closes}. "
            "Briefly describe the range, trend and percentage change. Use only these prices. "
            "Mention limitations. No forecasts, causal claims or investment advice."
        )}],
    }, key)
    return {"answer": answer}
