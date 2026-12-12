"""Audit endpoints for persisted integrity checks, flagged queries, and chain config."""

from fastapi import APIRouter

from app.chain import get_chain_status
from app.querylog import recent_flags
from app.schemas import AuditFlagItem, ChainConfigStatus, IntegrityCheckItem
from app.verification import list_integrity_checks

router = APIRouter()


@router.get("/audit/checks", response_model=list[IntegrityCheckItem])
def get_checks(limit: int = 50):
    return list_integrity_checks(limit)


@router.get("/audit/flags", response_model=list[AuditFlagItem])
def get_flags(limit: int = 50):
    return recent_flags(limit)


@router.get("/audit/chain", response_model=ChainConfigStatus)
def get_chain():
    return ChainConfigStatus(**get_chain_status())
