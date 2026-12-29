"""Isolated member workspace with optional licensed daily history."""
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field, StringConstraints
from sqlalchemy import select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from backend.routers.member_ai import member_id
from backend.routers import member_ai
from backend.models.member_workspace import workspaces
from backend.services.member_prices import history
from backend.config.database import get_async_session

router = APIRouter(prefix="/api/member", tags=["member"])
Symbol = Annotated[str, StringConstraints(pattern=r"^[A-Z]{1,6}$")]
Note = Annotated[str, StringConstraints(max_length=2000)]


class Portfolio(BaseModel):
    model_config = ConfigDict(extra="forbid")
    watchlist: list[Symbol] = Field(max_length=20)
    notes: dict[Symbol, Note] = Field(max_length=20)
    version: int = Field(ge=0, lt=2147483647)


@router.get("/history/{symbol}", dependencies=[Depends(member_id)])
async def member_history(symbol: str):
    return await history(symbol)


@router.get("/workspace", response_model=Portfolio)
async def workspace(user_id: str = Depends(member_id), db: AsyncSession = Depends(get_async_session)):
    row = (await db.execute(select(workspaces).where(workspaces.c.user_id == user_id))).first()
    if not row:
        return Portfolio(watchlist=["AAPL", "MSFT", "NVDA"], notes={}, version=0)
    return Portfolio(**row.portfolio, version=row.version)


@router.put("/workspace")
async def save_workspace(body: Portfolio, user_id: str = Depends(member_id),
                         db: AsyncSession = Depends(get_async_session)):
    values = dict(portfolio=body.model_dump(exclude={"version"}), version=body.version + 1)
    if body.version == 0:
        stmt = insert(workspaces).values(user_id=user_id, **values).on_conflict_do_nothing()
    else:
        stmt = update(workspaces).where(
            workspaces.c.user_id == user_id, workspaces.c.version == body.version
        ).values(**values)
    version = (await db.execute(stmt.returning(workspaces.c.version))).scalar_one_or_none()
    if version is None:
        raise HTTPException(409, "Workspace changed in another tab. Copy your notes and reload.")
    await db.commit()
    return {"version": version}

router.include_router(member_ai.router)
