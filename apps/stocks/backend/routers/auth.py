"""Session verification for the owner and optional member workspace."""

from fastapi import APIRouter, Depends

from backend.auth import account_session


router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.get("/verify")
async def verify_access(account: dict = Depends(account_session)):
    if "id" not in account:  # Preserve the local shared-token response.
        return {"authenticated": True}
    return {"authenticated": True, **account}
