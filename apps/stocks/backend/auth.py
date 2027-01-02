"""Supabase account verification, owner authorization and legacy local shared-token access.

AUTH_PROVIDER selects one mode; Supabase mode never accepts legacy app tokens.
The dedicated internal-job credential stays independent of user authentication.

Usage:
    from backend.auth import verify_app_access_token, is_valid_access_token

    app.include_router(some_router, dependencies=[Depends(verify_app_access_token)])
"""

import base64
import binascii
import json
import secrets
import httpx

from fastapi import Header, HTTPException

from backend.config.settings import settings


def is_valid_access_token(token: str) -> bool:
    """Check whether *token* matches any configured access token.

    Rejects non-string and empty submitted values.  Compares each
    configured token using ``secrets.compare_digest`` so the check is
    constant-time and case-sensitive.  Returns ``False`` when no tokens
    are configured (fail-closed).
    """
    if settings.AUTH_PROVIDER != "token" or not isinstance(token, str) or not token or not token.isascii():
        return False

    matched = False

    for configured in settings.APP_ACCESS_TOKENS:
        comparison = secrets.compare_digest(token.encode(), configured.encode())
        matched = matched or comparison

    return matched


def _has_second_factor(token: str, user_id: str) -> bool:
    """Read assurance only after Supabase has verified this exact bearer token."""
    try:
        _, payload, _ = token.split(".")
        claims = json.loads(base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4)))
        return (isinstance(claims, dict) and claims.get("sub") == user_id
                and claims.get("aal") == "aal2")
    except (ValueError, binascii.Error, UnicodeError, RecursionError):
        return False


async def _verified_account(token: str) -> dict:
    """Only trust identities returned directly by Supabase Auth."""
    if not isinstance(token, str) or not token or not token.isascii() or any(ord(c) < 32 or ord(c) == 127 for c in token):
        raise HTTPException(status_code=401, detail="Invalid access token")
    if settings.AUTH_PROVIDER == "token":
        if not is_valid_access_token(token):
            raise HTTPException(status_code=401, detail="Invalid access token")
        return {"role": "owner"}
    if settings.AUTH_PROVIDER != "supabase" or not all((
        settings.SUPABASE_URL, settings.SUPABASE_PUBLISHABLE_KEY,
        settings.SUPABASE_ALLOWED_USER_ID,
    )):
        raise HTTPException(status_code=503, detail="Authentication is not configured")
    try:
        async with httpx.AsyncClient(timeout=10.0, follow_redirects=False) as client:
            response = await client.get(
                f"{settings.SUPABASE_URL.rstrip('/')}/auth/v1/user",
                headers={"apikey": settings.SUPABASE_PUBLISHABLE_KEY,
                         "Authorization": f"Bearer {token}"},
            )
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=503, detail="Authentication service unavailable") from exc
    if response.status_code in {401, 403}:
        raise HTTPException(status_code=401, detail="Session expired or invalid")
    if response.status_code != 200:
        raise HTTPException(status_code=503, detail="Authentication service unavailable")
    try:
        user = response.json()
    except ValueError as exc:
        raise HTTPException(status_code=503, detail="Authentication service unavailable") from exc
    if not isinstance(user, dict) or not user.get("id"):
        raise HTTPException(status_code=503, detail="Authentication service unavailable")
    if user.get("is_anonymous", False):
        raise HTTPException(status_code=403, detail="Anonymous sessions are not supported")
    owner = user["id"] == settings.SUPABASE_ALLOWED_USER_ID
    enrolled = any(factor.get("status") == "verified" for factor in user.get("factors") or [])
    if owner and settings.REQUIRE_OWNER_MFA and not enrolled:
        raise HTTPException(status_code=403, detail="Owner MFA enrollment required")
    if enrolled and not _has_second_factor(token, user["id"]):
        raise HTTPException(status_code=403, detail="MFA verification required")
    if owner:
        return {"role": "owner", "id": user["id"]}
    if not settings.MEMBER_ACCESS_ENABLED or not user.get("email") or not user.get("email_confirmed_at"):
        raise HTTPException(status_code=403, detail="A verified account with member access is required")
    return {"role": "member", "id": user["id"]}


async def verify_user_access_token(token: str) -> None:
    """Existing private APIs and websocket channels always require the owner."""
    if (await _verified_account(token))["role"] != "owner":
        raise HTTPException(status_code=403, detail="This account does not have access")


async def account_session(authorization: str | None = Header(None)) -> dict:
    """FastAPI dependency: requires ``Authorization: Bearer <token>``."""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Missing or invalid Authorization header")

    token = authorization[len("Bearer "):].strip()
    return await _verified_account(token)


async def verify_app_access_token(authorization: str | None = Header(None)) -> None:
    if (await account_session(authorization))["role"] != "owner":
        raise HTTPException(status_code=403, detail="Owner access required")


async def verify_internal_job_token(authorization: str | None = Header(None)) -> None:
    """Require the dedicated machine-to-machine job token, fail closed if absent."""
    configured = settings.INTERNAL_JOB_TOKEN
    if not configured:
        raise HTTPException(status_code=503, detail="Internal job trigger is not configured")
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Missing or invalid Authorization header")
    supplied = authorization[len("Bearer "):].strip()
    if not supplied.isascii() or not secrets.compare_digest(supplied.encode(), configured.encode()):
        raise HTTPException(status_code=401, detail="Invalid internal job token")
